/* Menu button: [data-corn-menu] toggles the role=menu it aria-controls.
   The menu uses popover="manual" (top layer, explicit toggle so re-clicking
   the trigger closes instead of light-dismiss + re-open), pinned with CSS
   anchor positioning where supported and JS-computed coordinates elsewhere;
   pre-popover engines fall back to hidden + absolute. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var activeClose = null;
  var ITEM_SEL = '[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"]';
  var ENABLED_SEL = '[role="menuitem"]:not([disabled]):not([aria-disabled="true"]),' +
    '[role="menuitemcheckbox"]:not([disabled]):not([aria-disabled="true"]),' +
    '[role="menuitemradio"]:not([disabled]):not([aria-disabled="true"])';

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

    var typeBuf = '', typeTimer = 0;
    function items() { return [].slice.call(menu.querySelectorAll(ENABLED_SEL)); }
    function isOpen() { return canPopover ? menu.matches(':popover-open') : !menu.hidden; }

    function place() { Corn._place(btn, menu, 6, 8); }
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
      clearTimeout(typeTimer);
      typeBuf = '';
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
      } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && list.length) {
        var ch = e.key.toLowerCase();
        clearTimeout(typeTimer);
        typeBuf = typeBuf === ch ? ch : typeBuf + ch;
        typeTimer = setTimeout(function () { typeBuf = ''; }, 500);
        var start = typeBuf.length === 1 ? (i + 1) % list.length : Math.max(0, i);
        for (var k = 0; k < list.length; k++) {
          var cand = list[(start + k) % list.length];
          if (cand.textContent.trim().toLowerCase().indexOf(typeBuf) === 0) {
            e.preventDefault();
            cand.focus();
            break;
          }
        }
      }
    }
    function onMenuClick(e) {
      var item = e.target.closest(ITEM_SEL);
      if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;
      var role = item.getAttribute('role');
      if (role === 'menuitemcheckbox') {
        item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
      } else if (role === 'menuitemradio') {
        var scope = item.closest('[role="group"]') || menu;
        [].forEach.call(scope.querySelectorAll('[role="menuitemradio"]'), function (r) {
          r.setAttribute('aria-checked', String(r === item));
        });
      }
      var detail = { value: item.value || item.textContent.trim(), item: item };
      if (role !== 'menuitem') detail.checked = item.getAttribute('aria-checked') === 'true';
      Corn.emit(menu, 'select', detail);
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
