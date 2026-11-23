/* Demo site: theme / motion toggles (MutationObserver synced), scroll reveal,
   direct copy ([data-copy] & [data-copy-target]), mobile docs directory. */
(function () {
  'use strict';
  var root = document.documentElement;
  var PREFS = {
    theme: { attr: 'data-corn-theme', on: 'dark', off: 'light', key: 'corn-theme' },
    motion: { attr: 'data-corn-motion', on: 'reduce', off: 'full', key: 'corn-motion' }
  };
  var ATTR_TO_NAME = {
    'data-corn-theme': 'theme',
    'data-corn-motion': 'motion'
  };

  function isOn(p) {
    var v = root.getAttribute(p.attr);
    if (v) return v === p.on;
    if (p.key === 'corn-motion') return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return false;
  }

  function syncToggle(name) {
    var p = PREFS[name];
    if (!p) return;
    var pressed = String(isOn(p));
    document.querySelectorAll('[data-site-toggle="' + name + '"]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', pressed);
    });
  }

  function persistAttr(name) {
    var p = PREFS[name];
    if (!p) return;
    var val = root.getAttribute(p.attr);
    try {
      if (val) localStorage.setItem(p.key, val);
      else localStorage.removeItem(p.key);
    } catch (e) { /* storage blocked */ }
  }

  document.querySelectorAll('[data-site-toggle]').forEach(function (btn) {
    var name = btn.getAttribute('data-site-toggle');
    var p = PREFS[name];
    if (!p) return;
    btn.setAttribute('aria-pressed', String(isOn(p)));
    btn.addEventListener('click', function () {
      var value = isOn(p) ? p.off : p.on;
      if (p.key === 'corn-theme' && window.Corn && window.Corn.setTheme) window.Corn.setTheme(value);
      else root.setAttribute(p.attr, value);
      syncToggle(name);
      persistAttr(name);
    });
  });

  /* Keep nav toggles and localStorage in sync whenever Corn.setTheme() or
     other page controls mutate data-corn-theme / data-corn-motion directly. */
  if ('MutationObserver' in window) {
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        var name = ATTR_TO_NAME[m.attributeName];
        if (!name) return;
        syncToggle(name);
        persistAttr(name);
      });
    }).observe(root, { attributes: true, attributeFilter: ['data-corn-theme', 'data-corn-motion'] });
  }

  /* reveal on scroll; everything already on screen appears in staggered order */
  var items = document.querySelectorAll('[data-reveal]');
  function showAll() { items.forEach(function (el) { el.classList.add('is-in'); }); }
  if (!('IntersectionObserver' in window) || (window.Corn && window.Corn.reducedMotion())) {
    showAll();
  } else {
    var MAX_STEP = 4;
    var io = new IntersectionObserver(function (entries) {
      entries.filter(function (en) { return en.isIntersecting; }).forEach(function (en, n) {
        en.target.style.setProperty('--reveal-i', String(Math.min(n, MAX_STEP)));
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -40px 0px' });
    items.forEach(function (el) { io.observe(el); });
  }

  /* direct copy: swatches, semantic table tokens, home quickstart cards */
  function readCopyText(btn) {
    var tid = btn.getAttribute('data-copy-target');
    if (tid) {
      var target = document.getElementById(tid);
      if (!target) return '';
      return target.content ? target.content.textContent : target.textContent;
    }
    return btn.getAttribute('data-copy') || '';
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy], [data-copy-target]');
    if (!btn || !window.CornDemo) return;
    if (!btn.dataset.copyLabel) btn.dataset.copyLabel = btn.textContent;
    var label = btn.dataset.copyLabel;
    window.CornDemo.copy(readCopyText(btn)).then(function (ok) {
      clearTimeout(btn._copyT);
      btn.setAttribute('data-state', ok ? 'ok' : 'error');
      btn.textContent = ok ? '已复制 ✓' : '复制失败';
      btn._copyT = setTimeout(function () {
        btn.removeAttribute('data-state');
        btn.textContent = label;
      }, 1600);
    });
  });

  // Narrow screens scroll the nav links: keep the current page's link in view.
  var current = document.querySelector('.site-links [aria-current="page"]');
  if (current) {
    var bar = current.parentNode;
    var a = current.getBoundingClientRect(), b = bar.getBoundingClientRect();
    bar.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  }

  /* docs directory <details>: open on desktop, collapsed on mobile.
     Synced to the media query only — manual toggles survive resizes. */
  var dir = document.querySelector('.docs-directory');
  if (dir) {
    var mq = window.matchMedia('(max-width: 900px)');
    var revealActive = function () {
      if (!dir.open) return;
      var cur = dir.querySelector('.docs-side [aria-current="page"]');
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    };
    var syncDir = function () {
      dir.open = !mq.matches;
      revealActive();
    };
    dir.classList.add('is-enhanced');
    syncDir();
    dir.addEventListener('toggle', revealActive);
    if (mq.addEventListener) mq.addEventListener('change', syncDir);
  }
})();
