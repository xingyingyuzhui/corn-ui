/* Generic component workbench: builds parameter controls from
   CornDemo.workbenches[name], renders a fresh DOM preview on each change,
   highlights the serialized HTML, and supports light / .corn-dark stage toggle. */
(function () {
  'use strict';
  function init() {
    var root = document.querySelector('[data-wb]');
    if (!root) return;
    var demo = window.CornDemo || {};
    var name = root.getAttribute('data-wb');
    var cfg = demo.workbenches && demo.workbenches[name];
    if (!cfg) return;

    var params = root.querySelector('[data-wb-params]');
    var fieldsBox = root.querySelector('[data-wb-fields]');
    var stage = root.querySelector('[data-wb-stage]');
    var codeEl = root.querySelector('[data-wb-code]');
    var copyBtn = root.querySelector('[data-wb-copy]');
    var note = root.querySelector('[data-wb-note]');
    var resetBtn = root.querySelector('[data-wb-reset]');
    var surfaceBox = root.querySelector('[data-wb-surface]');
    var surfaceBtns = [].slice.call(root.querySelectorAll('[data-wb-surface] [data-surface]'));
    var inputs = {};
    var readouts = {};

    function buildControls() {
      fieldsBox.replaceChildren();
      cfg.fields.forEach(function (fd) {
        var row = document.createElement('div');
        row.className = 'wb-field';
        var head = document.createElement('label');
        head.className = 'wb-field-head';
        head.htmlFor = 'wb-' + fd.name;
        var labelSpan = document.createElement('span');
        labelSpan.textContent = fd.label;
        head.appendChild(labelSpan);
        if (fd.type === 'range') {
          var out = document.createElement('output');
          out.className = 'corn-mono';
          out.textContent = fd.value + (fd.unit || '');
          head.appendChild(out);
          readouts[fd.name] = { el: out, unit: fd.unit || '' };
        }
        row.appendChild(head);

        var ctrl;
        if (fd.type === 'select') {
          ctrl = document.createElement('select');
          ctrl.className = 'corn-select corn-input-sm';
          ctrl.setAttribute('data-corn-select', '');
          fd.options.forEach(function (opt) {
            var o = document.createElement('option');
            o.value = opt[0];
            o.textContent = opt[1];
            if (opt[0] === fd.value) o.selected = true;
            ctrl.appendChild(o);
          });
        } else {
          ctrl = document.createElement('input');
          ctrl.type = fd.type === 'range' ? 'range' : 'text';
          ctrl.className = fd.type === 'range' ? 'corn-range' : 'corn-input corn-input-sm';
          if (fd.maxLength) ctrl.maxLength = fd.maxLength;
          if (fd.min !== undefined) ctrl.min = String(fd.min);
          if (fd.max !== undefined) ctrl.max = String(fd.max);
          ctrl.autocomplete = 'off';
          ctrl.value = fd.value;
        }
        ctrl.id = 'wb-' + fd.name;
        ctrl.name = fd.name;
        row.appendChild(ctrl);
        fieldsBox.appendChild(row);
        inputs[fd.name] = ctrl;
      });
      if (window.Corn && window.Corn.init) window.Corn.init(fieldsBox);
    }

    function values() {
      var v = {};
      cfg.fields.forEach(function (fd) {
        var val = inputs[fd.name].value;
        v[fd.name] = val;
        if (readouts[fd.name]) readouts[fd.name].el.textContent = val + readouts[fd.name].unit;
      });
      return v;
    }

    var sayT = 0;
    function say(msg) {
      clearTimeout(sayT);
      copyBtn.textContent = msg;
      note.textContent = msg;
      sayT = setTimeout(function () { copyBtn.textContent = '复制 HTML'; }, 1600);
    }

    function render() {
      clearTimeout(sayT);
      sayT = 0;
      copyBtn.textContent = '复制 HTML';
      var node = cfg.build(values());
      var html = node.outerHTML;
      if (window.Corn && window.Corn.destroy) window.Corn.destroy(stage);
      stage.replaceChildren(node);
      if (window.Corn && window.Corn.init) window.Corn.init(stage);
      if (window.CornDemo && window.CornDemo.highlight) window.CornDemo.highlight(codeEl, html, 'html');
      else codeEl.textContent = html;
    }

    function syncSegmented() {
      if (surfaceBox && window.Corn && window.Corn.destroy && window.Corn.init) {
        window.Corn.destroy(surfaceBox);
        window.Corn.init(surfaceBox);
      }
    }

    function setSurface(mode, refresh) {
      var dark = mode === 'dark';
      stage.classList.toggle('corn-dark', dark);
      stage.classList.toggle('corn-light', !dark);
      stage.classList.toggle('wb-stage-dark', dark);
      surfaceBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-surface') === mode));
      });
      if (refresh) syncSegmented();
    }

    buildControls();
    params.disabled = false;
    copyBtn.disabled = false;
    surfaceBtns.forEach(function (b) {
      b.disabled = false;
      b.addEventListener('click', function () { setSurface(b.getAttribute('data-surface'), false); });
    });
    if (surfaceBox) {
      surfaceBox.addEventListener('corn:change', function () {
        var cur = surfaceBox.querySelector('[aria-pressed="true"]');
        if (cur) setSurface(cur.getAttribute('data-surface'), false);
      });
    }
    setSurface('light', true);

    function usesChange(el) {
      return !!el && (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio');
    }
    params.addEventListener('input', function (e) { if (e.target && !usesChange(e.target)) render(); });
    params.addEventListener('change', function (e) { if (usesChange(e.target)) render(); });
    resetBtn.addEventListener('click', function () {
      cfg.fields.forEach(function (fd) {
        var ctrl = inputs[fd.name];
        ctrl.value = fd.value;
        if (fd.type === 'select') ctrl.dispatchEvent(new Event('corn:sync'));
      });
      setSurface('light', true);
      render();
    });
    copyBtn.addEventListener('click', function () {
      var text = codeEl.textContent;
      try {
        Promise.resolve(window.CornDemo.copy(text)).then(function (ok) {
          say(ok ? '已复制' : '复制失败');
        }, function () { say('复制失败'); });
      } catch (e) { say('复制失败'); }
    });
    render();
  }
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);
})();
