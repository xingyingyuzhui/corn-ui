/* Toast: Corn.toast(options) + declarative [data-corn-toast] triggers.
   A JS monotonic clock owns expiry in every motion mode — hover/focus pauses
   it, and the timer bar re-syncs whenever global motion preference changes. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var MAX = 3, SVG = 'http://www.w3.org/2000/svg', TONE = /^[a-z0-9-]+$/;
  var region = null, live = [];

  function el(tag, cls, text, ns) {
    var node = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  function svgEl(tag, attrs) {
    var node = el(tag, '', '', SVG);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }
  function closeIcon() {
    var svg = svgEl('svg', { width: '12', height: '12', viewBox: '0 0 12 12', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('path', { d: 'M2.5 2.5l7 7m0-7-7 7', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round' }));
    return svg;
  }

  function getRegion() {
    if (region && region.isConnected) return region;
    region = el('div', 'corn-toast-region');
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    if (typeof region.showPopover === 'function') {
      region.setAttribute('popover', 'manual');
      region.setAttribute('data-popover', '');
    }
    document.body.appendChild(region);
    return region;
  }

  function promoteRegion(list) {
    var modal = Corn._modals && Corn._modals.top ? Corn._modals.top() : null;
    var host = modal || document.body, moved = false;
    var prev = list.contains(document.activeElement) ? document.activeElement : null;
    if (host && list.parentNode !== host) {
      host.appendChild(list); moved = true;
      if (modal && !modal.__cornToastClose) {
        modal.__cornToastClose = true;
        modal.addEventListener('close', function () {
          modal.__cornToastClose = false;
          if (region && region.parentNode === modal && document.body) promoteRegion(region);
        }, { once: true });
      }
    }
    if (typeof list.showPopover === 'function') {
      var open = list.matches(':popover-open');
      var hasPeer = !!document.querySelector('dialog[open], [popover]:popover-open:not(.corn-toast-region)');
      if (moved || !open || hasPeer) {
        try { if (open) list.hidePopover(); list.showPopover(); } catch (err) { /* ignore */ }
      }
    }
    if (prev && prev.isConnected) prev.focus({ preventScroll: true });
  }

  Corn.toast = function (opts) {
    opts = opts || {};
    var i18n = Corn.config ? Corn.config().i18n : {};
    var list = getRegion();
    var tone = typeof opts.tone === 'string' && TONE.test(opts.tone) ? opts.tone : '';
    var toast = el('div', 'corn-toast' + (tone ? ' corn-toast-' + tone : ''));
    if (tone === 'danger') { toast.setAttribute('role', 'alert'); toast.setAttribute('aria-live', 'assertive'); }
    var sticky = opts.duration === 0 || opts.duration === '0';
    var life = sticky ? 0 : Math.max(1500, Number(opts.duration) || 4000);
    if (!sticky) toast.style.setProperty('--_life', life + 'ms');
    toast.appendChild(el('p', 'corn-toast-title', opts.title || i18n.toastTitle || '完成'));
    var close = el('button', 'corn-toast-close');
    close.type = 'button';
    close.setAttribute('aria-label', i18n.toastClose || '关闭通知');
    close.appendChild(closeIcon());
    toast.appendChild(close);
    if (opts.message) toast.appendChild(el('p', 'corn-toast-body', opts.message));

    var gone = false, clockId = 0, left = life, since = 0, reduced = Corn.reducedMotion();
    var timer = null, prefObs = null, mq = null;
    function end(now) {
      if (gone) return;
      gone = true;
      if (clockId) { clearTimeout(clockId); clockId = 0; }
      if (prefObs) { prefObs.disconnect(); prefObs = null; }
      if (mq && mq.removeEventListener) mq.removeEventListener('change', onPref);
      mq = null;
      var idx = live.indexOf(kill);
      if (idx >= 0) live.splice(idx, 1);
      if (now) { toast.remove(); return; }
      toast.setAttribute('data-leaving', '');
      Corn.afterAnimation(toast, function () { toast.remove(); });
    }
    function dismiss() { end(false); }
    function kill() { end(true); }
    live.push(kill);
    var api = { close: dismiss, element: toast };

    if (opts.action && opts.action.label) {
      var act = el('button', 'corn-toast-action', opts.action.label);
      act.type = 'button';
      act.addEventListener('click', function () {
        if (!(typeof opts.action.onClick === 'function' && opts.action.onClick(api) === false)) dismiss();
      });
      toast.appendChild(act);
    }

    function remaining() { return Math.max(0, left - (clockId ? performance.now() - since : 0)); }
    function run() { left = remaining(); since = performance.now(); clockId = setTimeout(dismiss, left); }
    function hold() { if (!clockId) return; var rem = remaining(); clearTimeout(clockId); clockId = 0; left = rem; }
    function resume() { if (!clockId && !gone && !toast.matches(':hover, :focus-within')) run(); }
    function syncBar() {
      if (!timer) return;
      var rem = remaining();
      toast.style.setProperty('--_remaining', Math.max(0, rem / life));
      toast.style.setProperty('--_left', rem + 'ms');
      timer.style.animation = 'none'; void timer.offsetWidth; timer.style.animation = '';
    }
    function onPref() { var now = Corn.reducedMotion(); if (now !== reduced) { reduced = now; syncBar(); } }

    close.addEventListener('click', dismiss);
    if (!sticky) {
      timer = el('span', 'corn-toast-timer');
      toast.appendChild(timer);
      if (typeof MutationObserver !== 'undefined') {
        prefObs = new MutationObserver(onPref);
        prefObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-corn-motion'] });
      }
      mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      if (mq && mq.addEventListener) mq.addEventListener('change', onPref);
      toast.addEventListener('mouseenter', hold); toast.addEventListener('focusin', hold);
      toast.addEventListener('mouseleave', resume);
      toast.addEventListener('focusout', function () { setTimeout(resume, 0); });
    }

    list.appendChild(toast);
    promoteRegion(list);
    var items = [].slice.call(list.querySelectorAll('.corn-toast:not([data-leaving])'));
    if (items.length > MAX) {
      var victim = items.find(function (n) { return n !== toast && !n.matches(':hover, :focus-within'); }) || items[0];
      victim.querySelector('.corn-toast-close').click();
    }
    if (!sticky) { syncBar(); if (!toast.matches(':hover, :focus-within')) run(); }
    return api;
  };

  Corn.define('toast-region', 'body', function () {
    promoteRegion(getRegion());
    return function () {
      while (live.length) live.pop()();
      if (region) {
        try { if (typeof region.hidePopover === 'function' && region.matches(':popover-open')) region.hidePopover(); } catch (e) { /* ignore */ }
        region.remove(); region = null;
      }
    };
  });

  Corn.define('toast-trigger', '[data-corn-toast]', function (btn) {
    function onClick() {
      Corn.toast({
        title: btn.getAttribute('data-toast-title'), message: btn.getAttribute('data-toast-message'),
        tone: btn.getAttribute('data-toast-tone'), duration: btn.getAttribute('data-toast-duration')
      });
    }
    btn.addEventListener('click', onClick);
    return function () { btn.removeEventListener('click', onClick); };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
