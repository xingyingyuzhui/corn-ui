// Keep focus, cue identity and sign-off state correct as animations overlap.
export default async function motionWorkflow({ browser, base, report }) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 800 } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + 'foundations/motion.html');
    const desk = page.locator('#e-flip');
    const keys = desk.getByRole('checkbox', { name: '快捷键标注' });
    const subs = desk.getByRole('checkbox', { name: '结尾字幕' });
    const sort = desk.getByLabel('排序');
    const sign = desk.locator('#wf-sign');
    const titles = () => desk.locator('li strong').allTextContents();

    await sort.selectOption('pending');
    report.check('workflow: pending cues precede checked cues',
      (await titles()).join('/') === '快捷键标注/结尾字幕/片头与标题');
    await keys.focus();
    await keys.press('Space');
    report.check('workflow: keyboard toggle reorders existing cue and keeps focus',
      await keys.isChecked() && await keys.evaluate(input => input === document.activeElement) &&
      (await titles())[0] === '结尾字幕' && await sign.isDisabled());
    await subs.check();
    await sign.press('Enter');
    report.check('workflow: all checked cues can be signed off',
      (await desk.locator('#wf-receipt-state').textContent()).includes('已签收'));
    await desk.locator('#wf-replay').click();
    await page.waitForFunction(() => document.getElementById('wf-status').textContent.includes('已重播'));
    report.check('workflow: replay keeps the signed result and cue count',
      await sign.textContent() === '撤回签收' && await desk.locator('#wf-count').textContent() === '3');
    await desk.locator('#wf-undo').press('Enter');
    report.check('workflow: undo reopens sign-off without undoing the checks',
      await sign.textContent() === '确认交接' && await keys.isChecked() && await subs.isChecked());

    const rapid = await desk.evaluate(root => {
      const original = [...root.querySelectorAll('li')];
      const trigger = root.querySelector('[data-cue="keys"] input');
      const replay = root.querySelector('#wf-replay');
      for (let i = 0; i < 6; i++) { trigger.click(); replay.click(); }
      root.querySelector('#wf-reset').click();
      return [...root.querySelectorAll('li')].every(row => original.includes(row));
    });
    await page.waitForTimeout(100);
    report.check('workflow: reset supersedes an interrupted replay and retains node identity',
      rapid && (await titles())[0] === '片头与标题' && await sort.inputValue() === 'time' &&
      !await keys.isChecked() && !await subs.isChecked() && await desk.locator('#wf-count').textContent() === '1');
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await sort.selectOption('pending');
    await keys.press('Space');
    await subs.press('Space');
    await sign.press('Enter');
    const quiet = await desk.evaluate(root => ({
      fits: root.scrollWidth <= root.clientWidth + 1,
      motion: root.getAnimations({ subtree: true }).filter(a => a.constructor.name === 'Animation').length,
      signed: root.querySelector('#wf-receipt-state').textContent.includes('已签收')
    }));
    report.check('workflow: narrow reduced-motion view preserves the complete workflow',
      quiet.fits && quiet.motion === 0 && quiet.signed && errors.length === 0,
      JSON.stringify({ ...quiet, errors }));
  } finally {
    await context.close();
  }
}
