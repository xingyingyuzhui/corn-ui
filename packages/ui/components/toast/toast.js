/* Toast: Corn.toast(options) + declarative [data-corn-toast] triggers.
   A JS monotonic clock owns expiry in every motion mode — hover/focus pauses
   it, and the timer bar is a pure visual that is re-synced (never restarted)
   whenever the global motion preference changes. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var MAX = 3;
  var region = null;

  function topModal() {
    var dialogs = document.querySelectorAll('dialog[open]');
    for (var i = dialogs.length - 1; i >= 0; i--) {
      try { if (dialogs[i].matches(':modal')) return dialogs[i]; } catch (e) { /* ignore */ }
    }
    return null;
  }

  function getRegion() {
    if (region && region.isConnected) return region;
    region = document.createElement('div');
    region.className = 'corn-toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    if (typeof region.showPopover === 'function') {
      region.setAttribute('popover', 'manual');
      region.setAttribute('data-popover', '');
    }
    document.body.appendChild(region);
    return region;
  }

  /** Keep the manual popover region inside any active modal <dialog> (so it
      stays non-inert and clickable) and promoted to the top of the Top Layer
      without stealing focus. */
  function promoteRegion(list) {
    var modal = topModal();
    var host = modal || document.body;
    var moved = false;
    var prev = list.contains(document.activeElement) ? document.activeElement : null;
    if (host && list.parentNode !== host) {
      host.appendChild(list);
      moved = true;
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
        try {
          if (open) list.hidePopover();
          list.showPopover();
        } catch (err) { /* ignore detached or unsupported states */ }
      }
    }
    if (prev && prev.isConnected) prev.focus({ preventScroll: true });
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  Corn.toast = function (opts) {
    opts = opts || {};
    var list = getRegion();
    var toast = el('div', 'corn-toast' + (opts.tone ? ' corn-toast-' + opts.tone : ''));
    if (opts.tone === 'danger') {
      toast.setAttribute('role', 'alert');
      toast.setAttribute('aria-live', 'assertive');
    }
    var sticky = opts.duration === 0 || opts.duration === '0';
    var life = sticky ? 0 : Math.max(1500, Number(opts.duration) || 4000);
    if (!sticky) toast.style.setProperty('--_life', life + 'ms');
    toast.appendChild(el('p', 'corn-toast-title', opts.title || '完成'));
    var close = el('button', 'corn-toast-close');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭通知');
    close.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7m0-7-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    toast.appendChild(close);
    if (opts.message) toast.appendChild(el('p', 'corn-toast-body', opts.message));

    var gone = false;
    var clockId = 0, left = life, since = 0;
    var reduced = Corn.reducedMotion();
    var timer = null, prefObs = null, mq = null;

    function dismiss() {
      if (gone) return;
      gone = true;
      if (clockId) { clearTimeout(clockId); clockId = 0; }
      if (prefObs) prefObs.disconnect();
      if (mq && mq.removeEventListener) mq.removeEventListener('change', onPref);
      toast.setAttribute('data-leaving', '');
      Corn.afterAnimation(toast, function () { toast.remove(); });
    }
    var api = { close: dismiss, element: toast };

    if (opts.action && opts.action.label) {
      var act = el('button', 'corn-toast-action', opts.action.label);
      act.type = 'button';
      act.addEventListener('click', function () {
        var keep = typeof opts.action.onClick === 'function' && opts.action.onClick(api) === false;
        if (!keep) dismiss();
      });
      toast.appendChild(act);
    }

    function remaining() {
      return Math.max(0, left - (clockId ? performance.now() - since : 0));
    }
    function run() {
      left = remaining();
      since = performance.now();
      clockId = setTimeout(dismiss, left);
    }
    function hold() {
      if (!clockId) return;
      var rem = remaining();
      clearTimeout(clockId);
      clockId = 0;
      left = rem;
    }
    function resume() {
      if (clockId || gone || toast.matches(':hover, :focus-within')) return;
      run();
    }
    function syncBar() {
      if (!timer) return;
      var rem = remaining(), frac = Math.max(0, rem / life);
      toast.style.setProperty('--_remaining', frac);
      toast.style.setProperty('--_left', rem + 'ms');
      timer.style.animation = 'none';
      void timer.offsetWidth;
      timer.style.animation = '';
    }
    function onPref() {
      var now = Corn.reducedMotion();
      if (now === reduced) return;
      reduced = now;
      syncBar();
    }

    close.addEventListener('click', dismiss);
    if (!sticky) {
      timer = el('span', 'corn-toast-timer');
      toast.appendChild(timer);
      prefObs = new MutationObserver(onPref);
      prefObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-corn-motion'] });
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq.addEventListener) mq.addEventListener('change', onPref);
      toast.addEventListener('mouseenter', hold);
      toast.addEventListener('focusin', hold);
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
    if (!sticky) {
      syncBar();
      if (!toast.matches(':hover, :focus-within')) run();
    }
    return api;
  };

  // Create the live region up front so screen readers register it before the first toast.
  Corn.define('toast-region', 'body', function () { promoteRegion(getRegion()); });

  Corn.define('toast-trigger', '[data-corn-toast]', function (btn) {
    function onClick() {
      Corn.toast({
        title: btn.getAttribute('data-toast-title'),
        message: btn.getAttribute('data-toast-message'),
        tone: btn.getAttribute('data-toast-tone'),
        duration: btn.getAttribute('data-toast-duration')
      });
    }
    btn.addEventListener('click', onClick);
    return function () { btn.removeEventListener('click', onClick); };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
