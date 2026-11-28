// Keep field, ticket and export state in sync across the public examples.
import { openTracked } from '../lib.mjs';

async function checkPatrol(page, report) {
  const patrol = page.locator('#pt-patrol');
  const metrics = patrol.locator('[data-yield], [data-water], [data-rounds]');
  const season = await metrics.allTextContents();
  await patrol.getByRole('button', { name: '本周' }).click();
  const week = await metrics.allTextContents();
  await patrol.getByRole('button', { name: '全年' }).click();
  const year = await metrics.allTextContents();
  await patrol.getByRole('button', { name: '本季' }).click();
  report.check('patrol: week and year update every metric and season restores the original data',
    season.length === 3 && season.every((value, i) => value !== week[i] && week[i] !== year[i] && value !== year[i])
      && season.join() === (await metrics.allTextContents()).join());

  const detail = patrol.getByRole('dialog');
  const close = detail.getByRole('button', { name: '关闭' });
  await patrol.getByRole('button', { name: '查看泵站' }).click();
  report.check('patrol: the incident opens offline pump readings',
    (await detail.locator('#pt-reading').innerText()).includes('19%')
      && (await detail.locator('#pt-equipment').innerText()).includes('离线'));
  const history = detail.locator('#pt-log li');
  const before = await history.count();
  await detail.getByLabel('维修班组').selectOption({ label: '泵站值班组' });
  await detail.getByRole('button', { name: '派维修单' }).click();
  const receipt = detail.locator('#pt-receipt');
  const ticket = await receipt.innerText();
  report.check('patrol: dispatch records the selected team and focuses a persistent receipt',
    ticket.includes('泵站值班组') && ticket.includes('WO-018')
      && await history.count() === before + 1 && (await history.last().innerText()).includes(ticket)
      && await receipt.evaluate(el => el === document.activeElement));
  await close.click();
  await detail.waitFor({ state: 'hidden' });
  const north = patrol.getByRole('row', { name: /北岭 3 号/ });
  report.check('patrol: table retains separate hardware and ticket states',
    await north.getByText('离线', { exact: true }).isVisible() && (await north.innerText()).includes('已派单'));
  await patrol.getByRole('button', { name: '东坡 7 号' }).click();
  report.check('patrol: another field has independent readings, history and dispatch controls',
    (await detail.locator('#pt-equipment').innerText()).includes('在线')
      && (await detail.locator('#pt-reading').innerText()).includes('31%')
      && !(await detail.locator('#pt-log').innerText()).includes('WO-018')
      && await receipt.isHidden() && await detail.locator('#pt-dispatch').isHidden());
  await close.click();
  await detail.waitFor({ state: 'hidden' });
  await north.getByRole('button').click();
  report.check('patrol: reopening the incident restores the same ticket without another dispatch',
    await receipt.innerText() === ticket && await history.count() === before + 1
      && (await detail.locator('#pt-equipment').innerText()).includes('离线')
      && await detail.locator('#pt-dispatch').isHidden());
  await close.click();
  await detail.waitFor({ state: 'hidden' });
}

async function checkExports(page, report) {
  const queue = page.locator('#pt-exports');
  const state = queue.getByLabel('导出状态');
  const items = queue.locator('#pt-export-files article:visible');
  const log = queue.locator('#pt-export-log li');
  const before = await log.count();
  await state.selectOption('failed');
  report.check('exports: failure filter shows the retryable file', await items.count() === 1
    && (await items.innerText()).includes('带字幕版.mp4'));
  await queue.getByRole('button', { name: /重新导出/ }).click();
  report.check('exports: retry leaves the failed results and returns focus to the filter',
    await items.count() === 0 && await queue.locator('#pt-no-exports').isVisible()
      && await state.evaluate(el => el === document.activeElement));
  await queue.getByText('3 / 3 已交付', { exact: true }).waitFor();
  report.check('exports: one successful retry adds one history entry without changing the failure filter',
    await state.inputValue() === 'failed' && await items.count() === 0 && await log.count() === before + 1
      && (await log.first().innerText()).includes('带字幕版.mp4'));
  await state.selectOption('done');
  const file = items.filter({ hasText: '带字幕版.mp4' });
  report.check('exports: delivered file is visible under completed and cannot be retried',
    await items.count() === 3 && await file.getByText('已完成', { exact: true }).isVisible()
      && await file.locator('[data-retry]').isHidden() && await file.locator('progress').isHidden());
}

async function checkFilterbar(page, report) {
  const bar = page.locator('#fb-fields');
  const query = bar.getByLabel('地块名称', { exact: true });
  const state = bar.getByLabel('泵站状态', { exact: true });
  const rows = bar.locator('li:visible');
  await query.fill('北岭');
  report.check('filterbar: name and status intersect', await rows.count() === 1
    && (await rows.innerText()).includes('北岭 3 号'));
  await bar.getByRole('button', { name: /移除条件，泵站状态/ }).click();
  report.check('filterbar: removing status preserves search and returns field focus',
    await query.inputValue() === '北岭' && await rows.count() === 2
      && await state.evaluate(el => el === document.activeElement));
  await query.fill('找不到的地块');
  report.check('filterbar: no results are announced and clearing stays available',
    await rows.count() === 0 && (await bar.getByRole('status').innerText()).includes('0 个地块')
      && await bar.locator('[data-empty]').isVisible());
  await bar.getByRole('button', { name: '清空筛选' }).click();
  report.check('filterbar: clear restores all rows and focus', await rows.count() === 3
    && await bar.locator('[data-remove]:visible').count() === 0 && await query.inputValue() === ''
    && await state.inputValue() === '' && await query.evaluate(el => el === document.activeElement));
}

export default async function fieldWorkflows({ browser, base, report }) {
  const ctx = await browser.newContext({ viewport: { width: 1170, height: 850 }, reducedMotion: 'reduce' });
  try {
    const scenes = await openTracked(ctx, base + 'patterns.html');
    await checkPatrol(scenes.page, report);
    await checkExports(scenes.page, report);
    report.check('workflow specimens load and update cleanly', scenes.problems.length === 0, scenes.problems.join(' | '));
    const filters = await openTracked(ctx, base + 'components/filterbar.html');
    await checkFilterbar(filters.page, report);
    report.check('filterbar loads and updates cleanly', filters.problems.length === 0, filters.problems.join(' | '));
  } finally {
    await ctx.close();
  }
}
