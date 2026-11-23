/* Copy button: [data-corn-copy="#selector"] copies the target's text. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function fallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  Corn.copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(text); });
    }
    return Promise.resolve(fallback(text));
  };

  Corn.define('copy', '[data-corn-copy]', function (btn) {
    var label = btn.textContent;
    var timer = 0;
    function onClick() {
      var sel = btn.getAttribute('data-corn-copy');
      var target = null;
      try { target = sel ? document.querySelector(sel) : null; } catch (e) { target = null; }
      var text = target ? target.textContent : '';
      (text ? Corn.copyText(text) : Promise.resolve(false)).then(function (ok) {
        clearTimeout(timer);
        btn.setAttribute('data-state', ok ? 'ok' : 'error');
        btn.textContent = ok ? '已复制' : '复制失败';
        timer = setTimeout(function () {
          btn.removeAttribute('data-state');
          btn.textContent = label;
          timer = 0;
        }, 1800);
      });
    }
    btn.addEventListener('click', onClick);
    return function () {
      clearTimeout(timer);
      btn.removeEventListener('click', onClick);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
