import { fixturePage, openFixture } from '../lib.mjs';

export default async function motionRuntime({ browser, base, report }) {
  const ctx = await browser.newContext({ reducedMotion: 'no-preference', hasTouch: true });
  try {
    const { page } = await openFixture(ctx, base, fixturePage(`
      <section id="scope" style="--corn-dur: 2s; --corn-dur-slow: 2s">
        <button id="item">保存记录</button>
        <ol id="rows"><li>北岭</li><li>河湾</li><li>东坡</li></ol>
        <table data-corn-sortable>
          <thead><tr><th data-sort="number">记录</th><th>草稿</th></tr></thead>
          <tbody><tr><td>1</td><td></td></tr><tr><td>2</td><td><iframe title="草稿" srcdoc="&lt;input&gt;"></iframe></td></tr></tbody>
        </table>
        <nav class="corn-pagination corn-pagination-sm"><button class="corn-page-btn">下一页</button></nav>
      </section>`));
    const feedback = await page.evaluate(() => {
      const item = document.getElementById('item');
      const first = Corn.motion(item, 'enter');
      const second = Corn.motion(item, 'change');
      const last = Corn.motion(item, 'confirm');
      const foreign = item.animate([{ opacity: 1 }, { opacity: 0.8 }], 5000);
      const single = item.getAnimations().includes(last) && first.playState === 'idle' && second.playState === 'idle';
      Corn.destroy(item);
      return single && last.playState === 'idle' && foreign.playState !== 'idle';
    });
    report.check('motion: repeated feedback replaces the previous cue and destroy preserves host effects', feedback);
    const positioned = await page.evaluate(() => {
      const el = document.getElementById('item');
      el.style.translate = '50px 20px';
      const start = el.getBoundingClientRect();
      const animation = Corn.motion(el, 'enter');
      animation.pause();
      animation.currentTime = 150;
      const current = el.getBoundingClientRect();
      animation.cancel();
      return start.x === current.x && start.y === current.y;
    });
    report.check('motion: enter preserves author-positioned elements', positioned);
    const draft = page.frameLocator('iframe[title="草稿"]').locator('input');
    await draft.fill('未保存的修改');
    const column = page.getByRole('button', { name: '记录', exact: true });
    await column.click();
    report.check('sort: already ordered rows keep their embedded draft', await draft.inputValue() === '未保存的修改');
    if (await page.evaluate(() => typeof Element.prototype.moveBefore === 'function')) {
      await column.click();
      report.check('sort: state-preserving moves keep an embedded draft when its row changes position',
        await draft.inputValue() === '未保存的修改');
      await column.click();
    }
    await page.locator('tbody').evaluate(body => { body.moveBefore = undefined; });
    await column.click();
    report.check('sort: legacy DOM moves reorder around iframes and preserve their drafts',
      await draft.inputValue() === '未保存的修改' && await page.locator('tbody tr:first-child td').first().textContent() === '2');
    await page.locator('tbody tr:last-child td:last-child').evaluate(cell => {
      cell.append(document.createElement('iframe'));
    });
    await column.click();
    report.check('sort: legacy DOM keeps the current order when a swap would reload embedded documents',
      await draft.inputValue() === '未保存的修改' && await page.locator('th[data-sort]').getAttribute('aria-sort') === 'descending');

    const reorder = await page.evaluate(() => {
      const list = document.getElementById('rows');
      const first = list.children[0], second = list.children[1];
      const rotate = () => list.append(list.firstElementChild);
      Corn.flip(list, rotate);
      const previous = first.getAnimations()[0];
      Corn.flip(list, rotate);
      const ordered = list.lastElementChild === second && list.children[1] === first;
      const playing = Array.from(list.children).every(el => el.getAnimations().length <= 1);
      return Boolean(previous && previous.playState === 'idle' && playing && ordered);
    });
    report.check('motion: rapid reorder commits both changes with at most one move per item', reorder);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#rows li')).every(el => !el.getAnimations().length));
    const reduced = await page.evaluate(() => {
      const item = document.getElementById('item');
      const rows = document.getElementById('rows');
      const next = rows.children[1];
      Corn.flip(rows, () => rows.append(rows.firstElementChild));
      return rows.firstElementChild === next && !rows.getAnimations({ subtree: true }).length && Corn.motion(item, 'enter') === null;
    });
    report.check('motion: system preference stops active moves and subsequent sorts update immediately', reduced);
    const override = await page.evaluate(async () => {
      document.documentElement.dataset.cornMotion = 'full';
      const animation = Corn.motion(document.getElementById('item'), 'confirm');
      document.documentElement.dataset.cornMotion = 'reduce';
      await animation.finished.catch(() => {});
      return animation.playState === 'idle';
    });
    report.check('motion: in-app reduction cancels active feedback', override);

    const fallback = await page.evaluate(() => {
      document.documentElement.dataset.cornMotion = 'full';
      const rows = document.getElementById('rows');
      rows.animate = undefined;
      let calls = 0;
      Corn.flip(rows, () => calls++);
      return calls === 1 && Corn.motion(rows, 'enter') === null;
    });
    report.check('motion: missing Web Animations still runs the mutation once', fallback);

    const exitTiming = await page.evaluate(async () => {
      const item = document.getElementById('item');
      item.style.animation = 'corn-pop-out 2s linear';
      let calls = 0;
      Corn.afterAnimation(item, () => calls++);
      await new Promise(resolve => setTimeout(resolve, 750));
      const waited = calls === 0;
      item.style.animation = 'none';
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return waited && calls === 1;
    });
    report.check('motion: custom CSS exit duration and interruption complete exactly once', exitTiming);
    const touchTargets = await page.evaluate(async () => {
      const toast = Corn.toast({ title: '保存完成', duration: 0, action: { label: '查看' } });
      await Promise.all(toast.element.getAnimations().map(animation => animation.finished));
      const controls = [document.querySelector('.corn-page-btn'), ...toast.element.querySelectorAll('button')];
      return controls.every(el => el.getBoundingClientRect().height >= 44);
    });
    report.check('components: coarse pointer gets full-height compact pagination and toast actions', touchTargets);
  } finally {
    await ctx.close();
  }
}
