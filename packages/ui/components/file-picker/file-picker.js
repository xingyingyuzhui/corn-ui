/* Progressive enhancement of the native file input. The input holds the committed FileList. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function accepted(file, accept) {
    var rules = accept.toLowerCase().split(',').map(function (v) { return v.trim(); }).filter(Boolean);
    var name = file.name.toLowerCase(), type = file.type.toLowerCase();
    return !rules.length || rules.some(function (rule) {
      if (rule[0] === '.') return name.endsWith(rule);
      if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
      return type === rule;
    });
  }

  function sameMetadata(a, b) {
    return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified &&
      a.type === b.type && a.webkitRelativePath === b.webkitRelativePath;
  }

  // Compare only metadata collisions, in chunks; equally named files can have different contents.
  async function sameContents(a, b, current) {
    if (a === b) return true;
    var chunk = 256 * 1024;
    for (var start = 0; start < a.size; start += chunk) {
      if (!current()) return false;
      var parts = await Promise.all([a, b].map(function (file) {
        return file.slice(start, start + chunk).arrayBuffer();
      }));
      var left = new Uint8Array(parts[0]), right = new Uint8Array(parts[1]);
      if (!left.every(function (value, i) { return value === right[i]; })) return false;
    }
    return true;
  }

  function sizeLabel(bytes) {
    var units = ['B', 'KB', 'MB', 'GB', 'TB'], n = 0;
    while (bytes >= 1000 && n < units.length - 1) { bytes /= 1000; n++; }
    return Number(bytes.toFixed(1)) + ' ' + units[n];
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  Corn.define('file-picker', '[data-corn-file-picker]', function (root) {
    var input = root.querySelector('input[type="file"]');
    if (!input || typeof DataTransfer !== 'function' || !window.Blob || !Blob.prototype.arrayBuffer) return;
    try {
      var probe = document.createElement('input');
      probe.type = 'file'; probe.files = new DataTransfer().files;
    } catch (err) { return; }
    var files = Array.from(input.files), form = input.form;
    var list = el('ul', 'corn-file-list'), status = el('p', 'corn-file-status');
    list.setAttribute('aria-label', '已选文件');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-atomic', 'true');
    root.append(list, status);
    root.setAttribute('data-ready', '');

    var revision = 0, pending = 0, emitting = false, depth = 0, resetTimer, resetEvent, submitPending = false;
    var queue = Promise.resolve(), listeners = [];
    function listen(node, type, fn, capture) {
      node.addEventListener(type, fn, capture);
      listeners.push(function () { node.removeEventListener(type, fn, capture); });
    }
    function disabled() { return input.matches(':disabled'); }
    function syncDisabled() {
      list.querySelectorAll('button').forEach(function (btn) { btn.disabled = input.disabled; });
      if (disabled()) clearDrag();
    }
    function paint() {
      list.replaceChildren();
      files.forEach(function (file, i) {
        var row = el('li', 'corn-file-row'), remove = el('button', 'corn-file-remove', '移除');
        remove.type = 'button'; remove.dataset.index = String(i);
        remove.setAttribute('aria-label', '移除' + file.name);
        row.append(el('span', 'corn-file-name', file.name), el('span', 'corn-file-size', sizeLabel(file.size)), remove);
        list.appendChild(row);
      });
      syncDisabled();
    }
    function write(next) {
      var dt = new DataTransfer();
      next.forEach(function (file) { dt.items.add(file); });
      input.files = dt.files;
    }
    function commit(next) {
      write(next); files = next;
      paint();
      emitting = true;
      try {
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      } finally { emitting = false; }
    }
    function announce(notes, rejected) {
      status.toggleAttribute('data-rejected', rejected);
      status.textContent = [files.length ? '已选 ' + files.length + ' 个文件' : '未选择文件'].concat(notes).join('。');
    }

    function enqueue(run) {
      flushReset();
      var ticket = revision;
      function current() { flushReset(); return revision === ticket && !disabled(); }
      pending++;
      queue = queue.then(function () { if (current()) return run(current); })
        .catch(function () { if (current()) announce(['无法读取文件，请重新选择'], true); })
        .finally(function () { pending--; });
    }

    function add(incoming, directories) {
      if (!incoming.length && !directories) return;
      enqueue(async function (current) {
        var next = files.slice(), notes = [], rejected = false, added = false, singleUsed = false;
        if (directories) { notes.push('请选择文件，或从文件夹中选取文件'); rejected = true; }
        for (var file of incoming) {
          if (!accepted(file, input.accept)) {
            notes.push(file.name + ' 的类型不受支持'); rejected = true; continue;
          }
          if (!input.multiple && singleUsed) {
            notes.push('一次只能选择一个文件，已跳过 ' + file.name); rejected = true; continue;
          }
          singleUsed = true;
          var duplicate = false;
          for (var other of next) {
            if (sameMetadata(file, other) && await sameContents(file, other, current)) { duplicate = true; break; }
          }
          if (!current()) return;
          if (duplicate) { notes.push(file.name + ' 已在清单中'); continue; }
          if (input.multiple) next.push(file); else next = [file];
          added = true;
        }
        if (added) {
          commit(next);
          if (Corn.motion) Corn.motion(list.lastElementChild, 'enter');
        }
        if (current()) announce(notes, rejected);
      });
    }

    function nativeSelection(event) {
      if (emitting) return;
      flushReset();
      event.stopImmediatePropagation();
      var incoming = Array.from(input.files);
      // Browsers dispatch input then change. The second event already sees the restored list.
      if (incoming.length === files.length && incoming.every(function (f, i) { return f === files[i]; })) return;
      write(files);
      if (!disabled()) add(incoming, false);
    }
    function removeFile(event) {
      var btn = event.target.closest('button[data-index]');
      if (!btn || disabled()) return;
      var file = files[Number(btn.dataset.index)];
      enqueue(function () {
        var index = files.indexOf(file);
        if (index < 0) return;
        commit(files.filter(function (item) { return item !== file; }));
        announce(['已移除 ' + file.name], false);
        (list.querySelectorAll('button')[Math.min(index, files.length - 1)] || input).focus();
      });
    }

    function clearDrag() { depth = 0; root.removeAttribute('data-dragging'); }
    function drag(event) {
      var dt = event.dataTransfer;
      if (!dt || !Array.from(dt.types).includes('Files')) return;
      event.preventDefault(); event.stopPropagation();
      if (disabled()) { dt.dropEffect = 'none'; clearDrag(); return; }
      if (event.type === 'dragleave') {
        if (--depth <= 0) clearDrag();
      } else if (event.type === 'drop') {
        clearDrag();
        var items = Array.from(dt.items || []).filter(function (item) { return item.kind === 'file'; });
        var incoming = [], directories = false;
        items.forEach(function (item) {
          var entry = item.webkitGetAsEntry && item.webkitGetAsEntry();
          if (entry && entry.isDirectory) { directories = true; return; }
          var file = item.getAsFile(); if (file) incoming.push(file);
        });
        add(items.length ? incoming : Array.from(dt.files), directories);
      } else {
        if (event.type === 'dragenter') depth++;
        dt.dropEffect = 'copy'; root.setAttribute('data-dragging', '');
      }
    }

    function reset(event) {
      clearTimeout(resetTimer);
      resetEvent = event;
      resetTimer = setTimeout(flushReset, 0);
    }
    function flushReset() {
      if (!resetEvent || resetEvent.eventPhase) return;
      var canceled = resetEvent.defaultPrevented;
      resetEvent = null;
      if (canceled) return;
      revision++; files = [];
      paint(); status.textContent = ''; status.removeAttribute('data-rejected'); clearDrag();
    }
    function submit(event) {
      if (!pending || event.defaultPrevented) return;
      // A same-name file may still be compared. Submit once the native file list is settled.
      event.preventDefault(); event.stopImmediatePropagation();
      if (submitPending) return;
      submitPending = true;
      var ticket = revision, submitter = event.submitter;
      queue.then(function () {
        submitPending = false; flushReset();
        if (ticket === revision && form.isConnected) form.requestSubmit(submitter && submitter.form === form ? submitter : undefined);
      });
    }
    paint();
    listen(input, 'input', nativeSelection, true); listen(input, 'change', nativeSelection, true);
    listen(list, 'click', removeFile);
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(function (type) { listen(root, type, drag); });
    if (form) { listen(form, 'reset', reset); listen(form, 'submit', submit, true); }
    var observer = new MutationObserver(syncDisabled);
    observer.observe(input, { attributes: true, attributeFilter: ['disabled'] });
    return function () {
      revision++; clearTimeout(resetTimer); clearDrag(); observer.disconnect();
      listeners.forEach(function (off) { off(); });
      list.remove(); status.remove(); root.removeAttribute('data-ready');
    };
  });
})(typeof window !== 'undefined' ? window.Corn : null);
