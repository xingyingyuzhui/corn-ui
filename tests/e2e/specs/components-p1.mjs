// P1 components (drawer, popover, breadcrumb, pagination, avatar, badge)
// and enhanced variants/interactions for existing components.
import { fixturePage, openFixture } from '../lib.mjs';

export async function componentsP1({ ctx, base, report }) {
  const page = await ctx.newPage();
  const go = (name) => page.goto(`${base}components/${name}.html`);
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // 1. drawer: sides, drag-safe backdrop, Esc focus return, Corn.closeDrawer, teardown
  await go('drawer');
  await page.click('[data-corn-drawer-open="drw-right"]');
  await page.waitForTimeout(650);
  const dRight = await ev(() => {
    const d = document.getElementById('drw-right');
    const r = d.getBoundingClientRect();
    return {
      open: d.open, modal: d.matches(':modal'),
      atRight: Math.abs(r.right - innerWidth) < 2,
      bodyLocked: getComputedStyle(document.body).overflow === 'hidden'
    };
  });
  report.check('drawer right opens modal + locks body scroll',
    dRight.open && dRight.modal && dRight.atRight && dRight.bodyLocked, JSON.stringify(dRight));
  // drag from body to backdrop must not close; direct backdrop click closes
  const drwBox = await page.locator('#drw-right .corn-drawer-body').boundingBox();
  await page.mouse.move(drwBox.x + 20, drwBox.y + 20);
  await page.mouse.down();
  await page.mouse.move(10, 10);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const drwStayed = await ev(() => document.getElementById('drw-right').open);
  await page.mouse.click(10, 10);
  await page.waitForTimeout(400);
  const drwClosedBg = await ev(() => !document.getElementById('drw-right').open &&
    document.activeElement.getAttribute('data-corn-drawer-open') === 'drw-right');
  report.check('drawer: drag to backdrop stays open, backdrop click closes + refocuses',
    drwStayed && drwClosedBg, `${drwStayed}/${drwClosedBg}`);
  // close button returnValue + Corn.closeDrawer + left & bottom sides + teardown
  await page.click('[data-corn-drawer-open="drw-right"]');
  await page.click('#drw-right [data-corn-drawer-close="irrigate"]');
  await page.waitForTimeout(400);
  report.check('drawer close emits value', (await page.textContent('#drw-out')).includes('irrigate'));
  await page.click('[data-corn-drawer-open="drw-left"]');
  await page.waitForTimeout(650);
  const atLeft = await ev(() => Math.abs(document.getElementById('drw-left').getBoundingClientRect().left) < 2);
  await ev(() => window.Corn.closeDrawer(document.getElementById('drw-left'), 'api'));
  await page.waitForTimeout(400);
  const leftClosed = await ev(() => !document.getElementById('drw-left').open);
  await page.click('[data-corn-drawer-open="drw-bottom"]');
  await page.waitForTimeout(650);
  const atBottom = await ev(() => Math.abs(document.getElementById('drw-bottom').getBoundingClientRect().bottom - innerHeight) < 2);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const botClosed = await ev(() => !document.getElementById('drw-bottom').open &&
    document.activeElement.getAttribute('data-corn-drawer-open') === 'drw-bottom');
  report.check('drawer left/bottom sides + Corn.closeDrawer + Esc refocus',
    atLeft && leftClosed && atBottom && botClosed, `${atLeft}/${leftClosed}/${atBottom}/${botClosed}`);
  await ev(() => window.Corn.destroy(document.querySelector('[data-corn-drawer-open="drw-bottom"]')));
  await page.click('[data-corn-drawer-open="drw-bottom"]');
  const drwStopped = await ev(() => !document.getElementById('drw-bottom').open);
  await ev(() => window.Corn.init(document.querySelector('[data-corn-drawer-open="drw-bottom"]')));
  await page.click('[data-corn-drawer-open="drw-bottom"]');
  const drwReinit = await ev(() => document.getElementById('drw-bottom').open);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  report.check('drawer destroy/re-init teardown', drwStopped && drwReinit, `${drwStopped}/${drwReinit}`);

  // 2. popover: open, second-click close, Esc refocus, outside click, edge clamping, teardown
  await go('popover');
  await page.click('[aria-controls="pop-detail"]');
  await page.waitForTimeout(100);
  const p1 = await ev(() => ({
    open: document.getElementById('pop-detail').matches(':popover-open'),
    exp: document.querySelector('[aria-controls="pop-detail"]').getAttribute('aria-expanded'),
    focusIn: document.getElementById('pop-detail').contains(document.activeElement)
  }));
  await page.click('[aria-controls="pop-detail"]');
  await page.waitForTimeout(120);
  const p2 = await ev(() => ({
    closed: !document.getElementById('pop-detail').matches(':popover-open'),
    exp: document.querySelector('[aria-controls="pop-detail"]').getAttribute('aria-expanded')
  }));
  report.check('popover opens + second click closes',
    p1.open && p1.exp === 'true' && p1.focusIn && p2.closed && p2.exp === 'false', JSON.stringify({ p1, p2 }));
  await page.click('[aria-controls="pop-detail"]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const pEsc = await ev(() => !document.getElementById('pop-detail').matches(':popover-open') &&
    document.activeElement.getAttribute('aria-controls') === 'pop-detail');
  await page.click('[aria-controls="pop-detail"]');
  await page.mouse.click(5, 5);
  await page.waitForTimeout(100);
  const pOut = await ev(() => !document.getElementById('pop-detail').matches(':popover-open'));
  report.check('popover Esc refocuses + outside click closes', pEsc && pOut, `${pEsc}/${pOut}`);
  // edge clamping near bottom-right viewport corner + destroy/init teardown
  await ev(() => {
    const wrap = document.querySelector('.corn-popover-wrap');
    document.body.appendChild(wrap);
    wrap.style.cssText = 'position:fixed;bottom:8px;right:8px;left:auto;top:auto;z-index:999';
  });
  await page.click('[aria-controls="pop-detail"]');
  await page.waitForTimeout(150);
  const pEdge = await ev(() => {
    const r = document.getElementById('pop-detail').getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight };
  });
  report.check('popover clamps inside viewport at bottom-right edge',
    pEdge.l >= 7 && pEdge.t >= 7 && pEdge.r <= pEdge.vw - 7 && pEdge.b <= pEdge.vh - 7, JSON.stringify(pEdge));
  await ev(() => window.Corn.destroy(document.querySelector('.corn-popover-wrap')));
  await page.click('[aria-controls="pop-detail"]');
  const stoppedPop = await ev(() => !document.getElementById('pop-detail').matches(':popover-open'));
  await ev(() => window.Corn.init(document.querySelector('.corn-popover-wrap')));
  await page.click('[aria-controls="pop-detail"]');
  const reinitPop = await ev(() => document.getElementById('pop-detail').matches(':popover-open'));
  report.check('popover destroy/re-init teardown', stoppedPop && reinitPop, `${stoppedPop}/${reinitPop}`);

  // 3. button, form, choice, table variants
  await go('button');
  const btnRes = await ev(() => ({
    xsH: document.querySelector('.corn-btn-xs').getBoundingClientRect().height,
    iconSm: document.querySelector('.corn-btn-icon-sm').getBoundingClientRect().height,
    iconXs: document.querySelector('.corn-btn-icon-xs').getBoundingClientRect().height,
    dangerSolidBg: getComputedStyle(document.querySelector('.corn-btn-danger-solid')).backgroundColor,
    iconBusyHidden: getComputedStyle(document.querySelector('.corn-btn-icon[aria-busy="true"] > *')).visibility
  }));
  report.check('button P1 variants (xs, icon sizes, danger-solid, icon busy)',
    btnRes.xsH === 30 && btnRes.iconSm === 34 && btnRes.iconXs === 30 &&
    btnRes.dangerSolidBg !== 'rgba(0, 0, 0, 0)' && btnRes.iconBusyHidden === 'hidden', JSON.stringify(btnRes));

  await go('form');
  await page.focus('#fm-search');
  const formRes = await ev(() => ({
    smH: document.getElementById('fm-search').getBoundingClientRect().height,
    xsH: document.getElementById('fm-filter').getBoundingClientRect().height,
    z: Number(getComputedStyle(document.getElementById('fm-search')).zIndex)
  }));
  report.check('form sm(40)/xs(30) + input-group focus z-index',
    formRes.smH === 40 && formRes.xsH === 30 && formRes.z >= 2, JSON.stringify(formRes));

  await go('choice');
  const choiceInv = await ev(() => {
    const ok = [...document.querySelectorAll('[aria-invalid="true"]')];
    return ok.length >= 3 && ok.every((el) => getComputedStyle(el).borderColor !== getComputedStyle(document.querySelector('.corn-checkbox:not([aria-invalid])')).borderColor);
  });
  report.check('choice aria-invalid red border on checkbox/radio/switch', choiceInv);

  // 4. dialog sizes + long body scroll keeps footer in viewport
  await go('dialog');
  await page.click('[data-corn-dialog-open="dlg-sm"]');
  await page.waitForTimeout(150);
  const smW = await ev(() => document.getElementById('dlg-sm').getBoundingClientRect().width);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  {
    const longBody = '<p>长内容行</p>'.repeat(45);
    const html = `<button id="ol" data-corn-dialog-open="dl">open</button>
<dialog class="corn-dialog corn-dialog-lg" id="dl"><div class="corn-dialog-body">${longBody}</div>
<div class="corn-dialog-foot"><button id="df" data-corn-dialog-close>关闭</button></div></dialog>`;
    const { page: fp } = await openFixture(ctx, base, fixturePage(html));
    await fp.click('#ol');
    await fp.waitForTimeout(200);
    const dLong = await fp.evaluate(() => {
      const b = document.querySelector('#dl .corn-dialog-body');
      const f = document.querySelector('#dl .corn-dialog-foot').getBoundingClientRect();
      return {
        bodyScrolls: b.scrollHeight > b.clientHeight,
        footInView: f.bottom <= innerHeight && f.top >= 0,
        locked: getComputedStyle(document.body).overflow === 'hidden'
      };
    });
    report.check('dialog sm size + long body scrolls while footer stays visible + body lock',
      smW <= 361 && dLong.bodyScrolls && dLong.footInView && dLong.locked, JSON.stringify({ smW, ...dLong }));
    await fp.close();
  }

  // 5. tabs vertical + segmented roving tabindex + narrow horizontal scroll
  await go('tabs');
  await page.focus('[aria-orientation="vertical"] [role="tab"] >> nth=0');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(80);
  const vTab = await ev(() => {
    const list = document.querySelector('[aria-orientation="vertical"]');
    const sel = [...list.querySelectorAll('[role="tab"]')].map((x) => x.getAttribute('aria-selected'));
    return { sel: sel.join(), y: parseFloat(getComputedStyle(list).getPropertyValue('--_y')) };
  });
  report.check('tabs vertical ArrowDown switches + moves --_y indicator',
    vTab.sel === 'false,true,false' && vTab.y > 0, JSON.stringify(vTab));
  await page.focus('[data-corn-segmented] button >> nth=0');
  await page.keyboard.press('ArrowRight');
  const segRove = await ev(() => [...document.querySelectorAll('[data-corn-segmented] button')].map((b) => b.tabIndex).join());
  report.check('segmented roving tabindex', segRove === '-1,0,-1,-1', segRove);
  {
    const html = `<div style="--w:200px" id="narrow-box"><div data-corn-tabs><div class="corn-tabs" role="tablist">
      <button type="button" role="tab" aria-selected="true">东坡七号地块</button>
      <button type="button" role="tab">河湾二号地块</button>
      <button type="button" role="tab">北岭三号地块</button>
      <button type="button" role="tab">南洼一号地块</button>
    </div><div class="corn-tab-panel" role="tabpanel">1</div><div class="corn-tab-panel" role="tabpanel" hidden>2</div>
    <div class="corn-tab-panel" role="tabpanel" hidden>3</div><div class="corn-tab-panel" role="tabpanel" hidden>4</div></div></div>`;
    const { page: fp } = await openFixture(ctx, base, fixturePage(html));
    await fp.setViewportSize({ width: 240, height: 600 });
    const hScroll = await fp.evaluate(() => {
      const list = document.querySelector('.corn-tabs');
      const tops = new Set([...list.querySelectorAll('[role="tab"]')].map((b) => Math.round(b.getBoundingClientRect().top)));
      return { singleRow: tops.size === 1, overflowsX: list.scrollWidth > list.clientWidth };
    });
    report.check('tabs narrow viewport scrolls horizontally on one row',
      hScroll.singleRow && hScroll.overflowsX, JSON.stringify(hScroll));
    await fp.close();
  }

  // 6. menu label, checkbox/radio check state, typeahead
  await go('menu');
  await page.click('[aria-controls="menu-view"]');
  await page.waitForTimeout(80);
  await page.keyboard.press('y');
  const taFocus = await ev(() => document.activeElement.value);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  const chkAfter = await ev(() => document.querySelector('#menu-view [value="yield"]').getAttribute('aria-checked'));
  await page.click('[aria-controls="menu-view"]');
  await page.waitForTimeout(80);
  await page.keyboard.press('c');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  const radAfter = await ev(() => [...document.querySelectorAll('#menu-view [role="menuitemradio"]')]
    .map((r) => r.getAttribute('aria-checked')).join());
  report.check('menu typeahead + checkbox/radio aria-checked toggle',
    taFocus === 'yield' && chkAfter === 'true' && radAfter === 'false,true', `${taFocus}/${chkAfter}/${radAfter}`);

  // 7. table sort/sticky/compact + pure CSS components smoke
  await go('table');
  const tblRes = await ev(() => ({
    sticky: getComputedStyle(document.querySelector('.corn-table-sticky thead th')).position === 'sticky',
    compactPad: parseFloat(getComputedStyle(document.querySelector('.corn-table-compact td')).paddingTop),
    normalPad: parseFloat(getComputedStyle(document.querySelector('.corn-table:not(.corn-table-compact) td')).paddingTop)
  }));
  report.check('table sticky header + compact density',
    tblRes.sticky && tblRes.compactPad < tblRes.normalPad, JSON.stringify(tblRes));

  await page.close();
}
