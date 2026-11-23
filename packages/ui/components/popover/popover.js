/* Popover: [data-corn-popover] toggles popover="manual" card with edge clamping. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var FOCUSABLE = '[autofocus],a[href],:is(button,input,select,textarea):not([disabled]),[tabindex]:not([tabindex="-1"])';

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
    } else pop.hidden = true;

    function isOpen() { return canPopover ? pop.matches(':popover-open') : !pop.hidden; }
    function place() { Corn._place(btn, pop, 8, 8); }
    var entry = { el: pop, trigger: btn, close: close, place: canPopover ? place : null };

    function open() {
      if (isOpen()) return;
      Corn._overlays.open(entry);
      if (canPopover) { pop.showPopover(); place(); } else pop.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      var target = pop.querySelector(FOCUSABLE);
      if (target) target.focus({ preventScroll: true });
      else {
        if (!pop.hasAttribute('tabindex')) pop.setAttribute('tabindex', '-1');
        pop.focus({ preventScroll: true });
      }
    }
    function close(refocus) {
      if (!isOpen()) { Corn._overlays.close(entry); return; }
      if (canPopover) pop.hidePopover(); else pop.hidden = true;
      Corn._overlays.close(entry);
      btn.setAttribute('aria-expanded', 'false');
      if (refocus && btn.isConnected) btn.focus();
      Corn.emit(pop, 'close', { value: '' });
    }
    function onBtnClick() { if (isOpen()) close(true); else open(); }
    function onPopClick(e) { if (e.target.closest('[data-corn-popover-close]')) close(true); }
    function onToggle(e) {
      if (e.newState !== 'closed') return;
      Corn._overlays.close(entry);
      btn.setAttribute('aria-expanded', 'false');
    }
    btn.addEventListener('click', onBtnClick);
    pop.addEventListener('click', onPopClick);
    pop.addEventListener('toggle', onToggle);
    return function () {
      close(false);
      btn.removeEventListener('click', onBtnClick);
      pop.removeEventListener('click', onPopClick);
      pop.removeEventListener('toggle', onToggle);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
