/* Stat count-up: [data-corn-count] animates once when first visible.
   Exposes final value via role="img" + aria-label and cleans up on destroy. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function format(n, decimals, locale) {
    var opts = { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
    try { return n.toLocaleString(locale, opts); } catch (e) { return n.toLocaleString('zh-CN', opts); }
  }

  Corn.define('stat-count', '[data-corn-count]', function (el) {
    var finalText = el.textContent.trim(), prevRole = el.getAttribute('role'), prevLabel = el.getAttribute('aria-label');
    if (!prevRole) el.setAttribute('role', 'img');
    el.setAttribute('aria-label', finalText);

    var rafId = 0, io = null, card = null, started = false, doneText = finalText;
    function run() {
      var target = parseFloat(el.getAttribute('data-corn-count'));
      if (isNaN(target)) return;
      var raw = parseInt(el.getAttribute('data-decimals') || '0', 10);
      var decimals = isNaN(raw) ? 0 : Math.min(20, Math.max(0, raw));
      var suffix = el.getAttribute('data-suffix') || '', locale = Corn.config ? Corn.config().locale : 'zh-CN';
      doneText = format(target, decimals, locale) + suffix; started = true;
      card = el.closest('.corn-stat');
      if (card) card.classList.add('is-counting');
      if (Corn.reducedMotion()) { el.textContent = doneText; return; }
      var start = performance.now(), dur = 1100;
      (function tick(now) {
        if (!el.isConnected) return;
        var t = Math.min(1, (now - start) / dur);
        el.textContent = format(target * (1 - Math.pow(1 - t, 3)), decimals, locale) + suffix;
        rafId = t < 1 ? requestAnimationFrame(tick) : 0;
      })(start);
    }

    if (!('IntersectionObserver' in window)) run();
    else {
      io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { io.disconnect(); io = null; run(); }
      }, { threshold: 0.4 });
      io.observe(el);
    }

    return function () {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (io) { io.disconnect(); io = null; }
      if (card) card.classList.remove('is-counting');
      if (started) el.textContent = doneText || finalText;
      if (prevRole === null) el.removeAttribute('role'); else el.setAttribute('role', prevRole);
      if (prevLabel === null) el.removeAttribute('aria-label'); else el.setAttribute('aria-label', prevLabel);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
