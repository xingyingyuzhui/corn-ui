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
    var surfaceBtns = [].slice.call(root.querySelectorAll('[data-wb-surface] [data-surface]'));
    var inputs = {};
    var readouts = {};

    function buildControls() {
      fieldsBox.replaceChildren();
      cfg.fields.forEach(function (fd) {
        var lab = document.createElement('label');
        lab.className = 'wb-field';
        lab.htmlFor = 'wb-' + fd.name;
        var head = document.createElement('span');
        head.className = 'wb-field-head';
        head.appendChild(document.createTextNode(fd.label));
        if (fd.type === 'range') {
          var out = document.createElement('output');
          out.className = 'corn-mono';
          out.textContent = fd.value + (fd.unit || '');
          head.appendChild(out);
          readouts[fd.name] = { el: out, unit: fd.unit || '' };
        }
        lab.appendChild(head);

        var ctrl;
        if (fd.type === 'select') {
          ctrl = document.createElement('select');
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
          if (fd.maxLength) ctrl.maxLength = fd.maxLength;
          if (fd.min !== undefined) ctrl.min = String(fd.min);
          if (fd.max !== undefined) ctrl.max = String(fd.max);
          ctrl.autocomplete = 'off';
          ctrl.value = fd.value;
        }
        ctrl.id = 'wb-' + fd.name;
        ctrl.name = fd.name;
        lab.appendChild(ctrl);
        fieldsBox.appendChild(lab);
        inputs[fd.name] = ctrl;
      });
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
      stage.replaceChildren(node);
      if (window.Corn && window.Corn.init) window.Corn.init(stage);
      if (window.CornDemo && window.CornDemo.highlight) window.CornDemo.highlight(codeEl, html, 'html');
      else codeEl.textContent = html;
    }

    function setSurface(mode) {
      var dark = mode === 'dark';
      stage.classList.toggle('corn-dark', dark);
      stage.classList.toggle('wb-stage-dark', dark);
      surfaceBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-surface') === mode));
      });
    }

    buildControls();
    params.disabled = false;
    copyBtn.disabled = false;
    surfaceBtns.forEach(function (b) {
      b.disabled = false;
      b.addEventListener('click', function () { setSurface(b.getAttribute('data-surface')); });
    });

    params.addEventListener('input', render);
    params.addEventListener('change', render);
    resetBtn.addEventListener('click', function () {
      cfg.fields.forEach(function (fd) { inputs[fd.name].value = fd.value; });
      setSurface('light');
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
