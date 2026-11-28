import { openTracked } from '../lib.mjs';

export default async function steps({ browser, base, report }) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce' });
  try {
    const { page, problems } = await openTracked(ctx, base + 'components/steps.html');
    const flow = page.locator('#steps-archive-flow');
    const list = flow.getByRole('list', { name: '巡田清单归档进度' });
    const current = list.locator('[aria-current="step"]');
    const title = flow.getByLabel('记录标题');
    const number = flow.getByLabel('归档编号');
    const review = flow.getByRole('button', { name: '核对内容' });
    const save = flow.getByRole('button', { name: '确认归档' });
    const back = flow.getByRole('button', { name: '返回修改' });
    const name = '东区巡田 · 早班';

    const vertical = await list.evaluate(el => {
      const positions = [...el.children].map(item => item.getBoundingClientRect());
      return positions.every((rect, i) => rect.left === positions[0].left && (i === 0 || rect.top >= positions[i - 1].bottom));
    });
    report.check('steps: narrow container stacks steps and declares one current step',
      vertical && await current.count() === 1 && (await current.innerText()).includes('填写记录'));
    await review.click();
    report.check('steps: missing title keeps the current step and focuses its invalid field',
      await title.getAttribute('aria-invalid') === 'true' && await title.evaluate(el => el === document.activeElement)
        && (await current.innerText()).includes('填写记录'));
    await title.fill(name);
    await number.fill('2');
    await review.click();
    report.check('steps: invalid archive number cannot advance and has visible feedback',
      await number.getAttribute('aria-invalid') === 'true' && await flow.getByRole('alert').isVisible()
        && await number.evaluate(el => el === document.activeElement));
    await number.fill('018');
    await review.click();
    report.check('steps: review shows entered data and a unique current step',
      await current.count() === 1 && (await current.innerText()).includes('核对内容')
        && await list.locator('[data-state="done"]').count() === 1 && await flow.getByText(name, { exact: true }).isVisible());
    await back.click();
    report.check('steps: back keeps inputs and restores the current step', await title.inputValue() === name
      && await number.inputValue() === '018' && await list.locator('[data-state="done"]').count() === 0);
    await review.click();
    await save.click();
    report.check('steps: duplicate number marks only the current step as failed',
      await current.count() === 1 && await current.getAttribute('data-state') === 'failed'
        && await list.locator('[data-state="done"]').count() === 2
        && await flow.getByRole('heading', { name: '归档编号已占用' }).evaluate(el => el === document.activeElement));
    await flow.getByRole('button', { name: /并重试/ }).click();
    const download = flow.getByRole('link', { name: '下载清单' });
    const href = await download.getAttribute('href');
    report.check('steps: retry completes all steps and generates the retained draft under a new identifier',
      await current.count() === 0 && await list.locator('[data-state="done"]').count() === 3
        && await download.getAttribute('download') === '巡田-019.txt'
        && decodeURIComponent(href.slice(href.indexOf(',') + 1)) === '巡田清单 019\n' + name + '\n');

    await page.reload();
    await title.fill('检查备用路径');
    await number.fill('022');
    await review.click();
    await save.click();
    report.check('steps: unused number succeeds on first attempt without showing retry',
      await download.getAttribute('download') === '巡田-022.txt'
        && await flow.getByRole('button', { name: /并重试/ }).count() === 0);
    report.check('steps: example loads and updates cleanly', problems.length === 0, problems.join(' | '));
  } finally {
    await ctx.close();
  }
}
