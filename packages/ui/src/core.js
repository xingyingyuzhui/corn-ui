/* Corn core: a tiny hook registry plus helpers shared by component scripts.
   Components call Corn.define(name, selector, setup); setup runs once per
   matching element now and on every later Corn.init(root), and may return a
   teardown function invoked by Corn.destroy(root). Safe to import in SSR. */
(function (global) {
  'use strict';
  var Corn = (global.Corn = global.Corn || {});
  var hasDOM = typeof document !== 'undefined' && typeof window !== 'undefined';
  var hooks = [];
  var booted = false;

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
      } catch (err) {
        console.error('[corn] ' + hook.name + ' failed to initialise', el, err);
      }
    }
  }

  Corn.define = function (name, selector, setup) {
    var hook = { name: name, selector: selector, setup: setup };
    hooks.push(hook);
    if (booted && hasDOM) run(hook, document);
  };

  /** Initialise hooks inside `root` (call after inserting HTML dynamically). */
  Corn.init = function (root) {
    if (!hasDOM) return;
    var target = root || document;
    hooks.forEach(function (hook) { run(hook, target); });
  };

  /** Run teardown callbacks and clear hook markers inside `root` (SPA unmount). */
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
          try { td(); } catch (err) {
            console.error('[corn] ' + hook.name + ' failed to destroy', el, err);
          }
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

  /** Call `done` once el's CSS animation ends (or right away if none/reduced). */
  Corn.afterAnimation = function (el, done) {
    if (!hasDOM || !el) return done();
    var name = global.getComputedStyle(el).animationName;
    if (Corn.reducedMotion() || !name || name === 'none') return done();
    var finished = false;
    var timer = setTimeout(finish, 700);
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

  /** Replay a one-shot animation class (.corn-shake / .corn-flash / .corn-repop,
      .corn-enter): remove → reflow → re-add, so the CSS animation restarts. */
  Corn.replay = function (el, cls) {
    if (!hasDOM || !el) return;
    var prev = el.style.animation;
    el.classList.remove(cls);
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = prev;
    el.classList.add(cls);
  };

  var themeTimer = 0;
  /** Swap <html data-corn-theme> behind a uniform colour crossfade: the
      data-corn-theming flag (see motion.css) stays up until the fade finishes.
      Reduced motion: plain attribute swap, no flag. */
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
    themeTimer = setTimeout(function () {
      root.removeAttribute('data-corn-theming');
      themeTimer = 0;
    }, (isNaN(ms) ? 550 : ms) + 120);
  };

  /** Corn.flip(container, mutate): layout transition — snapshot positions,
      run the DOM change, then slide each surviving child from its old spot. */
  Corn.flip = function (container, mutate) {
    if (!hasDOM || Corn.reducedMotion()) { mutate(); return; }
    var els = container.children;
    for (var i = 0; i < els.length; i++) {
      els[i].__cornFlipFrom = els[i].getBoundingClientRect();
    }
    mutate();
    var cs = global.getComputedStyle(container);
    var raw = cs.getPropertyValue('--corn-dur-slow').trim();
    var ms = parseFloat(raw) * (raw.slice(-2) === 'ms' ? 1 : 1000);
    if (isNaN(ms)) ms = 550;
    var ease = cs.getPropertyValue('--corn-ease-out').trim() || 'ease-out';
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var before = el.__cornFlipFrom;
      delete el.__cornFlipFrom;
      var now = el.getBoundingClientRect();
      if (!before) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: ease });
        continue;
      }
      var dx = before.left - now.left, dy = before.top - now.top;
      if (!dx && !dy) continue;
      el.animate(
        [{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'translate(0, 0)' }],
        { duration: ms, easing: ease }
      );
    }
  };

  Corn.emit = function (el, name, detail) {
    if (!hasDOM || !el) return;
    el.dispatchEvent(new CustomEvent('corn:' + name, { bubbles: true, detail: detail }));
  };

  var seq = 0;
  Corn.uid = function (prefix) { return (prefix || 'corn') + '-' + ++seq; };

  if (!hasDOM) return;

  var INERT = '.corn-btn[aria-disabled="true"], .corn-btn[aria-busy="true"], ' +
    '.corn-btn-icon[aria-disabled="true"], .corn-btn-icon[aria-busy="true"]';
  /** Block clicks & Enter/Space activation on aria-disabled / aria-busy controls. */
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest(INERT);
    if (!el) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    var el = e.target && e.target.closest && e.target.closest(INERT);
    if (!el) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  /** Generic replay: <button data-corn-replay="corn-flash" data-corn-target="#row">. */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-corn-replay]');
    if (!btn) return;
    var sel = btn.getAttribute('data-corn-target');
    var els = sel ? document.querySelectorAll(sel) : [btn];
    for (var i = 0; i < els.length; i++) Corn.replay(els[i], btn.getAttribute('data-corn-replay'));
  });

  /** <button data-corn-set-theme="dark"> swaps the page theme with the crossfade. */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-corn-set-theme]');
    if (btn) Corn.setTheme(btn.getAttribute('data-corn-set-theme'));
  });

  /** Scroll-in entrances: [data-corn-reveal] hides via .corn-reveal (added by
      the hook, so no-JS pages stay visible), then .is-in lands when it enters view. */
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
    if (el.matches && el.matches(FOCUSABLE)) return el;
    return el.querySelector ? el.querySelector(FOCUSABLE) : null;
  }
  function recoverFocus(box) {
    if (!box.contains(document.activeElement)) return;
    var target = null;
    for (var n = box.nextElementSibling; n && !target; n = n.nextElementSibling) target = findFocusable(n);
    for (var p = box.previousElementSibling; p && !target; p = p.previousElementSibling) target = findFocusable(p);
    if (target) { target.focus(); return; }
    var parent = box.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement) return;
    if (!parent.hasAttribute('tabindex')) {
      parent.setAttribute('tabindex', '-1');
      parent.addEventListener('blur', function () { parent.removeAttribute('tabindex'); }, { once: true });
    }
    parent.focus({ preventScroll: true });
  }

  /** Generic dismiss: <button data-corn-dismiss> removes its closest [data-corn-dismissible]
      and hands focus to a neighbouring control (or parent) before detaching. */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-corn-dismiss]');
    if (!btn) return;
    var box = btn.closest('[data-corn-dismissible]');
    if (!box || box.hasAttribute('data-leaving')) return;
    box.setAttribute('data-leaving', '');
    Corn.afterAnimation(box, function () {
      recoverFocus(box);
      Corn.emit(box, 'dismiss');
      box.remove();
    });
  });

  function boot() {
    booted = true;
    Corn.init(document);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
