/* Motion workbench: keep the cue nodes and their keyboard focus while sorting. */
document.addEventListener('DOMContentLoaded', () => {
  const desk = document.getElementById('e-flip');
  if (!desk) return;
  const list = desk.querySelector('#mfx-flip-list');
  const cues = Array.from(list.children);
  const sort = desk.querySelector('#wf-sort');
  const count = desk.querySelector('#wf-count');
  const receipt = desk.querySelector('#wf-receipt-state');
  const sign = desk.querySelector('#wf-sign');
  const replay = desk.querySelector('#wf-replay');
  const undo = desk.querySelector('#wf-undo');
  const reset = desk.querySelector('#wf-reset');
  const status = desk.querySelector('#wf-status');
  const meter = Array.from(desk.querySelector('.wf-meter-rule').children);
  const initial = { sort: sort.value, checked: cues.map(cue => cue.querySelector('input').checked), signed: false };
  let current = initial;
  let lastAction = null;
  let replayFrame = 0;
  let feedback;

  function render(state, animate) {
    if (feedback) { feedback.cancel(); feedback = null; }
    if (!animate) {
      // This list's row animations are the FLIP translations from the last sort.
      cues.forEach(cue => cue.getAnimations().forEach(animation => animation.cancel()));
    }
    const rows = cues.map((cue, i) => {
      const checked = state.checked[i];
      cue.querySelector('input').checked = checked;
      cue.querySelector('.wf-state').textContent = checked ? '已核对' : '待核对';
      return { cue, checked };
    });
    sort.value = state.sort;
    if (state.sort === 'pending') rows.sort((a, b) => Number(a.checked) - Number(b.checked));
    if (rows.some(({ cue }, i) => list.children[i] !== cue)) {
      const focused = document.activeElement;
      const reorder = () => {
        rows.forEach(({ cue }, i) => {
          if (list.children[i] !== cue) list.insertBefore(cue, list.children[i]);
        });
        if (list.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
      };
      if (animate) Corn.flip(list, reorder);
      else reorder();
    }
    const done = state.checked.filter(Boolean).length;
    const remaining = cues.length - done;
    count.textContent = String(done);
    meter.forEach((segment, i) => segment.toggleAttribute('data-filled', i < done));
    receipt.textContent = state.signed ? '已签收 · 样片可交付' : remaining ? '还有 ' + remaining + ' 处待核对' : '校对完毕，等待签收';
    sign.disabled = remaining > 0;
    sign.textContent = state.signed ? '撤回签收' : '确认交接';
  }

  function syncTools() {
    replay.setAttribute('aria-disabled', String(!lastAction));
    undo.setAttribute('aria-disabled', String(!lastAction));
    const pristine = !current.signed && current.sort === initial.sort &&
      current.checked.every((checked, i) => checked === initial.checked[i]);
    reset.setAttribute('aria-disabled', String(pristine && !lastAction));
  }

  function stopReplay() {
    if (!replayFrame) return;
    cancelAnimationFrame(replayFrame);
    replayFrame = 0;
    render(current, false);
  }

  function act(next, message, target, motion) {
    stopReplay();
    lastAction = { before: current, after: next, message, target, motion };
    current = next;
    render(current, true);
    if (target) feedback = Corn.motion(target, motion);
    status.textContent = message;
    syncTools();
  }

  sort.addEventListener('change', () => {
    const mode = sort.value;
    act({ ...current, sort: mode }, mode === 'pending' ? '待核片段已排到前面。' : '已恢复时间码顺序。');
  });
  cues.forEach((cue, index) => {
    const input = cue.querySelector('input');
    const name = cue.querySelector('strong').textContent;
    input.addEventListener('change', () => {
      const checked = current.checked.slice();
      checked[index] = !current.checked[index];
      const message = name + (checked[index] ? '已核对。' : '已改回待核对。') + (current.signed ? '签收已撤回。' : '');
      act({ ...current, checked, signed: false }, message, cue.querySelector('.wf-state'), 'change');
    });
  });
  sign.addEventListener('click', () => {
    if (!current.checked.every(Boolean)) return;
    const signed = !current.signed;
    act({ ...current, signed }, signed ? '3 个片段已签收。' : '已撤回签收，可以重新核对。',
      receipt, signed ? 'confirm' : 'change');
  });

  undo.addEventListener('click', () => {
    if (!lastAction) return;
    stopReplay();
    current = lastAction.before;
    lastAction = null;
    render(current, true);
    status.textContent = '已撤销上一步。';
    syncTools();
  });
  replay.addEventListener('click', () => {
    if (!lastAction) return;
    stopReplay();
    const action = lastAction;
    function finish() {
      replayFrame = 0;
      render(action.after, true);
      if (action.target) feedback = Corn.motion(action.target, action.motion);
      status.textContent = '已重播。' + action.message;
    }
    if (Corn.reducedMotion()) { finish(); return; }
    // Paint the previous arrangement before measuring and animating the new one.
    render(action.before, false);
    replayFrame = requestAnimationFrame(() => { replayFrame = requestAnimationFrame(finish); });
  });
  reset.addEventListener('click', () => {
    if (reset.getAttribute('aria-disabled') === 'true') return;
    stopReplay();
    current = initial;
    lastAction = null;
    render(current, true);
    status.textContent = '已重置为初始校对单。';
    syncTools();
  });
});
