/* Menu button: [data-corn-menu] toggles the role=menu it aria-controls.
   Uses popover="manual" with CSS anchor positioning where supported and
   JS-computed coordinates elsewhere; pre-popover engines use hidden + absolute. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var ITEM_SEL = '[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"]';
  var ENABLED_SEL = ':is(' + ITEM_SEL + '):not([disabled]):not([aria-disabled="true"])';

  Corn.define('menu', '[data-corn-menu]', function (btn) {
    var menu = document.getElementById(btn.getAttribute('aria-controls'));
    if (!menu) { console.warn('[corn] menu: aria-controls target not found', btn); return; }
    var canPopover = typeof menu.showPopover === 'function';
    var anchored = canPopover && window.CSS &&
      CSS.supports('anchor-name: --a') && CSS.supports('position-area: block-end') && CSS.supports('top: anchor(bottom)');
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
    } else menu.hidden = true;

    var typeBuf = '', typeTimer = 0;
    function items() { return [].slice.call(menu.querySelectorAll(ENABLED_SEL)); }
    function isOpen() { return canPopover ? menu.matches(':popover-open') : !menu.hidden; }
    function place() { Corn._place(btn, menu, 6, 8); }
    var entry = { el: menu, trigger: btn, close: close, place: canPopover && !anchored ? place : null };

    function open(focusLast) {
      if (isOpen()) return;
      Corn._overlays.open(entry);
      if (canPopover) { menu.showPopover(); if (!anchored) place(); } else menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      var list = items();
      list.forEach(function (i) { i.tabIndex = -1; });
      if (list.length) list[focusLast ? list.length - 1 : 0].focus();
    }
    function close(refocus) {
      clearTimeout(typeTimer); typeBuf = '';
      if (!isOpen()) { Corn._overlays.close(entry); return; }
      if (canPopover) menu.hidePopover(); else menu.hidden = true;
      Corn._overlays.close(entry);
      btn.setAttribute('aria-expanded', 'false');
      if (refocus && btn.isConnected) btn.focus();
    }
    function onToggle(e) {
      if (e.newState !== 'closed') return;
      Corn._overlays.close(entry);
      btn.setAttribute('aria-expanded', 'false');
    }
    function onBtnClick() { if (isOpen()) close(true); else open(false); }
    function onBtnKey(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(e.key === 'ArrowUp'); }
    }
    function onMenuKey(e) {
      var list = items(), i = list.indexOf(document.activeElement);
      var map = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 };
      if (e.key in map) {
        e.preventDefault();
        if (list.length) list[(map[e.key] + list.length) % list.length].focus();
      } else if (e.key === 'Tab') close(false);
      else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && list.length) {
        var ch = e.key.toLowerCase();
        clearTimeout(typeTimer);
        typeBuf = typeBuf === ch ? ch : typeBuf + ch;
        typeTimer = setTimeout(function () { typeBuf = ''; }, 500);
        var start = typeBuf.length === 1 ? (i + 1) % list.length : Math.max(0, i);
        for (var k = 0; k < list.length; k++) {
          var cand = list[(start + k) % list.length];
          if (cand.textContent.trim().toLowerCase().indexOf(typeBuf) === 0) { e.preventDefault(); cand.focus(); break; }
        }
      }
    }
    function onMenuClick(e) {
      var item = e.target.closest(ITEM_SEL);
      if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;
      var role = item.getAttribute('role');
      if (role === 'menuitemcheckbox') item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
      else if (role === 'menuitemradio') {
        var scope = item.closest('[role="group"]') || menu;
        [].forEach.call(scope.querySelectorAll('[role="menuitemradio"]'), function (r) { r.setAttribute('aria-checked', String(r === item)); });
      }
      var detail = { value: item.value || item.textContent.trim(), item: item };
      if (role !== 'menuitem') detail.checked = item.getAttribute('aria-checked') === 'true';
      Corn.emit(menu, 'select', detail);
      close(true);
    }

    menu.addEventListener('toggle', onToggle); btn.addEventListener('click', onBtnClick);
    btn.addEventListener('keydown', onBtnKey); menu.addEventListener('keydown', onMenuKey);
    menu.addEventListener('click', onMenuClick);
    return function () {
      close(false);
      menu.removeEventListener('toggle', onToggle); btn.removeEventListener('click', onBtnClick);
      btn.removeEventListener('keydown', onBtnKey); menu.removeEventListener('keydown', onMenuKey);
      menu.removeEventListener('click', onMenuClick);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
