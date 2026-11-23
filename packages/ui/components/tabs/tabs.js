/* Tabs ([data-corn-tabs]) and segmented control ([data-corn-segmented]).
   The sliding indicator is measured with a ResizeObserver so controls hidden
   at boot still render once laid out. Queries stay live for SPA mutations,
   skip disabled items, tolerate empty lists, and return teardown callbacks. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function isDisabled(el) {
    return !!(el && (el.disabled || el.getAttribute('aria-disabled') === 'true'));
  }

  /** Keep the indicator on `current()`; returns { sync, destroy }. */
  function track(list, current) {
    function sync(instant) {
      var item = current();
      if (!item || !item.offsetWidth) {
        list.classList.remove('is-enhanced');
        return;
      }
      var first = !list.classList.contains('is-enhanced');
      list.classList.add('is-enhanced');
      list.classList.toggle('is-instant', !!instant || first);
      list.style.setProperty('--_x', item.offsetLeft + 'px');
      list.style.setProperty('--_w', item.offsetWidth + 'px');
      list.style.setProperty('--_y', item.offsetTop + 'px');
      list.style.setProperty('--_h', item.offsetHeight + 'px');
    }
    var ro = null;
    function onResize() { sync(true); }
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(onResize);
      ro.observe(list);
    } else {
      window.addEventListener('resize', onResize);
    }
    function destroy() {
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', onResize);
      list.classList.remove('is-enhanced', 'is-instant');
    }
    return { sync: sync, destroy: destroy };
  }

  function arrowNav(items, e, vertical) {
    if (!items.length) return null;
    var i = items.indexOf(document.activeElement);
    if (i < 0) return null;
    var map = vertical
      ? { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }
      : { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 };
    if (!(e.key in map)) return null;
    e.preventDefault();
    return items[(map[e.key] + items.length) % items.length];
  }

  function own(root, selector) {
    return [].filter.call(root.querySelectorAll(selector), function (el) {
      return el.closest('[data-corn-tabs]') === root;
    });
  }

  Corn.define('tabs', '[data-corn-tabs]', function (root) {
    var list = own(root, '[role="tablist"]')[0];
    if (!list) {
      console.warn('[corn] tabs: no role="tablist" inside', root);
      return;
    }
    function getTabs() { return [].slice.call(list.querySelectorAll('[role="tab"]')); }
    function getPanels() { return own(root, '[role="tabpanel"]'); }
    function enabled() { return getTabs().filter(function (t) { return !isDisabled(t); }); }
    function wire() {
      var tabs = getTabs(), panels = getPanels();
      tabs.forEach(function (tab, i) {
        var panel = panels[i];
        tab.id = tab.id || Corn.uid('corn-tab');
        if (panel) {
          panel.id = panel.id || Corn.uid('corn-panel');
          tab.setAttribute('aria-controls', panel.id);
          panel.setAttribute('aria-labelledby', tab.id);
          panel.tabIndex = 0;
        }
      });
      return { tabs: tabs, panels: panels };
    }

    var initPair = wire();
    if (initPair.tabs.length !== initPair.panels.length) {
      console.warn('[corn] tabs: tab and panel counts differ', root);
    }

    function activeTab() {
      var listEnabled = enabled();
      return listEnabled.find(function (t) { return t.getAttribute('aria-selected') === 'true'; }) || listEnabled[0] || null;
    }

    var tracker = track(list, activeTab);

    function select(target, focus, silent) {
      if (!target || isDisabled(target)) return;
      var pair = wire();
      var tabs = pair.tabs, panels = pair.panels;
      var i = tabs.indexOf(target);
      if (i < 0) return;
      tabs.forEach(function (tab, j) {
        var on = j === i;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        if (panels[j]) panels[j].hidden = !on;
      });
      if (focus) target.focus();
      if (!silent && target.scrollIntoView && (list.scrollWidth > list.clientWidth || list.scrollHeight > list.clientHeight)) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      tracker.sync(silent);
      if (!silent) Corn.emit(root, 'change', { index: i, value: target.textContent.trim() });
    }

    var start = activeTab();
    if (start) select(start, false, true);

    function onClick(e) {
      var tab = e.target && e.target.closest && e.target.closest('[role="tab"]');
      if (tab && list.contains(tab) && !isDisabled(tab)) select(tab, false, false);
    }
    function onKeyDown(e) {
      var next = arrowNav(enabled(), e, list.getAttribute('aria-orientation') === 'vertical');
      if (next) select(next, true, false);
    }
    list.addEventListener('click', onClick);
    list.addEventListener('keydown', onKeyDown);

    return function () {
      tracker.destroy();
      list.removeEventListener('click', onClick);
      list.removeEventListener('keydown', onKeyDown);
    };
  });

  Corn.define('segmented', '[data-corn-segmented]', function (list) {
    function getItems() { return [].slice.call(list.querySelectorAll('button')); }
    function enabled() { return getItems().filter(function (b) { return !isDisabled(b); }); }
    function activeItem() {
      var listEnabled = enabled();
      return listEnabled.find(function (b) { return b.getAttribute('aria-pressed') === 'true'; }) || listEnabled[0] || null;
    }

    var tracker = track(list, activeItem);

    function select(target, silent) {
      if (!target || isDisabled(target)) return;
      var items = getItems();
      var i = items.indexOf(target);
      if (i < 0) return;
      items.forEach(function (b, j) {
        var on = j === i;
        b.setAttribute('aria-pressed', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      if (!silent && target.scrollIntoView && list.scrollWidth > list.clientWidth) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      tracker.sync(silent);
      if (!silent) Corn.emit(list, 'change', { index: i, value: target.value || target.textContent.trim() });
    }

    var start = activeItem();
    if (start) select(start, true);

    function onClick(e) {
      var btn = e.target && e.target.closest && e.target.closest('button');
      if (btn && list.contains(btn) && !isDisabled(btn)) select(btn, false);
    }
    function onKeyDown(e) {
      var next = arrowNav(enabled(), e, list.getAttribute('aria-orientation') === 'vertical');
      if (next) { next.focus(); select(next, false); }
    }
    list.addEventListener('click', onClick);
    list.addEventListener('keydown', onKeyDown);

    return function () {
      tracker.destroy();
      list.removeEventListener('click', onClick);
      list.removeEventListener('keydown', onKeyDown);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
