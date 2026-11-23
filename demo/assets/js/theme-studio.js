/* Online Theme Studio: live customization of --corn-maize, --corn-husk and
   --corn-radius-md with WCAG contrast readouts and copyable CSS override. */
(function () {
  'use strict';
  function init() {
    var root = document.querySelector('[data-theme-studio]');
    if (!root) return;
    var DEFAULTS = { maize: '#f2c84b', husk: '#4d6847', radius: 4 };
    var HEX = /^#[0-9a-fA-F]{6}$/;

    var maizePicker = root.querySelector('#ts-maize');
    var maizeText = root.querySelector('#ts-maize-hex');
    var huskPicker = root.querySelector('#ts-husk');
    var huskText = root.querySelector('#ts-husk-hex');
    var radiusInput = root.querySelector('#ts-radius');
    var radiusOut = root.querySelector('[data-ts-radius-out]');
    var preview = root.querySelector('[data-ts-preview]');
    var contrastBox = root.querySelector('[data-ts-contrast]');
    var codeEl = root.querySelector('[data-ts-code]');
    var copyBtn = root.querySelector('[data-ts-copy]');
    var resetBtn = root.querySelector('[data-ts-reset]');
    var surfaceGroup = root.querySelector('[data-ts-surface-group]');
    var surfaceBtns = [].slice.call(root.querySelectorAll('[data-ts-surface]'));

    var state = { maize: DEFAULTS.maize, husk: DEFAULTS.husk, radius: DEFAULTS.radius };

    function parseHex(hex) {
      var h = hex.slice(1);
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    function lum(rgb) {
      var c = rgb.map(function (v) {
        var n = v / 255;
        return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    function ratio(a, b) {
      var l1 = lum(parseHex(a)), l2 = lum(parseHex(b));
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function mix(hex, target, weight) {
      var a = parseHex(hex), b = parseHex(target);
      var out = a.map(function (v, i) { return Math.round(v * (1 - weight) + b[i] * weight); });
      return '#' + out.map(function (n) { return n.toString(16).padStart(2, '0'); }).join('');
    }
    function normalizeHex(raw) {
      var s = (raw || '').trim();
      if (/^[0-9a-fA-F]{6}$/.test(s)) s = '#' + s;
      return HEX.test(s) ? s.toLowerCase() : null;
    }

    function renderContrast() {
      var pairs = [
        ['墨字 / maize 按钮', ratio('#1b1e1a', state.maize)],
        ['纸字 / husk 按钮', ratio('#f2f3e9', state.husk)],
        ['husk 文字 / 浅底', ratio(state.husk, '#f2f3e9')]
      ];
      contrastBox.replaceChildren();
      pairs.forEach(function (item) {
        var row = document.createElement('div');
        row.className = 'ts-contrast-row';
        var name = document.createElement('span');
        name.textContent = item[0];
        var r = item[1];
        var ok = r >= 4.5;
        var badge = document.createElement('span');
        badge.className = 'corn-tag corn-tag-sm ' + (ok ? 'corn-tag-brand' : 'corn-tag-danger');
        badge.textContent = r.toFixed(1) + ':1 ' + (r >= 7 ? 'AAA' : ok ? 'AA' : '偏低');
        row.appendChild(name);
        row.appendChild(badge);
        contrastBox.appendChild(row);
      });
    }

    function cssBlock() {
      var r = state.radius;
      var rSm = Math.max(0, Math.round(r * 0.75));
      var rLg = Math.round(r * 2.25);
      var maizeHover = mix(state.maize, '#ffffff', 0.14);
      var huskHover = mix(state.husk, '#000000', 0.2);
      return [
        '/* 覆盖 Corn UI 主题变量（放在 corn-tokens.css 之后） */',
        ':root {',
        '  --corn-maize: ' + state.maize + ';',
        '  --corn-accent: ' + state.maize + ';',
        '  --corn-accent-hover: ' + maizeHover + ';',
        '  --corn-husk: ' + state.husk + ';',
        '  --corn-brand: ' + state.husk + ';',
        '  --corn-brand-hover: ' + huskHover + ';',
        '  --corn-brand-text: ' + state.husk + ';',
        '  --corn-radius-sm: ' + rSm + 'px;',
        '  --corn-radius-md: ' + r + 'px;',
        '  --corn-radius: ' + r + 'px;',
        '  --corn-radius-lg: ' + rLg + 'px;',
        '}'
      ].join('\n');
    }

    function apply() {
      var r = state.radius;
      var rSm = Math.max(0, Math.round(r * 0.75));
      var rLg = Math.round(r * 2.25);
      var maizeHover = mix(state.maize, '#ffffff', 0.14);
      var huskHover = mix(state.husk, '#000000', 0.2);

      preview.style.setProperty('--corn-maize', state.maize);
      preview.style.setProperty('--corn-accent', state.maize);
      preview.style.setProperty('--corn-accent-hover', maizeHover);
      preview.style.setProperty('--corn-husk', state.husk);
      preview.style.setProperty('--corn-brand', state.husk);
      preview.style.setProperty('--corn-brand-hover', huskHover);
      if (!preview.classList.contains('corn-dark')) {
        preview.style.setProperty('--corn-brand-text', state.husk);
      } else {
        preview.style.removeProperty('--corn-brand-text');
      }
      preview.style.setProperty('--corn-radius-sm', rSm + 'px');
      preview.style.setProperty('--corn-radius-md', r + 'px');
      preview.style.setProperty('--corn-radius', r + 'px');
      preview.style.setProperty('--corn-radius-lg', rLg + 'px');

      maizePicker.value = state.maize;
      maizeText.value = state.maize;
      huskPicker.value = state.husk;
      huskText.value = state.husk;
      radiusInput.value = String(r);
      radiusOut.textContent = r + 'px';

      renderContrast();
      var css = cssBlock();
      if (window.CornDemo && window.CornDemo.highlight) window.CornDemo.highlight(codeEl, css, 'css');
      else codeEl.textContent = css;
    }

    maizePicker.addEventListener('input', function () { state.maize = maizePicker.value.toLowerCase(); apply(); });
    huskPicker.addEventListener('input', function () { state.husk = huskPicker.value.toLowerCase(); apply(); });
    maizeText.addEventListener('change', function () {
      var v = normalizeHex(maizeText.value);
      if (v) state.maize = v;
      apply();
    });
    huskText.addEventListener('change', function () {
      var v = normalizeHex(huskText.value);
      if (v) state.husk = v;
      apply();
    });
    radiusInput.addEventListener('input', function () {
      state.radius = Math.max(0, Math.min(16, parseInt(radiusInput.value, 10) || 0));
      apply();
    });

    root.querySelectorAll('[data-ts-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-ts-preset');
        var val = normalizeHex(btn.getAttribute('data-ts-value'));
        if (val && (key === 'maize' || key === 'husk')) {
          state[key] = val;
          apply();
        }
      });
    });

    function setSurface(mode, refresh) {
      var dark = mode === 'dark';
      preview.classList.toggle('corn-dark', dark);
      preview.classList.toggle('corn-light', !dark);
      surfaceBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-ts-surface') === mode));
      });
      if (refresh && surfaceGroup && window.Corn && window.Corn.destroy && window.Corn.init) {
        window.Corn.destroy(surfaceGroup);
        window.Corn.init(surfaceGroup);
      }
      apply();
    }

    surfaceBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setSurface(btn.getAttribute('data-ts-surface'), false);
      });
    });
    if (surfaceGroup) {
      surfaceGroup.addEventListener('corn:change', function () {
        var cur = surfaceGroup.querySelector('[aria-pressed="true"]');
        if (cur) setSurface(cur.getAttribute('data-ts-surface'), false);
      });
    }

    resetBtn.addEventListener('click', function () {
      state = { maize: DEFAULTS.maize, husk: DEFAULTS.husk, radius: DEFAULTS.radius };
      setSurface('light', true);
    });

    var copyT = 0;
    copyBtn.addEventListener('click', function () {
      var text = codeEl.textContent;
      if (!window.CornDemo || !window.CornDemo.copy) return;
      Promise.resolve(window.CornDemo.copy(text)).then(function (ok) {
        clearTimeout(copyT);
        copyBtn.textContent = ok ? '已复制 ✓' : '复制失败';
        copyT = setTimeout(function () { copyBtn.textContent = '复制 CSS'; }, 1600);
      });
    });

    setSurface('light', false);
  }
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);
})();
