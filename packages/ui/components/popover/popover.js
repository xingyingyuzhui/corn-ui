/* Popover: [data-corn-popover] toggles popover="manual" card with edge clamping. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var activeClose = null;
  var FOCUSABLE = '[autofocus],a[href],button:not([disabled]),input:not([disabled]),' +
    'select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  Corn.define('popover', '[data-corn-popover]', function (btn) {
    var id = btn.getAttribute('aria-controls') || btn.getAttribute('data-corn-popover');
    var pop = id && document.getElementById(id);
    if (!pop) return;
    var canPopover = typeof pop.showPopover === 'function';
    if (!btn.hasAttribute('aria-haspopup')) btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    if (canPopover) {
      pop.setAttribute('popover', 'manual');
      pop.removeAttribute('hidden');
      pop.setAttribute('data-popover', '');
    } else {
      pop.hidden = true;
    }

    function isOpen() { return canPopover ? pop.matches(':popover-open') : !pop.hidden; }
    function place() { Corn._place(btn, pop, 8, 8); }
    function onReflow(e) {
      if (e && e.target && e.target.nodeType === 1 && pop.contains(e.target)) return;
      if (!btn.isConnected) { close(false); return; }
      var r = btn.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
        close(false); return;
      }
      if (canPopover) place();
    }
    function outside(e) {
      if (!pop.contains(e.target) && !btn.contains(e.target)) close(false);
    }
    function onDocKey(e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !isOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      close(pop.contains(document.activeElement) || btn.contains(document.activeElement));
    }
    function watch(on) {
      var fn = on ? 'addEventListener' : 'removeEventListener';
      window[fn]('resize', onReflow);
      document[fn]('scroll', onReflow, true);
      document[fn]('pointerdown', outside, true);
      document[fn]('keydown', onDocKey, true);
    }
    function open() {
      if (activeClose && activeClose !== close) activeClose(false);
      activeClose = close;
      if (canPopover) { pop.showPopover(); place(); } else { pop.hidden = false; }
      btn.setAttribute('aria-expanded', 'true');
      var target = pop.querySelector(FOCUSABLE);
      if (target) target.focus({ preventScroll: true });
      else {
        if (!pop.hasAttribute('tabindex')) pop.setAttribute('tabindex', '-1');
        pop.focus({ preventScroll: true });
      }
      watch(true);
    }
    function close(refocus) {
      if (!isOpen()) return;
      if (activeClose === close) activeClose = null;
      if (canPopover) pop.hidePopover(); else pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      watch(false);
      if (refocus && btn.isConnected) btn.focus();
      Corn.emit(pop, 'close', { value: '' });
    }
    function onBtnClick() { if (isOpen()) close(true); else open(); }
    function onPopClick(e) {
      if (e.target.closest('[data-corn-popover-close]')) close(true);
    }
    function onToggle(e) {
      if (e.newState !== 'closed') return;
      if (activeClose === close) activeClose = null;
      btn.setAttribute('aria-expanded', 'false');
      watch(false);
    }
    btn.addEventListener('click', onBtnClick);
    pop.addEventListener('click', onPopClick);
    pop.addEventListener('toggle', onToggle);
    return function () {
      close(false);
      watch(false);
      btn.removeEventListener('click', onBtnClick);
      pop.removeEventListener('click', onPopClick);
      pop.removeEventListener('toggle', onToggle);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
