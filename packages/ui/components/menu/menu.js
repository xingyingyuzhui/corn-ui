/* Menu button: [data-corn-menu] toggles the role=menu it aria-controls.
   The menu uses popover="manual" (top layer, explicit toggle so re-clicking
   the trigger closes instead of light-dismiss + re-open), pinned with CSS
   anchor positioning where supported and JS-computed coordinates elsewhere;
   pre-popover engines fall back to hidden + absolute. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var activeClose = null;

  Corn.define('menu', '[data-corn-menu]', function (btn) {
    var menu = document.getElementById(btn.getAttribute('aria-controls'));
    if (!menu) {
      console.warn('[corn] menu: aria-controls target not found', btn);
      return;
    }
    var canPopover = typeof menu.showPopover === 'function';
    var anchored = canPopover && window.CSS &&
      CSS.supports('anchor-name: --a') &&
      CSS.supports('position-area: block-end') &&
      CSS.supports('top: anchor(bottom)');
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    if (canPopover) {
      menu.setAttribute('popover', 'manual');
      menu.removeAttribute('hidden');
      menu.setAttribute('data-popover', '');
      if (anchored) {
        var name = '--' + Corn.uid('anchor');
        btn.style.setProperty('anchor-name', name);
        menu.style.setProperty('position-anchor', name);
        menu.setAttribute('data-anchored', '');
      }
    } else {
      menu.hidden = true;
    }

    function items() {
      return [].slice.call(menu.querySelectorAll('[role="menuitem"]:not([disabled]):not([aria-disabled="true"])'));
    }
    function isOpen() { return canPopover ? menu.matches(':popover-open') : !menu.hidden; }

    var GAP = 6, EDGE = 8;
    function place() {
      var r = btn.getBoundingClientRect();
      menu.style.maxHeight = '';
      var mw = menu.offsetWidth, mh = menu.offsetHeight;
      var below = window.innerHeight - r.bottom - GAP - EDGE;
      var above = r.top - GAP - EDGE;
      var origin = mh <= below ? 'bottom' : (above > below ? 'top' : 'bottom');
      var avail = origin === 'bottom' ? below : above;
      menu.style.maxHeight = mh > avail ? Math.max(80, avail) + 'px' : '';
      menu.style.overflowY = 'auto';
      menu.style.maxWidth = (window.innerWidth - EDGE * 2) + 'px';
      mw = menu.offsetWidth; var h = menu.offsetHeight;
      var top = origin === 'bottom' ? r.bottom + GAP : r.top - GAP - h;
      top = Math.min(Math.max(EDGE, top), Math.max(EDGE, window.innerHeight - h - EDGE));
      var left = menu.getAttribute('data-align') === 'end' ? r.right - mw : r.left;
      left = Math.min(Math.max(EDGE, left), Math.max(EDGE, window.innerWidth - mw - EDGE));
      menu.style.top = top + 'px';
      menu.style.left = left + 'px';
      menu.style.setProperty('--corn-pop-origin', origin === 'bottom' ? 'top' : 'bottom');
    }
    function onReflow(e) {
      if (e && e.target && e.target.nodeType === 1 && menu.contains(e.target)) return;
      if (!btn.isConnected) { close(false); return; }
      var r = btn.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
        close(false);
        return;
      }
      if (canPopover && !anchored) place();
    }
    function outside(e) {
      if (!menu.contains(e.target) && !btn.contains(e.target)) close(false);
    }
    function onDocKey(e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !isOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      close(menu.contains(document.activeElement) || btn.contains(document.activeElement));
    }
    function onDocFocus(e) {
      if (isOpen() && !menu.contains(e.target) && !btn.contains(e.target)) close(false);
    }
    function watch(on) {
      var fn = on ? 'addEventListener' : 'removeEventListener';
      window[fn]('resize', onReflow);
      document[fn]('scroll', onReflow, true);
      document[fn]('pointerdown', outside, true);
      document[fn]('keydown', onDocKey, true);
      document[fn]('focusin', onDocFocus);
    }
    function open(focusLast) {
      if (activeClose && activeClose !== close) activeClose(false);
      activeClose = close;
      if (canPopover) {
        menu.showPopover();
        if (!anchored) place();
      } else {
        menu.hidden = false;
      }
      btn.setAttribute('aria-expanded', 'true');
      var list = items();
      list.forEach(function (i) { i.tabIndex = -1; });
      if (list.length) list[focusLast ? list.length - 1 : 0].focus();
      watch(true);
    }
    function close(refocus) {
      if (!isOpen()) return;
      if (activeClose === close) activeClose = null;
      if (canPopover) menu.hidePopover(); else menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      watch(false);
      if (refocus && btn.isConnected) btn.focus();
    }
    function onToggle(e) {
      if (e.newState !== 'closed') return;
      if (activeClose === close) activeClose = null;
      btn.setAttribute('aria-expanded', 'false');
      watch(false);
    }
    function onBtnClick() { if (isOpen()) close(true); else open(false); }
    function onBtnKey(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        open(e.key === 'ArrowUp');
      }
    }
    function onMenuKey(e) {
      var list = items();
      var i = list.indexOf(document.activeElement);
      var map = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 };
      if (e.key in map) {
        e.preventDefault();
        if (list.length) list[(map[e.key] + list.length) % list.length].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      } else if (e.key === 'Tab') {
        close(false);
      }
    }
    function onMenuClick(e) {
      var item = e.target.closest('[role="menuitem"]');
      if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;
      Corn.emit(menu, 'select', { value: item.value || item.textContent.trim(), item: item });
      close(true);
    }

    menu.addEventListener('toggle', onToggle);
    btn.addEventListener('click', onBtnClick);
    btn.addEventListener('keydown', onBtnKey);
    menu.addEventListener('keydown', onMenuKey);
    menu.addEventListener('click', onMenuClick);

    return function () {
      close(false);
      watch(false);
      menu.removeEventListener('toggle', onToggle);
      btn.removeEventListener('click', onBtnClick);
      btn.removeEventListener('keydown', onBtnKey);
      menu.removeEventListener('keydown', onMenuKey);
      menu.removeEventListener('click', onMenuClick);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
