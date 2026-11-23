/* Corn core: hook registry + shared helpers (SSR-safe). */
(function (global) {
  'use strict';
  var Corn = (global.Corn = global.Corn || {});
  var hasDOM = typeof document !== 'undefined' && typeof window !== 'undefined';
  var hooks = [], booted = false, seq = 0, themeTimer = 0;

  Corn.version = '0.1.0';

  function matchNodes(root, selector) {
    var list = [];
    if (!root) return list;
    if (root.nodeType === 1 && root.matches && root.matches(selector)) list.push(root);
    if (root.querySelectorAll) {
      var found = root.querySelectorAll(selector);
      for (var i = 0; i < found.length; i++) list.push(found[i]);
    }
    return list;
  }

  function run(hook, root) {
    var nodes = matchNodes(root, hook.selector);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      el.__corn = el.__corn || {};
      if (el.__corn[hook.name]) continue;
      el.__corn[hook.name] = true;
      try {
        var td = hook.setup(el);
        if (typeof td === 'function') el.__corn[hook.name] = td;
      } catch (err) { console.error('[corn] ' + hook.name + ' failed to initialise', el, err); }
    }
  }

  Corn.define = function (name, selector, setup) {
    var hook = { name: name, selector: selector, setup: setup };
    hooks.push(hook);
    if (booted && hasDOM) run(hook, document);
  };

  Corn.init = function (root) {
    if (!hasDOM) return;
    var target = root || document;
    hooks.forEach(function (hook) { run(hook, target); });
  };

  Corn.destroy = function (root) {
    if (!hasDOM) return;
    var target = root || document;
    hooks.forEach(function (hook) {
      var nodes = matchNodes(target, hook.selector);
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el.__corn || !el.__corn[hook.name]) continue;
        var td = el.__corn[hook.name];
        delete el.__corn[hook.name];
        if (typeof td === 'function') {
          try { td(); } catch (err) { console.error('[corn] ' + hook.name + ' failed to destroy', el, err); }
        }
      }
    });
  };

  Corn.reducedMotion = function () {
    if (!hasDOM) return false;
    var pref = document.documentElement.getAttribute('data-corn-motion');
    if (pref === 'reduce') return true;
    if (pref === 'full') return false;
    return global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  };

  Corn.afterAnimation = function (el, done) {
    if (!hasDOM || !el) return done();
    var name = global.getComputedStyle(el).animationName;
    if (Corn.reducedMotion() || !name || name === 'none') return done();
    var finished = false, timer = setTimeout(finish, 700);
    function onEnd(e) { if (e.target === el) finish(); }
    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      el.removeEventListener('animationend', onEnd);
      done();
    }
    el.addEventListener('animationend', onEnd);
  };

  Corn.replay = function (el, cls) {
    if (!hasDOM || !el) return;
    var prev = el.style.animation;
    el.classList.remove(cls);
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = prev;
    el.classList.add(cls);
  };

  Corn.setTheme = function (theme) {
    if (!hasDOM) return;
    var root = document.documentElement;
    clearTimeout(themeTimer);
    if (Corn.reducedMotion()) {
      root.removeAttribute('data-corn-theming');
      root.setAttribute('data-corn-theme', theme);
      return;
    }
    var raw = global.getComputedStyle(root).getPropertyValue('--corn-dur-slow').trim();
    var ms = parseFloat(raw) * (raw.slice(-2) === 'ms' ? 1 : 1000);
    root.setAttribute('data-corn-theming', '');
    root.setAttribute('data-corn-theme', theme);
    themeTimer = setTimeout(function () { root.removeAttribute('data-corn-theming'); themeTimer = 0; }, (isNaN(ms) ? 550 : ms) + 120);
  };

  Corn.flip = function (container, mutate) {
    if (!hasDOM || Corn.reducedMotion()) { mutate(); return; }
    var els = container.children, i;
    for (i = 0; i < els.length; i++) els[i].__cornFlipFrom = els[i].getBoundingClientRect();
    mutate();
    var cs = global.getComputedStyle(container);
    var raw = cs.getPropertyValue('--corn-dur-slow').trim();
    var ms = parseFloat(raw) * (raw.slice(-2) === 'ms' ? 1 : 1000);
    if (isNaN(ms)) ms = 550;
    var ease = cs.getPropertyValue('--corn-ease-out').trim() || 'ease-out';
    for (i = 0; i < els.length; i++) {
      var el = els[i], before = el.__cornFlipFrom;
      delete el.__cornFlipFrom;
      var now = el.getBoundingClientRect();
      if (!before) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: ease }); continue; }
      var dx = before.left - now.left, dy = before.top - now.top;
      if (dx || dy) el.animate([{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'translate(0, 0)' }], { duration: ms, easing: ease });
    }
  };

  Corn.emit = function (el, name, detail) {
    if (!hasDOM || !el) return;
    el.dispatchEvent(new CustomEvent('corn:' + name, { bubbles: true, detail: detail }));
  };

  Corn.uid = function (prefix) { return (prefix || 'corn') + '-' + ++seq; };

  /** Shared modal <dialog> helper used by dialog and drawer. */
  Corn._modal = function (openAttr, closeAttr) {
    function close(el, value) {
      if (!el || !el.open || el.hasAttribute('data-closing')) return;
      el.setAttribute('data-closing', '');
      Corn.afterAnimation(el, function () { el.removeAttribute('data-closing'); el.close(value); });
    }
    return {
      close: close,
      opener: function (btn) {
        btn.setAttribute('aria-haspopup', 'dialog');
        function onClick() {
          var el = document.getElementById(btn.getAttribute(openAttr));
          if (!el || typeof el.showModal !== 'function') {
            console.warn('[corn] modal: target missing or <dialog> unsupported', btn);
            return;
          }
          if (!el.open) { el._cornOpener = btn; el.showModal(); }
        }
        btn.addEventListener('click', onClick);
        return function () { btn.removeEventListener('click', onClick); };
      },
      panel: function (el) {
        var down = false;
        function onCancel(e) { e.preventDefault(); close(el, ''); }
        function onDown(e) { down = e.target === el; }
        function onClick(e) {
          var c = e.target.closest('[' + closeAttr + ']'), from = down;
          down = false;
          if (c) close(el, c.value || c.getAttribute(closeAttr) || '');
          else if (from && e.target === el && el.hasAttribute('data-backdrop-close')) close(el, '');
        }
        function onClose() {
          down = false;
          var op = el._cornOpener; el._cornOpener = null;
          if (op && op.isConnected && !op.disabled) op.focus();
          Corn.emit(el, 'close', { value: el.returnValue });
        }
        el.addEventListener('cancel', onCancel);
        el.addEventListener('pointerdown', onDown);
        el.addEventListener('click', onClick);
        el.addEventListener('close', onClose);
        return function () {
          el.removeEventListener('cancel', onCancel);
          el.removeEventListener('pointerdown', onDown);
          el.removeEventListener('click', onClick);
          el.removeEventListener('close', onClose);
        };
      }
    };
  };

  /** Viewport-edge-safe placement for fixed popovers (menu / popover). */
  Corn._place = function (btn, pop, gap, edge) {
    var r = btn.getBoundingClientRect();
    pop.style.maxHeight = '';
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    var below = window.innerHeight - r.bottom - gap - edge, above = r.top - gap - edge;
    var wantTop = pop.getAttribute('data-placement') === 'top';
    var side = wantTop ? (ph <= above || above >= below ? 'top' : 'bottom') : (ph <= below || below >= above ? 'bottom' : 'top');
    var avail = side === 'bottom' ? below : above;
    pop.style.maxHeight = ph > avail ? Math.max(80, avail) + 'px' : '';
    pop.style.overflowY = 'auto';
    pop.style.maxWidth = (window.innerWidth - edge * 2) + 'px';
    pw = pop.offsetWidth;
    var h = pop.offsetHeight;
    var top = side === 'bottom' ? r.bottom + gap : r.top - gap - h;
    top = Math.min(Math.max(edge, top), Math.max(edge, window.innerHeight - h - edge));
    var align = pop.getAttribute('data-align');
    var left = align === 'end' ? r.right - pw : align === 'center' ? r.left + (r.width - pw) / 2 : r.left;
    left = Math.min(Math.max(edge, left), Math.max(edge, window.innerWidth - pw - edge));
    pop.style.top = top + 'px';
    pop.style.left = left + 'px';
    pop.style.setProperty('--corn-pop-origin', side === 'bottom' ? 'top' : 'bottom');
  };

  if (!hasDOM) return;

  var INERT = '.corn-btn[aria-disabled="true"], .corn-btn[aria-busy="true"], ' +
    '.corn-btn-icon[aria-disabled="true"], .corn-btn-icon[aria-busy="true"], ' +
    '.corn-page-btn[aria-disabled="true"]';
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest(INERT);
    if (el) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    var el = e.target && e.target.closest && e.target.closest(INERT);
    if (el) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-corn-replay]');
    if (btn) {
      var sel = btn.getAttribute('data-corn-target'), els = sel ? document.querySelectorAll(sel) : [btn];
      for (var i = 0; i < els.length; i++) Corn.replay(els[i], btn.getAttribute('data-corn-replay'));
    }
    var th = e.target && e.target.closest && e.target.closest('[data-corn-set-theme]');
    if (th) Corn.setTheme(th.getAttribute('data-corn-set-theme'));
    var dis = e.target && e.target.closest && e.target.closest('[data-corn-dismiss]');
    if (dis) {
      var box = dis.closest('[data-corn-dismissible]');
      if (!box || box.hasAttribute('data-leaving')) return;
      box.setAttribute('data-leaving', '');
      Corn.afterAnimation(box, function () { recoverFocus(box); Corn.emit(box, 'dismiss'); box.remove(); });
    }
  });

  var revealIO = null;
  function revealObserver() {
    if (revealIO || !('IntersectionObserver' in global)) return revealIO;
    revealIO = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.style.setProperty('--reveal-i', String(Math.min(n++, 4)));
        en.target.classList.add('is-in');
        revealIO.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -40px 0px' });
    return revealIO;
  }
  Corn.define('reveal', '[data-corn-reveal]', function (el) {
    var ob = revealObserver();
    if (!ob || Corn.reducedMotion()) return;
    el.classList.add('corn-reveal');
    ob.observe(el);
    return function () { ob.unobserve(el); };
  });

  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),' +
    'textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function findFocusable(el) {
    if (!el || el.hidden || el.hasAttribute('hidden')) return null;
    return el.matches && el.matches(FOCUSABLE) ? el : (el.querySelector ? el.querySelector(FOCUSABLE) : null);
  }
  function recoverFocus(box) {
    if (!box.contains(document.activeElement)) return;
    var target = null, n, p;
    for (n = box.nextElementSibling; n && !target; n = n.nextElementSibling) target = findFocusable(n);
    for (p = box.previousElementSibling; p && !target; p = p.previousElementSibling) target = findFocusable(p);
    if (target) { target.focus(); return; }
    var parent = box.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement) return;
    if (!parent.hasAttribute('tabindex')) {
      parent.setAttribute('tabindex', '-1');
      parent.addEventListener('blur', function () { parent.removeAttribute('tabindex'); }, { once: true });
    }
    parent.focus({ preventScroll: true });
  }

  function boot() { booted = true; Corn.init(document); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
