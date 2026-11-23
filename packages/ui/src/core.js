/* Corn core: hooks, shared overlay/modal stacks, config + helpers (SSR-safe). */
(function (global) {
  'use strict';
  var Corn = (global.Corn = global.Corn || {});
  var hasDOM = typeof document !== 'undefined' && typeof window !== 'undefined';
  var doc = hasDOM ? document : null, hooks = [], booted = false, seq = 0, themeTimer = 0;
  var ov = [], md = [], ovDown = null, ovIn = null, watchingOv = false;
  var cfg = { locale: '', i18n: { copied: '已复制', copyFailed: '复制失败', toastTitle: '完成', toastClose: '关闭通知' } };
  Corn.version = '0.1.0'; Corn._overlays = ov; Corn._modals = md;

  Corn.config = function (opts) {
    if (opts && typeof opts === 'object') {
      if (typeof opts.locale === 'string') cfg.locale = opts.locale;
      if (opts.i18n && typeof opts.i18n === 'object') {
        Object.keys(opts.i18n).forEach(function (k) { if (typeof opts.i18n[k] === 'string') cfg.i18n[k] = opts.i18n[k]; });
      }
    }
    return { locale: cfg.locale || (doc && doc.documentElement && doc.documentElement.lang) || 'zh-CN', i18n: Object.assign({}, cfg.i18n) };
  };

  function attr(el, k) { return el.getAttribute(k); }
  function set(el, k, v) { if (v === null) el.removeAttribute(k); else el.setAttribute(k, v); }
  function on(el, ev, fn, cap) { el.addEventListener(ev, fn, cap); }
  function off(el, ev, fn, cap) { el.removeEventListener(ev, fn, cap); }
  function closest(e, sel) { return e.target && e.target.closest ? e.target.closest(sel) : null; }
  function durMs(el) {
    var raw = global.getComputedStyle(el).getPropertyValue('--corn-dur-slow').trim();
    var ms = parseFloat(raw) * (raw.slice(-2) === 'ms' ? 1 : 1000);
    return isNaN(ms) ? 550 : ms;
  }
  function eachNode(root, sel, fn) {
    if (!root) return;
    if (root.nodeType === 1 && root.matches && root.matches(sel)) fn(root);
    if (root.querySelectorAll) for (var found = root.querySelectorAll(sel), i = 0; i < found.length; i++) fn(found[i]);
  }
  function run(hook, root) {
    eachNode(root, hook.selector, function (el) {
      el.__corn = el.__corn || {};
      if (el.__corn[hook.name]) return;
      el.__corn[hook.name] = true;
      try { var td = hook.setup(el); if (typeof td === 'function') el.__corn[hook.name] = td; }
      catch (err) { console.error('[corn] ' + hook.name + ' init failed', el, err); }
    });
  }
  Corn.define = function (name, selector, setup) { var h = { name: name, selector: selector, setup: setup }; hooks.push(h); if (booted && hasDOM) run(h, doc); };
  Corn.init = function (root) { if (hasDOM) hooks.forEach(function (h) { run(h, root || doc); }); };
  Corn.destroy = function (root) {
    if (!hasDOM) return;
    hooks.forEach(function (h) {
      eachNode(root || doc, h.selector, function (el) {
        var td = el.__corn && el.__corn[h.name]; if (!td) return;
        delete el.__corn[h.name];
        if (typeof td === 'function') { try { td(); } catch (err) { console.error('[corn] ' + h.name + ' destroy failed', el, err); } }
      });
    });
  };
  Corn.reducedMotion = function () {
    if (!hasDOM) return false;
    var p = attr(doc.documentElement, 'data-corn-motion');
    return p === 'reduce' || p === 'full' ? p === 'reduce' : (global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)').matches : false);
  };
  Corn.afterAnimation = function (el, done) {
    if (!hasDOM || !el) return done();
    var name = global.getComputedStyle(el).animationName;
    if (Corn.reducedMotion() || !name || name === 'none') return done();
    var fin = false, timer = setTimeout(finish, 700);
    function onEnd(e) { if (e.target === el) finish(); }
    function finish() { if (fin) return; fin = true; clearTimeout(timer); off(el, 'animationend', onEnd); done(); }
    on(el, 'animationend', onEnd);
  };
  Corn.replay = function (el, cls) {
    if (!hasDOM || !el) return;
    var prev = el.style.animation;
    el.classList.remove(cls); el.style.animation = 'none'; void el.offsetWidth;
    el.style.animation = prev; el.classList.add(cls);
  };
  Corn.setTheme = function (theme) {
    if (!hasDOM) return;
    var r = doc.documentElement; clearTimeout(themeTimer);
    if (Corn.reducedMotion()) { set(r, 'data-corn-theming', null); set(r, 'data-corn-theme', theme); return; }
    set(r, 'data-corn-theming', ''); set(r, 'data-corn-theme', theme);
    themeTimer = setTimeout(function () { set(r, 'data-corn-theming', null); themeTimer = 0; }, durMs(r) + 120);
  };
  Corn.flip = function (box, mutate) {
    if (!hasDOM || Corn.reducedMotion()) { mutate(); return; }
    var els = box.children, i;
    for (i = 0; i < els.length; i++) els[i].__cornFlipFrom = els[i].getBoundingClientRect();
    mutate();
    var ms = durMs(box), ease = global.getComputedStyle(box).getPropertyValue('--corn-ease-out').trim() || 'ease-out';
    for (i = 0; i < els.length; i++) {
      var el = els[i], before = el.__cornFlipFrom; delete el.__cornFlipFrom;
      var now = el.getBoundingClientRect();
      if (!before) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: ease }); continue; }
      var dx = before.left - now.left, dy = before.top - now.top;
      if (dx || dy) el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(0,0)' }], { duration: ms, easing: ease });
    }
  };
  Corn.emit = function (el, name, detail) { if (hasDOM && el) el.dispatchEvent(new CustomEvent('corn:' + name, { bubbles: true, detail: detail })); };
  Corn.uid = function (prefix) { return (prefix || 'corn') + '-' + ++seq; };

  function isModal(d) { if (!d || !d.isConnected || !d.open) return false; try { return d.matches(':modal'); } catch (e) { return true; } }
  function popModal(d) { var i = md.indexOf(d); if (i >= 0) md.splice(i, 1); }
  function pushModal(d) { popModal(d); md.push(d); }
  md.top = function () {
    for (var i = md.length - 1; i >= 0; i--) if (!isModal(md[i])) md.splice(i, 1);
    if (md.length) return md[md.length - 1];
    if (!hasDOM) return null;
    for (var ds = doc.querySelectorAll('dialog[open]'), j = ds.length - 1; j >= 0; j--) if (isModal(ds[j])) return ds[j];
    return null;
  };

  function ovHas(o, n) { return o.el.contains(n) || o.trigger.contains(n); }
  function restorePortal(en) {
    var h = en._home; if (!h) return;
    en._home = null;
    if (en._mc && h.m) { off(h.m, 'close', en._mc); en._mc = null; }
    if (h.p && h.p.isConnected) h.n && h.n.parentNode === h.p ? h.p.insertBefore(en.el, h.n) : h.p.appendChild(en.el);
  }
  function onOvKey(e) {
    if (e.key !== 'Escape' || e.defaultPrevented || !ov.length) return;
    var top = ov[ov.length - 1];
    e.preventDefault(); e.stopPropagation();
    top.close(ovHas(top, doc.activeElement));
  }
  function onOvOut(e) {
    if (!ov.length || (e.type === 'focusin' && ovIn)) return;
    var list = [], i;
    for (i = ov.length - 1; i >= 0; i--) {
      if (ovHas(ov[i], e.target)) break;
      list.push(ov[i]);
    }
    if (e.type === 'pointerdown') {
      if (i >= 0) { ovIn = e; setTimeout(function () { if (ovIn === e) ovIn = null; }, 0); }
      if (list.length) { ovDown = e; setTimeout(function () { if (ovDown === e) ovDown = null; }, 0); }
    }
    for (i = 0; i < list.length; i++) list[i].close(false);
  }
  function onOvReflow(e) {
    var t = e && e.target && e.target.nodeType === 1 ? e.target : null, snap = ov.slice();
    for (var i = 0; i < snap.length; i++) {
      var o = snap[i], idx = ov.indexOf(o), inside = false;
      if (idx < 0) continue;
      if (t) for (var k = idx; k < ov.length; k++) if (ov[k].el.contains(t)) { inside = true; break; }
      if (inside) continue;
      if (!o.trigger.isConnected) { o.close(false); continue; }
      var r = o.trigger.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) o.close(false);
      else if (o.place) o.place();
    }
  }
  function watchOv(act) {
    if (watchingOv === act || !hasDOM) return;
    watchingOv = act;
    var bind = act ? on : off;
    bind(window, 'resize', onOvReflow); bind(doc, 'scroll', onOvReflow, true);
    bind(doc, 'keydown', onOvKey, true); bind(doc, 'pointerdown', onOvOut, true); bind(doc, 'focusin', onOvOut);
  }
  ov.open = function (en) {
    var list = [], cur = en.trigger, i;
    for (i = ov.length - 1; i >= 0; i--) {
      if (ov[i] === en) continue;
      if (ov[i].el.contains(cur)) cur = ov[i].trigger; else list.push(ov[i]);
    }
    for (i = 0; i < list.length; i++) list[i].close(false);
    if (ov.indexOf(en) < 0) ov.push(en);
    watchOv(true);
    var m = md.top();
    if (m && m.contains(en.trigger) && !m.contains(en.el) && en.el.parentNode) {
      en._home = { p: en.el.parentNode, n: en.el.nextSibling, m: m }; m.appendChild(en.el);
      en._mc = function () { en.close(false); }; on(m, 'close', en._mc, { once: true });
    }
  };
  ov.close = function (en) {
    var idx = ov.indexOf(en);
    if (idx >= 0) {
      var kids = ov.slice(idx + 1); ov.splice(idx, 1);
      for (var i = kids.length - 1; i >= 0; i--) kids[i].close(false);
    }
    restorePortal(en);
    if (!ov.length) watchOv(false);
  };

  function resetClose(el) { el._cornTok = (el._cornTok || 0) + 1; set(el, 'data-closing', null); return el._cornTok; }
  Corn._modal = function (openAttr, closeAttr) {
    function close(el, val) {
      if (!el || !el.open || el.hasAttribute('data-closing')) return;
      var tok = resetClose(el); set(el, 'data-closing', '');
      Corn.afterAnimation(el, function () { if (el._cornTok === tok) { set(el, 'data-closing', null); if (el.open) el.close(val); } });
    }
    return {
      close: close,
      opener: function (btn) {
        set(btn, 'aria-haspopup', 'dialog');
        function onClick() {
          var el = doc.getElementById(attr(btn, openAttr));
          if (!el || typeof el.showModal !== 'function') { console.warn('[corn] modal: target missing', btn); return; }
          if (!el.open) { el._cornOpener = btn; resetClose(el); el.showModal(); pushModal(el); }
        }
        on(btn, 'click', onClick); return function () { off(btn, 'click', onClick); };
      },
      panel: function (el) {
        var down = false, own = Object.prototype.hasOwnProperty.call(el, 'showModal'), prev = own ? el.showModal : null, nat = el.showModal;
        if (typeof nat === 'function') el.showModal = function () { resetClose(el); nat.apply(this, arguments); pushModal(el); };
        if (isModal(el)) pushModal(el);
        var evs = [
          ['cancel', function (e) { if (e.target === el) { e.preventDefault(); close(el, ''); } }],
          ['pointerdown', function (e) { down = e.target === el && !ov.length && ovDown !== e; }],
          ['click', function (e) {
            var c = closest(e, '[' + closeAttr + ']'), from = down; down = false;
            if (c && c.closest('dialog') === el) close(el, c.value || attr(c, closeAttr) || '');
            else if (from && e.target === el && el.hasAttribute('data-backdrop-close')) close(el, '');
          }],
          ['close', function (e) {
            if (e && e.target !== el) return;
            down = false; resetClose(el);
            if (!el.open) {
              popModal(el);
              for (var i = ov.length - 1; i >= 0; i--) if (el.contains(ov[i].trigger) || el.contains(ov[i].el)) ov[i].close(false);
              var op = el._cornOpener; el._cornOpener = null;
              if (op && op.isConnected && !op.disabled) op.focus();
            }
            Corn.emit(el, 'close', { value: el.returnValue });
          }]
        ];
        evs.forEach(function (p) { on(el, p[0], p[1]); });
        return function () {
          resetClose(el); popModal(el);
          if (typeof nat === 'function') { if (own) el.showModal = prev; else delete el.showModal; }
          evs.forEach(function (p) { off(el, p[0], p[1]); });
        };
      }
    };
  };

  function clamp(v, lo, hi) { return Math.min(Math.max(lo, v), Math.max(lo, hi)); }
  Corn._place = function (btn, pop, gap, edge) {
    var r = btn.getBoundingClientRect(), ih = window.innerHeight, iw = window.innerWidth; pop.style.maxHeight = '';
    var pw = pop.offsetWidth, ph = pop.offsetHeight, below = ih - r.bottom - gap - edge, above = r.top - gap - edge;
    var side = (attr(pop, 'data-placement') === 'top' ? ph <= above || above >= below : !(ph <= below || below >= above)) ? 'top' : 'bottom';
    var avail = side === 'bottom' ? below : above;
    pop.style.maxHeight = ph > avail ? Math.max(80, avail) + 'px' : '';
    pop.style.overflowY = 'auto'; pop.style.maxWidth = (iw - edge * 2) + 'px';
    pw = pop.offsetWidth; var h = pop.offsetHeight, align = attr(pop, 'data-align');
    pop.style.top = clamp(side === 'bottom' ? r.bottom + gap : r.top - gap - h, edge, ih - h - edge) + 'px';
    pop.style.left = clamp(align === 'end' ? r.right - pw : align === 'center' ? r.left + (r.width - pw) / 2 : r.left, edge, iw - pw - edge) + 'px';
    pop.style.setProperty('--corn-pop-origin', side === 'bottom' ? 'top' : 'bottom');
  };

  if (!hasDOM) return;
  var INERT = ':is(.corn-btn,.corn-btn-icon)[aria-busy="true"],:is(.corn-btn,.corn-btn-icon,.corn-page-btn)[aria-disabled="true"]';
  function blockInert(e) { if (closest(e, INERT)) { e.preventDefault(); e.stopImmediatePropagation(); } }
  on(doc, 'click', blockInert, true);
  on(doc, 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') blockInert(e); }, true);
  on(doc, 'click', function (e) {
    var btn = closest(e, '[data-corn-replay]'), th = closest(e, '[data-corn-set-theme]'), dis = closest(e, '[data-corn-dismiss]');
    if (btn) {
      var sel = attr(btn, 'data-corn-target'), els = [btn];
      if (sel) { try { els = doc.querySelectorAll(sel); } catch (err) { els = []; } }
      for (var i = 0; i < els.length; i++) Corn.replay(els[i], attr(btn, 'data-corn-replay'));
    }
    if (th) Corn.setTheme(attr(th, 'data-corn-set-theme'));
    if (dis) {
      var box = dis.closest('[data-corn-dismissible]');
      if (box && !box.hasAttribute('data-leaving')) { set(box, 'data-leaving', ''); Corn.afterAnimation(box, function () { recoverFocus(box); Corn.emit(box, 'dismiss'); box.remove(); }); }
    }
  });
  var revealIO = null;
  Corn.define('reveal', '[data-corn-reveal]', function (el) {
    if (!revealIO && 'IntersectionObserver' in global) {
      revealIO = new IntersectionObserver(function (entries) {
        var n = 0;
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.style.setProperty('--reveal-i', String(Math.min(n++, 4)));
          en.target.classList.add('is-in'); revealIO.unobserve(en.target);
        });
      }, { rootMargin: '0px 0px -40px 0px' });
    }
    if (!revealIO || Corn.reducedMotion()) return;
    el.classList.add('corn-reveal'); revealIO.observe(el);
    return function () { revealIO.unobserve(el); el.classList.remove('corn-reveal', 'is-in'); el.style.removeProperty('--reveal-i'); };
  });
  var FOCUSABLE = 'a[href],:is(button,input,select,textarea):not([disabled]),[tabindex]:not([tabindex="-1"])';
  function findFocusable(el) { return !el || el.hidden || el.hasAttribute('hidden') ? null : el.matches && el.matches(FOCUSABLE) ? el : (el.querySelector ? el.querySelector(FOCUSABLE) : null); }
  function recoverFocus(box) {
    if (!box.contains(doc.activeElement)) return;
    var t = null, n, p;
    for (n = box.nextElementSibling; n && !t; n = n.nextElementSibling) t = findFocusable(n);
    for (p = box.previousElementSibling; p && !t; p = p.previousElementSibling) t = findFocusable(p);
    if (t) { t.focus(); return; }
    var par = box.parentElement;
    if (!par || par === doc.body || par === doc.documentElement) return;
    if (!par.hasAttribute('tabindex')) { set(par, 'tabindex', '-1'); on(par, 'blur', function () { set(par, 'tabindex', null); }, { once: true }); }
    par.focus({ preventScroll: true });
  }
  function boot() { booted = true; Corn.init(doc); }
  if (doc.readyState === 'loading') on(doc, 'DOMContentLoaded', boot); else boot();
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
