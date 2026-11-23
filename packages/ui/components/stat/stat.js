/* Stat count-up: [data-corn-count] animates once when first visible.
   Exposes the final value via role="img" + aria-label without inserting
   sibling DOM nodes (safe for React/Vue hydration) and cleans up on destroy. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function format(n, decimals) {
    return n.toLocaleString('zh-CN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }

  Corn.define('stat-count', '[data-corn-count]', function (el) {
    var finalText = el.textContent.trim();
    var prevRole = el.getAttribute('role');
    var prevLabel = el.getAttribute('aria-label');
    if (!prevRole) el.setAttribute('role', 'img');
    el.setAttribute('aria-label', finalText);

    var rafId = 0;
    var io = null;

    function run() {
      var target = parseFloat(el.getAttribute('data-corn-count'));
      if (isNaN(target)) return;
      var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
      var suffix = el.getAttribute('data-suffix') || '';
      var card = el.closest('.corn-stat');
      if (card) card.classList.add('is-counting');
      if (Corn.reducedMotion()) {
        el.textContent = format(target, decimals) + suffix;
        return;
      }
      var start = performance.now();
      var dur = 1100;
      (function tick(now) {
        if (!el.isConnected) return;
        var t = Math.min(1, (now - start) / dur);
        var eased = 1 - Math.pow(1 - t, 3);
        el.textContent = format(target * eased, decimals) + suffix;
        if (t < 1) rafId = requestAnimationFrame(tick);
        else rafId = 0;
      })(start);
    }

    if (!('IntersectionObserver' in window)) {
      run();
    } else {
      io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) {
          io.disconnect();
          io = null;
          run();
        }
      }, { threshold: 0.4 });
      io.observe(el);
    }

    return function () {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (io) { io.disconnect(); io = null; }
      if (prevRole === null) el.removeAttribute('role'); else el.setAttribute('role', prevRole);
      if (prevLabel === null) el.removeAttribute('aria-label'); else el.setAttribute('aria-label', prevLabel);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
