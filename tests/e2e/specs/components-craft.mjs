// Visual craft & micro-interaction regressions (#43 items 10, 11, 13-15, 19, 21-22, #62 items 3, 6, 7, 9, 11).
import { contrast } from '../lib.mjs';

export async function componentsCraft({ browser, ctx, base, report }) {
  const page = await ctx.newPage();
  const go = (name) => page.goto(`${base}components/${name}.html`);
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // 1. Tabs underline indicator not clipped + no trailing margin on last item
  await go('tabs');
  const tabsRes = await ev(() => {
    const h = document.querySelector('.corn-tabs-line:not([aria-orientation="vertical"])');
    const v = document.querySelector('.corn-tabs-line[aria-orientation="vertical"]');
    const hb = getComputedStyle(h, '::before');
    const vb = getComputedStyle(v, '::before');
    const last = h.querySelector('button:last-child');
    return {
      hBottom: hb.bottom, hZ: Number(hb.zIndex), hHeight: hb.height,
      vRight: vb.right, vZ: Number(vb.zIndex), vWidth: vb.width,
      lastMr: getComputedStyle(last).marginRight
    };
  });
  report.check('craft: tabs underline bottom:0/right:0 + z-index:2 + last-child margin-right:0',
    tabsRes.hBottom === '0px' && tabsRes.hZ >= 2 && tabsRes.hHeight === '2px' &&
    tabsRes.vRight === '0px' && tabsRes.vZ >= 2 && tabsRes.vWidth === '2px' &&
    tabsRes.lastMr === '0px', JSON.stringify(tabsRes));

  // 2. Accordion summary radius, inset focus offset & body top padding
  await go('accordion');
  await page.keyboard.press('Tab');
  await page.locator('.corn-accordion > summary').first().focus();
  const accRes = await ev(() => {
    const sum = document.querySelector('.corn-accordion > summary');
    const body = document.querySelector('.corn-accordion-body');
    const sc = getComputedStyle(sum);
    return {
      radius: parseFloat(sc.borderTopLeftRadius),
      outlineOffset: sc.outlineOffset,
      focusVisible: sum.matches(':focus-visible'),
      bodyPt: parseFloat(getComputedStyle(body).paddingTop)
    };
  });
  report.check('craft: accordion summary border-radius + inset focus ring + body padding-top',
    accRes.radius >= 2 && accRes.focusVisible && accRes.outlineOffset === '-2px' && accRes.bodyPt >= 4,
    JSON.stringify(accRes));

  // 3. Stat cards align vertically regardless of sparkline + bad trend sparkline uses danger color
  await go('stat');
  const statRes = await ev(() => {
    const cards = [...document.querySelectorAll('.corn-stat')];
    const tops = cards.map((c) => Math.round(c.querySelector('.corn-stat-value').getBoundingClientRect().top));
    const goodSpark = getComputedStyle(cards[0].querySelector('.corn-stat-spark')).color;
    const badSpark = getComputedStyle(cards[1].querySelector('.corn-stat-spark')).color;
    return {
      align: getComputedStyle(cards[0]).alignContent,
      tops,
      aligned: tops.length === 3 && Math.abs(tops[0] - tops[2]) <= 1 && Math.abs(tops[0] - tops[1]) <= 1,
      sparkDistinct: goodSpark !== badSpark, goodSpark, badSpark
    };
  });
  report.check('craft: stat cards align-content:start + bad trend sparkline danger color',
    statRes.align === 'start' && statRes.aligned && statRes.sparkDistinct, JSON.stringify(statRes));

  // 4. Avatar stacked group uses opaque tinted backgrounds (no bleed-through)
  await go('avatar');
  const avRes = await ev(() => {
    const isOpaque = (el) => {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg.startsWith('color(')) return !bg.includes('/') || /\/\s*1\s*\)$/.test(bg);
      return (bg.startsWith('rgb(') && !bg.includes('/')) || (bg.startsWith('rgba(') && bg.endsWith(', 1)'));
    };
    const b = document.querySelector('.specimen .corn-avatar-group .corn-avatar-brand');
    const a = document.querySelector('.specimen .corn-avatar-group .corn-avatar-accent');
    return {
      brandBg: getComputedStyle(b).backgroundColor,
      accentBg: getComputedStyle(a).backgroundColor,
      opaque: isOpaque(b) && isOpaque(a)
    };
  });
  report.check('craft: avatar brand/accent backgrounds are opaque in stacked group',
    avRes.opaque, JSON.stringify(avRes));

  // 5. Button soft visible border + surface actions unified 40px height & SVG alert icon
  await go('button');
  const softBd = await ev(() => {
    const cs = getComputedStyle(document.querySelector('.corn-btn-soft'));
    return { w: cs.borderTopWidth, c: cs.borderTopColor };
  });
  await go('surface');
  const surfRes = await ev(() => {
    const btns = [...document.querySelectorAll('.corn-block .corn-cluster button')];
    const hs = btns.map((b) => Math.round(b.getBoundingClientRect().height));
    const alertSvg = !!document.querySelector('.corn-block .corn-alert-icon svg');
    return { hs, uniform: hs.length >= 6 && hs.every((h) => h === 40), alertSvg };
  });
  report.check('craft: btn-soft visible border + surface action row unified 40px + SVG alert icon',
    softBd.w === '1px' && softBd.c !== 'rgba(0, 0, 0, 0)' && surfRes.uniform && surfRes.alertSvg,
    JSON.stringify({ softBd, surfRes }));

  // 6. Crisp inline SVG icons in drawer, toast, alert; geometric menu indicators & table sort mask
  await go('drawer');
  const drwIcons = await ev(() => {
    const btns = [...document.querySelectorAll('.corn-drawer .corn-btn-icon[data-corn-drawer-close]')];
    return {
      count: btns.length,
      allSvg: btns.length >= 4 && btns.every((b) => b.querySelector('svg[width="14"][height="14"]') && !b.textContent.trim())
    };
  });
  await go('toast');
  await page.click('[data-toast-title="已保存"]');
  await page.waitForTimeout(120);
  const toastClose = await ev(() => {
    const btn = document.querySelector('.corn-toast-close');
    const cs = getComputedStyle(btn);
    return {
      display: cs.display, pad: cs.paddingTop,
      svg: !!btn.querySelector('svg[width="12"][height="12"]'), text: btn.textContent.trim()
    };
  });
  await go('alert');
  const alertIcons = await ev(() => {
    const icons = [...document.querySelectorAll('.specimen .corn-alert-icon')];
    const close = document.querySelector('.specimen .corn-alert-close');
    return {
      count: icons.length,
      allSvg: icons.length === 5 && icons.every((i) => i.querySelector('svg[width="15"][height="15"]') && !i.textContent.trim()),
      closeSvg: !!close.querySelector('svg[width="12"][height="12"]') && !close.textContent.trim()
    };
  });
  report.check('craft: drawer, toast, and alert use inline SVGs with centered close buttons',
    drwIcons.allSvg && toastClose.display === 'grid' && toastClose.pad === '0px' &&
    toastClose.svg && !toastClose.text && alertIcons.allSvg && alertIcons.closeSvg,
    JSON.stringify({ drwIcons, toastClose, alertIcons }));

  await go('menu');
  await page.click('[aria-controls="menu-view"]');
  await page.waitForTimeout(100);
  const menuCraft = await ev(() => {
    const triggers = [...document.querySelectorAll('[data-corn-menu]')];
    const svgs = triggers.every((t) => t.querySelector('svg.corn-menu-caret[width="12"][height="12"]') && !t.textContent.includes('▾'));
    const chk = document.querySelector('#menu-view [role="menuitemcheckbox"][aria-checked="true"]');
    const rad = document.querySelector('#menu-view [role="menuitemradio"][aria-checked="true"]');
    const chkBefore = getComputedStyle(chk, '::before').content;
    const chkAfter = getComputedStyle(chk, '::after');
    const radBefore = getComputedStyle(rad, '::before');
    const radAfter = getComputedStyle(rad, '::after');
    return {
      svgs,
      chkNoChar: chkBefore === '""',
      chkTick: parseFloat(chkAfter.borderRightWidth) > 0 && parseFloat(chkAfter.borderBottomWidth) > 0,
      radSolid: radBefore.boxShadow === 'none' && parseFloat(radAfter.width) >= 5 && radAfter.backgroundColor !== 'rgba(0, 0, 0, 0)'
    };
  });
  report.check('craft: menu SVG caret + geometric checkbox tick + solid/dot radio',
    menuCraft.svgs && menuCraft.chkNoChar && menuCraft.chkTick && menuCraft.radSolid,
    JSON.stringify(menuCraft));

  await go('table');
  const tblCraft = await ev(() => {
    const noneAfter = getComputedStyle(document.querySelector('.corn-table th:not([aria-sort]) .corn-table-sort'), '::after');
    const desc = document.querySelector('.corn-table-sticky th[aria-sort="descending"]');
    const descAfter = getComputedStyle(desc.querySelector('button'), '::after');
    const descCs = getComputedStyle(desc);
    const mask = (cs) => cs.maskImage || cs.webkitMaskImage || '';
    return {
      noUnicode: noneAfter.content === '""' && descAfter.content === '""',
      hasMask: mask(noneAfter).includes('data:image/svg+xml') && mask(descAfter).includes('data:image/svg+xml'),
      stickySingleLine: descCs.borderBottomWidth === '0px' && descCs.boxShadow.includes('-2px')
    };
  });
  report.check('craft: table SVG-mask sort indicators + single-line sticky sorted header',
    tblCraft.noUnicode && tblCraft.hasMask && tblCraft.stickySingleLine, JSON.stringify(tblCraft));

  const table = page.locator('#field-data table');
  const sort = table.getByRole('button', { name: '湿度' });
  const readings = table.locator('tbody tr td:nth-child(4)');
  await sort.focus();
  await page.keyboard.press('Enter');
  report.check('table: keyboard sorts numeric readings, missing last',
    (await readings.allTextContents()).join() === '19%,24%,31%,—' &&
    await sort.evaluate(button => button === document.activeElement && button.parentElement.ariaSort === 'ascending'));
  await sort.click();
  report.check('table: descending readings, only one active header',
    (await readings.allTextContents()).join() === '31%,24%,19%,—' && await table.locator('th[aria-sort]').count() === 1);
  await page.selectOption('#field-state', 'empty');
  report.check('table: empty preview replaces data', await page.locator('#field-empty').isVisible() && !(await table.isVisible()));
  await page.selectOption('#field-state', 'error');
  await page.click('#field-retry');
  report.check('table: retry restores the records and keyboard focus', await table.isVisible() &&
    await page.locator('#field-data').evaluate(el => document.activeElement === el));

  // 7. Dark code card forces dark color-scheme and bright accent focus ring on light pages
  await go('code');
  const codeCraft = await ev(() => {
    const card = document.querySelector('.corn-code-card');
    const copy = card.querySelector('.corn-code-copy');
    const cs = getComputedStyle(card);
    return {
      scheme: cs.colorScheme,
      focus: cs.getPropertyValue('--corn-focus').trim(),
      accent: cs.getPropertyValue('--corn-accent').trim(),
      copyFocus: getComputedStyle(copy).getPropertyValue('--corn-focus').trim()
    };
  });
  report.check('craft: dark code card sets color-scheme:dark and --corn-focus:var(--corn-accent)',
    codeCraft.scheme === 'dark' && codeCraft.focus === codeCraft.accent && codeCraft.copyFocus === codeCraft.accent,
    JSON.stringify(codeCraft));

  // 8. Dialog mobile 375px width matches 100vw - 32px (343px) + overscroll-behavior:contain
  const mCtx = await browser.newContext({ viewport: { width: 375, height: 700 } });
  const mPage = await mCtx.newPage();
  await mPage.goto(`${base}components/dialog.html`);
  await mPage.click('[data-corn-dialog-open="dlg-lg"]');
  await mPage.waitForTimeout(200);
  const dlgMobile = await mPage.evaluate(() => {
    const d = document.getElementById('dlg-lg');
    const r = d.getBoundingClientRect();
    const bcs = getComputedStyle(d.querySelector('.corn-dialog-body'));
    return { w: Math.round(r.width), overscroll: bcs.overscrollBehaviorY || bcs.overscrollBehavior };
  });
  report.check('craft: dialog mobile 375px width is 343px (no UA clamp) + body overscroll contain',
    Math.abs(dlgMobile.w - 343) <= 1 && dlgMobile.overscroll === 'contain', JSON.stringify(dlgMobile));
  await mCtx.close();

  // 9. Multi-column .corn-field alignment (align-content:start) + .corn-split flex-wrap:wrap
  const wCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const wPage = await wCtx.newPage();
  await wPage.goto(`${base}components/select.html`);
  const fldRes = await wPage.evaluate(() => {
    const grid = document.querySelectorAll('.specimen .corn-grid')[1] || document.querySelector('.specimen .corn-grid');
    const trigs = [...grid.querySelectorAll('.corn-select-trigger')];
    const tops = trigs.map((t) => Math.round(t.getBoundingClientRect().top));
    const align = getComputedStyle(grid.querySelector('.corn-field')).alignContent;
    return { align, tops, aligned: tops.length === 4 && Math.max(...tops) - Math.min(...tops) <= 1 };
  });
  await wCtx.close();
  await page.goto(`${base}patterns.html`);
  const splitWrap = await ev(() => getComputedStyle(document.querySelector('.corn-split')).flexWrap);
  report.check('craft: .corn-field aligns multi-col triggers & .corn-split wraps',
    fldRes.align === 'start' && fldRes.aligned && splitWrap === 'wrap', JSON.stringify({ fldRes, splitWrap }));

  // 10. Drawer 390px leaves 32px clickable backdrop + dark .corn-avatar-brand + dark nested .corn-dark.corn-block
  const dCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const dPage = await dCtx.newPage();
  await dPage.goto(`${base}components/drawer.html`);
  await dPage.click('[data-corn-drawer-open="drw-right"]');
  await dPage.waitForTimeout(250);
  const drwW = await dPage.evaluate(() => Math.round(document.getElementById('drw-right').getBoundingClientRect().width));
  await dPage.keyboard.press('Escape');
  await dPage.waitForTimeout(350);
  await dPage.click('[data-corn-drawer-open="drw-bottom"]');
  await dPage.waitForTimeout(250);
  const botPb = await dPage.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#drw-bottom .corn-drawer-foot')).paddingBottom));
  report.check('craft: drawer 390px leaves 32px backdrop (358px) + bottom foot safe padding',
    Math.abs(drwW - 358) <= 1 && botPb >= 20, `w=${drwW} pb=${botPb}`);
  await dCtx.close();

  await go('avatar');
  await ev(() => document.documentElement.setAttribute('data-corn-theme', 'dark'));
  const avDark = await ev(() => {
    const b = document.querySelector('.specimen .corn-avatar-brand');
    const cs = getComputedStyle(b);
    return { bg: cs.backgroundColor, fg: cs.color, bd: cs.borderTopColor, bw: cs.borderTopWidth, pageBg: getComputedStyle(document.body).backgroundColor };
  });
  await go('select');
  await ev(() => document.documentElement.setAttribute('data-corn-theme', 'dark'));
  const blkDark = await ev(() => {
    const blk = document.querySelector('.corn-dark.corn-block');
    const cs = getComputedStyle(blk);
    return { bw: cs.borderTopWidth, bc: cs.borderTopColor };
  });
  const avRatio = contrast(avDark.fg, avDark.bg);
  report.check('craft: dark avatar-brand visible + AA contrast & nested dark block bordered',
    avDark.bg !== avDark.pageBg && avDark.bw === '1px' && avDark.bd !== 'rgba(0, 0, 0, 0)' && avRatio >= 4.5 &&
    blkDark.bw === '1px' && blkDark.bc !== 'rgba(0, 0, 0, 0)', JSON.stringify({ avDark, avRatio, blkDark }));

  await page.close();
}
