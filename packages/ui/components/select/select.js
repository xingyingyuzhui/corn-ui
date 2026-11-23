/* Custom Select: progressive enhancement for <select class="corn-select" data-corn-select>.
   Keeps native <select> for forms/events; renders combobox trigger + popover="manual" listbox. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var ENABLED = '[role="option"]:not([disabled]):not([aria-disabled="true"])';
  var MIRROR = ['corn-input-sm', 'corn-input-xs', 'corn-mono'];

  function el(tag, cls, attrs, ns) {
    var node = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
    if (cls) node.className = cls;
    if (attrs) for (var k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }

  function chevron() {
    var span = el('span', 'corn-select-chevron', { 'aria-hidden': 'true' });
    var svg = el('svg', '', {
      viewBox: '0 0 16 16', width: '14', height: '14', fill: 'none',
      stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }, SVG_NS);
    svg.appendChild(el('path', '', { d: 'm4 6 4 4 4-4' }, SVG_NS));
    span.appendChild(svg);
    return span;
  }

  function labelText(lab, exclude) {
    var out = '';
    for (var n = lab.firstChild; n; n = n.nextSibling) {
      if (n !== exclude && (n.nodeType !== 1 || !n.contains(exclude))) out += n.textContent || '';
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function setOpt(node, attr, val) {
    if (val === null || val === '') node.removeAttribute(attr);
    else node.setAttribute(attr, val);
  }

  Corn.define('select', '[data-corn-select]', function (sel) {
    if (!sel || sel.tagName !== 'SELECT' || sel.multiple || !sel.parentNode) return;

    var prevTab = sel.getAttribute('tabindex'), prevHidden = sel.getAttribute('aria-hidden');
    var menuId = Corn.uid('corn-sel-list');
    var wrap = el('span', 'corn-select-wrap');
    var trigger = el('button', 'corn-select-trigger', {
      type: 'button', role: 'combobox', 'aria-haspopup': 'listbox',
      'aria-expanded': 'false', 'aria-controls': menuId
    });
    var valueEl = el('span', 'corn-select-value');
    trigger.appendChild(valueEl);
    trigger.appendChild(chevron());

    var menu = el('div', 'corn-select-menu', { id: menuId, role: 'listbox' });
    var canPop = typeof menu.showPopover === 'function';
    if (canPop) { menu.setAttribute('popover', 'manual'); menu.setAttribute('data-popover', ''); }
    else menu.hidden = true;

    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    wrap.appendChild(trigger);
    wrap.appendChild(menu);
    sel.classList.add('corn-select-native');
    sel.setAttribute('tabindex', '-1');
    sel.setAttribute('aria-hidden', 'true');

    var genLabel = null, labels = sel.labels ? [].slice.call(sel.labels) : [];
    var typeBuf = '', typeTimer = 0, resetTimer = 0;

    function options() { return [].slice.call(menu.querySelectorAll(ENABLED)); }
    function isOpen() { return canPop ? menu.matches(':popover-open') : !menu.hidden; }

    function syncAttrs() {
      var i, alb = sel.getAttribute('aria-labelledby'), al = sel.getAttribute('aria-label'), lab = labels[0];
      for (i = 0; i < MIRROR.length; i++) trigger.classList.toggle(MIRROR[i], sel.classList.contains(MIRROR[i]));
      trigger.disabled = sel.disabled;
      if (sel.disabled && isOpen()) close(false);
      setOpt(trigger, 'aria-invalid', sel.getAttribute('aria-invalid'));
      setOpt(trigger, 'aria-required', sel.required || sel.getAttribute('aria-required') === 'true' ? 'true' : null);
      setOpt(trigger, 'aria-describedby', sel.getAttribute('aria-describedby'));
      if (!alb && !al && lab) {
        if (lab.contains(wrap)) al = labelText(lab, wrap);
        else { if (!lab.id) { genLabel = lab; lab.id = Corn.uid('corn-sel-lbl'); } alb = lab.id; }
      }
      setOpt(trigger, 'aria-labelledby', alb || null);
      setOpt(trigger, 'aria-label', alb ? null : (al || null));
    }

    function optionBtn(opt, idx, grpDis) {
      var btn = el('button', 'corn-select-option', { type: 'button', role: 'option', tabindex: '-1', 'data-index': String(idx), 'aria-selected': 'false' });
      if (opt.disabled || grpDis) { btn.disabled = true; btn.setAttribute('aria-disabled', 'true'); }
      var txt = el('span', 'corn-select-option-label'); txt.textContent = opt.textContent.trim();
      btn.appendChild(txt); return btn;
    }

    function rebuild() {
      menu.replaceChildren();
      for (var idx = 0, i = 0; i < sel.children.length; i++) {
        var ch = sel.children[i];
        if (ch.tagName === 'OPTGROUP') {
          var gid = Corn.uid('corn-sel-grp'), grp = el('div', 'corn-select-group', { role: 'group', 'aria-labelledby': gid });
          var lbl = el('div', 'corn-select-group-label', { id: gid, role: 'presentation' }); lbl.textContent = ch.label || '';
          grp.appendChild(lbl);
          for (var j = 0; j < ch.children.length; j++) if (ch.children[j].tagName === 'OPTION') grp.appendChild(optionBtn(ch.children[j], idx++, ch.disabled));
          menu.appendChild(grp);
        } else if (ch.tagName === 'OPTION') menu.appendChild(optionBtn(ch, idx++, false));
      }
      sync();
    }

    function sync() {
      syncAttrs();
      var idx = sel.selectedIndex, cur = idx >= 0 ? sel.options[idx] : null;
      valueEl.textContent = cur ? cur.textContent.trim() : '';
      for (var btns = menu.querySelectorAll('[role="option"]'), i = 0; i < btns.length; i++) {
        btns[i].setAttribute('aria-selected', String(btns[i].getAttribute('data-index') === String(idx)));
      }
    }

    function place() { menu.style.minWidth = Math.round(trigger.getBoundingClientRect().width) + 'px'; Corn._place(trigger, menu, 6, 8); }
    var entry = { el: menu, trigger: trigger, close: close, place: canPop ? place : null };
    function focusOpt(opt) { if (!opt) return; opt.focus({ preventScroll: true }); if (opt.scrollIntoView) opt.scrollIntoView({ block: 'nearest' }); }

    function open(mode) {
      if (sel.disabled || isOpen()) return;
      sync(); Corn._overlays.open(entry);
      if (canPop) { menu.showPopover(); place(); } else menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      var list = options(), target = mode === 'first' ? list[0] : mode === 'last' ? list[list.length - 1] : null;
      if (!target) {
        for (var i = 0; i < list.length; i++) if (list[i].getAttribute('aria-selected') === 'true') { target = list[i]; break; }
        target = target || list[0];
      }
      focusOpt(target);
    }

    function close(refocus) {
      clearTimeout(typeTimer); typeBuf = '';
      if (!isOpen()) { Corn._overlays.close(entry); return; }
      if (canPop) menu.hidePopover(); else menu.hidden = true;
      Corn._overlays.close(entry);
      trigger.setAttribute('aria-expanded', 'false');
      if (refocus && trigger.isConnected) trigger.focus();
    }

    function choose(item) {
      if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;
      var idx = Number(item.getAttribute('data-index'));
      if (isNaN(idx) || !sel.options[idx]) return;
      var changed = sel.selectedIndex !== idx; sel.selectedIndex = idx; sync();
      if (changed) { sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
      close(true);
    }

    function onToggle(e) { if (e.newState === 'closed') { Corn._overlays.close(entry); trigger.setAttribute('aria-expanded', 'false'); } }
    function onTriggerClick() { if (isOpen()) close(true); else open(); }
    function onTriggerKey(e) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); if (isOpen()) close(true); else open(); }
      else if (e.key === 'ArrowUp' || e.key === 'End') { e.preventDefault(); open('last'); }
      else if (e.key === 'Home') { e.preventDefault(); open('first'); }
    }
    function onMenuKey(e) {
      var list = options(), i = list.indexOf(document.activeElement);
      var map = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 };
      if (e.key in map) { e.preventDefault(); if (list.length) focusOpt(list[(map[e.key] + list.length) % list.length]); }
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); if (i >= 0) choose(list[i]); }
      else if (e.key === 'Tab') close(false);
      else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && list.length) {
        var ch = e.key.toLowerCase(); clearTimeout(typeTimer);
        typeBuf = typeBuf === ch ? ch : typeBuf + ch;
        typeTimer = setTimeout(function () { typeBuf = ''; }, 500);
        for (var start = typeBuf.length === 1 ? (i + 1) % list.length : Math.max(0, i), k = 0; k < list.length; k++) {
          var cand = list[(start + k) % list.length];
          if (cand.textContent.trim().toLowerCase().indexOf(typeBuf) === 0) { e.preventDefault(); focusOpt(cand); break; }
        }
      }
    }
    function onMenuClick(e) { var item = e.target.closest('[role="option"]'); if (item) choose(item); else e.preventDefault(); }
    function onLabelClick(e) { if (!wrap.contains(e.target) && !menu.contains(e.target)) { e.preventDefault(); if (!sel.disabled) trigger.focus(); } }
    function onNativeFocus() { if (!sel.disabled && trigger.isConnected) trigger.focus(); }
    function onFormReset() { clearTimeout(resetTimer); resetTimer = setTimeout(sync, 0); }

    rebuild();
    var mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) if (recs[i].type !== 'attributes' || recs[i].target !== sel) { rebuild(); return; }
      sync();
    }) : null;
    if (mo) mo.observe(sel, { childList: true, subtree: true, attributes: true, characterData: true });

    var bound = [
      [sel, 'change', sync], [sel, 'corn:sync', sync], [sel, 'focus', onNativeFocus],
      [menu, 'toggle', onToggle], [menu, 'keydown', onMenuKey], [menu, 'click', onMenuClick],
      [trigger, 'click', onTriggerClick], [trigger, 'keydown', onTriggerKey]
    ];
    if (sel.form) bound.push([sel.form, 'reset', onFormReset]);
    for (var li = 0; li < labels.length; li++) bound.push([labels[li], 'click', onLabelClick]);
    bound.forEach(function (b) { b[0].addEventListener(b[1], b[2]); });

    return function () {
      close(false); clearTimeout(resetTimer); if (mo) mo.disconnect();
      bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2]); });
      if (genLabel) genLabel.removeAttribute('id');
      sel.classList.remove('corn-select-native');
      setOpt(sel, 'tabindex', prevTab); setOpt(sel, 'aria-hidden', prevHidden);
      if (wrap.parentNode) { wrap.parentNode.insertBefore(sel, wrap); wrap.remove(); }
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
