/* Tooltip: viewport clamping/flip, touch tap toggle, and Esc dismissal
   (WCAG 1.4.13). Capture Esc dismisses hover/focus/touch tips even when
   focus sits elsewhere, without forcing style recalcs on closed tips. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function bubbleOf(tip) {
    return tip.querySelector('.corn-tooltip-bubble') || tip.lastElementChild;
  }

  function visible(tip) {
    if (tip.hasAttribute('data-dismissed')) return false;
    if (!tip.matches(':hover, :focus-within, [data-open]')) return false;
    var bub = bubbleOf(tip);
    if (!bub) return false;
    var cs = getComputedStyle(bub);
    return cs.visibility !== 'hidden' && cs.opacity !== '0';
  }

  function position(tip) {
    var bub = bubbleOf(tip);
    if (!bub) return;
    var EDGE = 12, GAP = 12;
    var tr = tip.getBoundingClientRect();
    var bw = bub.offsetWidth, bh = bub.offsetHeight;
    if (!bw || !bh) return;
    var pref = tip.getAttribute('data-placement') === 'bottom' ? 'bottom' : 'top';
    var actual = pref;
    if (pref === 'top' && tr.top - bh - GAP < EDGE && window.innerHeight - tr.bottom > tr.top) {
      actual = 'bottom';
    } else if (pref === 'bottom' && tr.bottom + bh + GAP > window.innerHeight - EDGE && tr.top > window.innerHeight - tr.bottom) {
      actual = 'top';
    }
    if (actual !== pref) tip.setAttribute('data-actual-placement', actual);
    else tip.removeAttribute('data-actual-placement');
    var minX = EDGE, maxX = window.innerWidth - EDGE;
    for (var el = tip.parentNode; el && el.nodeType === 1 && el !== document.body; el = el.parentNode) {
      var cs = getComputedStyle(el);
      if (cs.overflowX !== 'visible' || (cs.borderRadius !== '0px' && (cs.borderLeftWidth !== '0px' || cs.backgroundColor !== 'rgba(0, 0, 0, 0)'))) {
        var r = el.getBoundingClientRect();
        var a = Math.max(minX, r.left + EDGE), b = Math.min(maxX, r.right - EDGE);
        if (b - a >= bw && tr.right > a && tr.left < b) { minX = a; maxX = b; break; }
      }
    }
    var ideal = tr.left + tr.width / 2 - bw / 2;
    var clamped = Math.min(Math.max(minX, ideal), Math.max(minX, maxX - bw));
    bub.style.setProperty('--_shift', Math.round(clamped - ideal) + 'px');
  }

  function closeTouchTips(except) {
    var open = document.querySelectorAll('.corn-tooltip[data-open]');
    for (var i = 0; i < open.length; i++) {
      if (open[i] !== except) open[i].removeAttribute('data-open');
    }
  }

  // First Esc hides any visible tooltip and stops here; with none visible the
  // key passes straight through so a parent dialog/menu can still consume it.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    var live = [].filter.call(document.querySelectorAll('.corn-tooltip'), visible);
    if (!live.length) return;
    e.preventDefault();
    e.stopPropagation();
    live.forEach(function (t) {
      t.setAttribute('data-dismissed', '');
      t.removeAttribute('data-open');
    });
  }, true);

  document.addEventListener('pointerdown', function (e) {
    var inside = e.target && e.target.closest && e.target.closest('.corn-tooltip[data-open]');
    closeTouchTips(inside);
  }, true);

  Corn.define('tooltip', '.corn-tooltip', function (tip) {
    function reset() { tip.removeAttribute('data-dismissed'); }
    function onEnter() { position(tip); }
    function onFocusIn() { position(tip); }
    function onPointerDown(e) {
      if (e.pointerType !== 'touch') return;
      if (tip.hasAttribute('data-open')) {
        tip.removeAttribute('data-open');
      } else {
        closeTouchTips(tip);
        reset();
        position(tip);
        tip.setAttribute('data-open', '');
      }
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        tip.setAttribute('data-dismissed', '');
        tip.removeAttribute('data-open');
      }
    }
    function onLeave() {
      if (!tip.matches(':focus-within, [data-open]')) reset();
    }
    function onFocusOut(e) {
      if (e.relatedTarget && tip.contains(e.relatedTarget)) return;
      setTimeout(function () {
        if (!tip.matches(':hover, :focus-within, [data-open]')) reset();
      }, 0);
    }

    tip.addEventListener('mouseenter', onEnter);
    tip.addEventListener('focusin', onFocusIn);
    tip.addEventListener('pointerdown', onPointerDown);
    tip.addEventListener('keydown', onKeyDown);
    tip.addEventListener('mouseleave', onLeave);
    tip.addEventListener('focusout', onFocusOut);

    return function () {
      tip.removeAttribute('data-open');
      tip.removeAttribute('data-dismissed');
      tip.removeAttribute('data-actual-placement');
      tip.removeEventListener('mouseenter', onEnter);
      tip.removeEventListener('focusin', onFocusIn);
      tip.removeEventListener('pointerdown', onPointerDown);
      tip.removeEventListener('keydown', onKeyDown);
      tip.removeEventListener('mouseleave', onLeave);
      tip.removeEventListener('focusout', onFocusOut);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
