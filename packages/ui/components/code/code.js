/* Copy button: [data-corn-copy="#selector"] copies the target's text. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function fallback(text) {
    var prev = document.activeElement, ta = document.createElement('textarea');
    ta.value = text; ta.readOnly = true;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (prev && prev.isConnected && prev.focus) prev.focus({ preventScroll: true });
    return ok;
  }
  function isIcon(n) {
    return n.nodeType === 1 && (/^svg$/i.test(n.tagName) || (n.querySelector('svg') && !n.textContent.trim()));
  }

  Corn.copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(text); });
    }
    return Promise.resolve(fallback(text));
  };

  Corn.define('copy', '[data-corn-copy]', function (btn) {
    var saved = null, timer = 0, dead = false;
    function restore() {
      btn.removeAttribute('data-state');
      if (saved) { btn.replaceChildren.apply(btn, saved); saved = null; }
    }
    function onClick() {
      var sel = btn.getAttribute('data-corn-copy'), target = null;
      try { target = sel ? document.querySelector(sel) : null; } catch (e) { target = null; }
      var text = target ? target.textContent : '';
      (text ? Corn.copyText(text) : Promise.resolve(false)).then(function (ok) {
        if (dead) return;
        clearTimeout(timer);
        var i18n = Corn.config ? Corn.config().i18n : {};
        var msg = ok ? (btn.getAttribute('data-corn-copied') || i18n.copied || '已复制') : (i18n.copyFailed || '复制失败');
        if (!saved) saved = [].slice.call(btn.childNodes);
        var next = [];
        for (var i = 0; i < saved.length; i++) if (isIcon(saved[i])) next.push(saved[i]);
        next.push(document.createTextNode(msg));
        btn.replaceChildren.apply(btn, next);
        btn.setAttribute('data-state', ok ? 'ok' : 'error');
        timer = setTimeout(function () { timer = 0; restore(); }, 1800);
      });
    }
    btn.addEventListener('click', onClick);
    return function () { dead = true; clearTimeout(timer); timer = 0; restore(); btn.removeEventListener('click', onClick); };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
