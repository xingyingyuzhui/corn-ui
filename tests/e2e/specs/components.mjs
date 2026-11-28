// Behaviour of the scripted components (keyboard paths included).
import { fixturePage, openFixture } from '../lib.mjs';
import { componentsP1 } from './components-p1.mjs';
import { componentsCraft } from './components-craft.mjs';
import searchableSelect from './select-searchable.mjs';
import fieldWorkflows from './field-workflows.mjs';
import filePicker from './file-picker.mjs';
import steps from './steps.mjs';
import motionRuntime from './motion-runtime.mjs';
import motionWorkflow from './motion-workflow.mjs';

export default async function components({ browser, base, report }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const go = (name) => page.goto(`${base}components/${name}.html`);
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // tabs: arrow keys move selection, panel follows, indicator moves
  await go('tabs');
  const tabs = page.locator('[data-corn-tabs]').first();
  await tabs.locator('[role="tab"]').first().focus();
  const x0 = await ev(() => getComputedStyle(document.querySelector('.corn-tabs')).getPropertyValue('--_x'));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  const t = await ev(() => {
    const root = document.querySelector('[data-corn-tabs]');
    const sel = [...root.querySelectorAll('[role="tab"]')].map((x) => x.getAttribute('aria-selected'));
    const vis = [...root.querySelectorAll('[role="tabpanel"]')].map((p) => !p.hidden);
    return { sel, vis, focus: document.activeElement.textContent, x: getComputedStyle(root.querySelector('.corn-tabs')).getPropertyValue('--_x') };
  });
  report.check('tabs ArrowRight selects next', t.sel.join() === 'false,true,false' && t.vis.join() === 'false,true,false', JSON.stringify(t));
  report.check('tabs indicator moves', t.x !== x0, `${x0} → ${t.x}`);
  await page.keyboard.press('End');
  report.check('tabs End', await ev(() => document.activeElement.textContent === '设置'));
  await page.click('[data-corn-segmented] button:nth-child(3)');
  report.check('segmented emits corn:change', (await page.textContent('#seg-out')).includes('month'));

  // menu: keyboard open, move, select, focus return; Esc closes
  await go('menu');
  await page.focus('[data-corn-menu]');
  await page.keyboard.press('ArrowDown');
  report.check('menu opens on ArrowDown', await ev(() => document.getElementById('menu-field').matches(':popover-open') && document.activeElement.value === 'rename'));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  report.check('menu Enter selects', (await page.textContent('#menu-out')).includes('duplicate'));
  report.check('menu closes + focus returns', await ev(() => !document.getElementById('menu-field').matches(':popover-open') && document.activeElement.hasAttribute('data-corn-menu')));
  await page.click('[data-corn-menu]');
  await page.keyboard.press('Escape');
  report.check('menu Esc closes', await ev(() => !document.getElementById('menu-field').matches(':popover-open')));
  // second click on trigger closes an open popover menu instead of reopening it
  await page.click('[data-corn-menu]');
  await page.waitForTimeout(80);
  const openedByClick = await ev(() => document.getElementById('menu-field').matches(':popover-open'));
  await page.click('[data-corn-menu]');
  await page.waitForTimeout(120);
  const closedBySecondClick = await ev(() =>
    !document.getElementById('menu-field').matches(':popover-open') &&
    document.querySelector('[data-corn-menu]').getAttribute('aria-expanded') === 'false');
  report.check('menu second click on trigger closes', openedByClick && closedBySecondClick, `${openedByClick}/${closedBySecondClick}`);
  // anchor-positioned where supported: JS wires name + position-anchor
  const anchored = await ev(() => {
    const btn = document.querySelector('[data-corn-menu]');
    const menu = document.getElementById('menu-field');
    return {
      has: CSS.supports('anchor-name: --a') && CSS.supports('position-area: block-end') &&
        CSS.supports('top: anchor(bottom)'),
      wired: menu.hasAttribute('data-anchored') &&
        menu.style.getPropertyValue('position-anchor') === btn.style.getPropertyValue('anchor-name')
    };
  });
  if (anchored.has) report.check('menu anchor-positioned to trigger', anchored.wired, JSON.stringify(anchored));

  // dialog: open, Esc animates closed, focus returns, result event
  await go('dialog');
  await page.click('[data-corn-dialog-open="dlg-archive"]');
  report.check('dialog opens modal', await ev(() => document.getElementById('dlg-archive').open && document.getElementById('dlg-archive').contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  report.check('dialog Esc closes', await ev(() => !document.getElementById('dlg-archive').open));
  report.check('dialog focus returns', await ev(() => document.activeElement.getAttribute('data-corn-dialog-open') === 'dlg-archive'));
  await page.click('[data-corn-dialog-open="dlg-archive"]');
  await page.click('#dlg-archive [data-corn-dialog-close="archive"]');
  await page.waitForTimeout(400);
  report.check('dialog close value', (await page.textContent('#dlg-out')).includes('archive'));
  // drag-select from inside dialog onto backdrop must NOT close; genuine backdrop click closes
  await page.click('[data-corn-dialog-open="dlg-archive"]');
  await page.waitForTimeout(250);
  const dbox = await page.locator('#dlg-archive .corn-dialog-body').boundingBox();
  await page.mouse.move(dbox.x + 20, dbox.y + 20);
  await page.mouse.down();
  await page.mouse.move(10, 10);
  await page.mouse.up();
  await page.waitForTimeout(350);
  const stayedOpen = await ev(() => document.getElementById('dlg-archive').open);
  await page.mouse.click(10, 10);
  await page.waitForTimeout(400);
  const closedOnBackdrop = await ev(() => !document.getElementById('dlg-archive').open);
  report.check('dialog: drag to backdrop stays open, backdrop click closes',
    stayedOpen && closedOnBackdrop, `${stayedOpen}/${closedOnBackdrop}`);

  // toast: appears in live region, then leaves
  await go('toast');
  await page.click('[data-toast-title="已保存"]');
  await page.waitForTimeout(150);
  report.check('toast shown in status region', await ev(() => {
    const r = document.querySelector('.corn-toast-region');
    return !!r && r.getAttribute('role') === 'status' && r.textContent.includes('已保存');
  }));
  await page.waitForTimeout(4700);
  report.check('toast auto-dismisses', await ev(() => !document.querySelector('.corn-toast')));

  // tooltip: shows on focus, Esc hides
  await go('tooltip');
  await page.focus('[aria-describedby="tip-refresh"]');
  await page.waitForTimeout(400);
  const op = () => ev(() => getComputedStyle(document.getElementById('tip-refresh')).opacity);
  report.check('tooltip visible on focus', (await op()) === '1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  report.check('tooltip Esc hides', (await op()) === '0');

  // alert dismiss
  await go('alert');
  await page.click('[data-corn-dismiss]');
  await page.waitForTimeout(400);
  report.check('alert dismiss removes', await ev(() => !document.querySelector('[data-corn-dismissible]')));

  // stat count-up ends on the target value
  await go('stat');
  await page.locator('[data-corn-count]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  report.check('stat counts to target', (await page.textContent('[data-corn-count="612.4"]')).trim() === '612.4');

  // choice: indeterminate select-all
  await go('choice');
  await page.click('.ck-item >> nth=1');
  report.check('checkbox select-all syncs', await ev(() => document.getElementById('ck-all').checked));

  // button busy state
  await go('button');
  await page.click('#save-demo');
  report.check('button aria-busy on', (await page.getAttribute('#save-demo', 'aria-busy')) === 'true');
  await page.waitForTimeout(1400);
  report.check('button aria-busy off', (await page.getAttribute('#save-demo', 'aria-busy')) === 'false');

  // menu aria-disabled + tabs disabled skip / empty list / dynamic DOM / Corn.destroy + re-init
  {
    const body = `<div class="corn-menu-wrap">
  <button type="button" id="mb" data-corn-menu aria-controls="mm">操作</button>
  <div class="corn-menu" role="menu" id="mm" popover>
    <button type="button" role="menuitem" value="a">项A</button>
    <button type="button" role="menuitem" value="b" aria-disabled="true">禁B</button>
    <button type="button" role="menuitem" value="c" disabled>禁C</button>
    <button type="button" role="menuitem" value="d">项D</button>
  </div>
</div>
<div data-corn-tabs id="t-dis">
  <div class="corn-tabs" role="tablist">
    <button type="button" role="tab" aria-selected="true">一</button>
    <button type="button" role="tab" aria-disabled="true">禁</button>
    <button type="button" role="tab">三</button>
  </div>
  <div class="corn-tab-panel" role="tabpanel">p1</div>
  <div class="corn-tab-panel" role="tabpanel" hidden>p2</div>
  <div class="corn-tab-panel" role="tabpanel" hidden>p3</div>
</div>
<div data-corn-tabs id="t-empty"><div class="corn-tabs" role="tablist"></div></div>`;
    const { page: fp, problems } = await openFixture(ctx, base, fixturePage(body));
    await fp.focus('#mb');
    await fp.keyboard.press('ArrowDown');
    await fp.keyboard.press('ArrowDown');
    const menuSkip = await fp.evaluate(() => document.activeElement.value);
    let selectedDisabled = false;
    await fp.evaluate(() => {
      window.__sel = '';
      document.getElementById('mm').addEventListener('corn:select', (e) => { window.__sel = e.detail.value; });
    });
    await fp.click('#mm [value="b"]', { force: true });
    selectedDisabled = await fp.evaluate(() => window.__sel === 'b' || !document.getElementById('mm').matches(':popover-open'));
    report.check('menu skips aria-disabled on keyboard & click', menuSkip === 'd' && !selectedDisabled, `${menuSkip}/${selectedDisabled}`);
    await fp.keyboard.press('Escape');

    await fp.focus('#t-dis [role="tab"] >> nth=0');
    await fp.keyboard.press('ArrowRight');
    const tabSkip = await fp.evaluate(() => ({
      active: document.activeElement.textContent.trim(),
      sel: [...document.querySelectorAll('#t-dis [role="tab"]')].map((x) => x.getAttribute('aria-selected')).join()
    }));
    report.check('tabs ArrowRight skips aria-disabled tab', tabSkip.active === '三' && tabSkip.sel === 'false,false,true', JSON.stringify(tabSkip));
    // dynamic tab + destroy + re-init
    await fp.evaluate(() => {
      const list = document.querySelector('#t-dis [role="tablist"]');
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = '四';
      list.appendChild(b);
      const p = document.createElement('div');
      p.className = 'corn-tab-panel'; p.setAttribute('role', 'tabpanel'); p.hidden = true; p.textContent = 'p4';
      document.getElementById('t-dis').appendChild(p);
    });
    await fp.click('#t-dis [role="tab"] >> nth=3');
    const dynOk = await fp.evaluate(() => document.querySelectorAll('#t-dis [role="tab"]')[3].getAttribute('aria-selected') === 'true');
    await fp.evaluate(() => window.Corn.destroy(document.getElementById('t-dis')));
    await fp.click('#t-dis [role="tab"] >> nth=0');
    const stoppedAfterDestroy = await fp.evaluate(() => document.querySelectorAll('#t-dis [role="tab"]')[3].getAttribute('aria-selected') === 'true');
    await fp.evaluate(() => window.Corn.init(document.getElementById('t-dis')));
    await fp.click('#t-dis [role="tab"] >> nth=0');
    const worksAfterReinit = await fp.evaluate(() => document.querySelectorAll('#t-dis [role="tab"]')[0].getAttribute('aria-selected') === 'true');
    report.check('tabs dynamic DOM + Corn.destroy / re-init + empty list safe',
      dynOk && stoppedAfterDestroy && worksAfterReinit && problems.length === 0,
      `${dynOk}/${stoppedAfterDestroy}/${worksAfterReinit} ${problems.join('|')}`);
    await fp.close();
  }

  await componentsP1({ ctx, base, report });
  await componentsCraft({ browser, ctx, base, report });
  await ctx.close();
  await searchableSelect({ browser, base, report });
  await fieldWorkflows({ browser, base, report });
  await filePicker({ browser, base, report });
  await steps({ browser, base, report });
  await motionRuntime({ browser, base, report });
  await motionWorkflow({ browser, base, report });
}
