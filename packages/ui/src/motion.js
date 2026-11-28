/* One-shot feedback and list reordering. Business state is applied synchronously. */
(function (Corn) {
  'use strict';
  if (!Corn) return;
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    Corn.motion = function () { return null; };
    Corn.flip = function (box, mutate) { mutate(); };
    Corn.afterAnimation = function (el, done) { done(); };
    return;
  }

  var feedback = new Map(), moves = new Map();
  var preference = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var observer = new MutationObserver(onPreferenceChange);
  var watching = false;

  function watch(active) {
    if (watching === active) return;
    watching = active;
    if (active) {
      if (preference) preference.addEventListener('change', onPreferenceChange);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-corn-motion'] });
    } else {
      if (preference) preference.removeEventListener('change', onPreferenceChange);
      observer.disconnect();
    }
  }

  function stop(track, el) {
    var animation = track.get(el);
    if (animation) {
      track.delete(el);
      animation.cancel();
    }
  }

  function cancelWithin(root) {
    [feedback, moves].forEach(function (track) {
      track.forEach(function (_, el) {
        if (!root || root === document || root === el || root.contains(el)) stop(track, el);
      });
    });
    watch(feedback.size + moves.size > 0);
  }

  function onPreferenceChange() {
    if (Corn.reducedMotion()) cancelWithin(null);
  }

  Corn._cancelMotion = cancelWithin;

  function timing(styles, token, fallback) {
    var raw = styles.getPropertyValue(token).trim();
    var ms = parseFloat(raw) * (raw.endsWith('ms') ? 1 : 1000);
    return { duration: Number.isFinite(ms) ? Math.max(0, ms) : fallback,
      easing: styles.getPropertyValue('--corn-ease-out').trim() || 'ease-out' };
  }

  function play(track, el, frames, options) {
    stop(track, el);
    if (!options.duration) return null;
    var animation = el.animate(frames, options);
    track.set(el, animation);
    watch(true);
    function release() {
      if (track.get(el) === animation) track.delete(el);
      watch(feedback.size + moves.size > 0);
    }
    animation.finished.then(release, release);
    return animation;
  }

  Corn.motion = function (el, preset) {
    if (!el || !el.isConnected || typeof el.animate !== 'function') return null;
    if (Corn.reducedMotion()) { stop(feedback, el); return null; }
    stop(feedback, el);
    var styles = getComputedStyle(el), frames;
    if (preset === 'enter') {
      frames = [{ opacity: 0 }, { opacity: styles.opacity }];
      if (styles.translate === 'none') {
        frames[0].translate = '0 6px';
        frames[1].translate = '0 0';
      }
    } else if (preset === 'change') {
      frames = [{ backgroundColor: 'var(--corn-accent-soft)' }, { backgroundColor: styles.backgroundColor }];
    } else if (preset === 'confirm') {
      var base = styles.boxShadow === 'none' ? '' : ', ' + styles.boxShadow;
      frames = [{ boxShadow: '0 0 0 1px var(--corn-success)' + base },
        { boxShadow: '0 0 0 7px transparent' + base }];
    } else return null;
    return play(feedback, el, frames, preset === 'enter' ?
      timing(styles, '--corn-dur', 200) : timing(styles, '--corn-dur-slow', 550));
  };

  // Watch finite CSS animations on this element, excluding child and JS feedback effects.
  Corn.afterAnimation = function (el, done) {
    if (!el || Corn.reducedMotion() || typeof el.getAnimations !== 'function') return done();
    var animations = el.getAnimations().filter(function (animation) {
      return animation.animationName && animation.effect.target === el &&
        Number.isFinite(animation.effect.getComputedTiming().endTime) && animation.playState === 'running';
    });
    if (!animations.length) return done();
    var remaining = Math.max.apply(null, animations.map(function (animation) {
      return (animation.effect.getComputedTiming().endTime - (animation.currentTime || 0)) /
        (Math.abs(animation.playbackRate) || 1);
    }));
    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      done();
    }
    // Guard against a host pausing or replacing an exit animation mid-flight.
    var timer = setTimeout(finish, Math.max(0, remaining) + 100);
    Promise.all(animations.map(function (animation) {
      return animation.finished.catch(function () { /* cancellation also ends the wait */ });
    })).then(finish);
  };

  function positions(box) {
    var origin = box.getBoundingClientRect();
    var result = new Map();
    Array.from(box.children).forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.width || rect.height) result.set(el, { x: rect.left - origin.left, y: rect.top - origin.top });
    });
    return result;
  }

  Corn.flip = function (box, mutate) {
    // Large collections keep their synchronous sort without forcing layout on every row.
    if (!box || !box.isConnected || typeof box.animate !== 'function' || Corn.reducedMotion() || box.childElementCount > 80) {
      mutate();
      return;
    }
    var before = positions(box);
    // Start from the current visual position when an earlier move is interrupted.
    Array.from(box.children).forEach(function (el) { stop(moves, el); });
    mutate();
    if (!box.isConnected || box.childElementCount > 80 || Corn.reducedMotion()) return;
    var options = timing(getComputedStyle(box), '--corn-dur-slow', 550);
    var after = positions(box);
    after.forEach(function (now, el) {
      var old = before.get(el);
      if (!old) {
        play(moves, el, [{ opacity: 0 }, { opacity: getComputedStyle(el).opacity }], options);
        return;
      }
      var dx = old.x - now.x, dy = old.y - now.y;
      if (dx || dy) {
        play(moves, el, [{ translate: dx + 'px ' + dy + 'px', composite: 'add' },
          { translate: '0 0', composite: 'add' }], options);
      }
    });
  };
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
