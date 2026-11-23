// Mobile docs <details> directory nav: collapsed + disclosure on small
// screens, open + hidden summary on desktop, no-JS stays usable.
export async function docsNav({ browser, base, report, errors }) {
  /* === mobile docs directory <details> ===================================== */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('dirnav: ' + e.message));
    await page.goto(base + 'components/button.html');
    await page.waitForTimeout(400);
    const d1 = await page.evaluate(() => {
      const d = document.querySelector('.docs-directory');
      const s = d.querySelector('summary');
      const h1 = document.querySelector('.docs-main h1');
      return { open: d.open, sumH: s.getBoundingClientRect().height,
        noMarker: getComputedStyle(s).listStyleType === 'none' && !!s.querySelector('svg.docs-directory-ic'),
        h1Top: h1.getBoundingClientRect().top,
        wbTop: document.querySelector('[data-wb]').getBoundingClientRect().top };
    });
    report.check('docs dir: collapsed on mobile, custom chevron, content above fold',
      !d1.open && d1.sumH > 0 && d1.noMarker && d1.h1Top < 844 && d1.wbTop < 844, JSON.stringify(d1));
    await page.evaluate(() => document.querySelector('.docs-directory summary').focus());
    await page.keyboard.press('Enter');
    const d2 = await page.evaluate(() => {
      const d = document.querySelector('.docs-directory');
      return { open: d.open,
        linkVisible: d.querySelector('.docs-side a[href$=".html"]').getBoundingClientRect().height > 0 };
    });
    report.check('docs dir: Enter opens usable nav links', d2.open && d2.linkVisible, JSON.stringify(d2));
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    const stillOpen = await page.evaluate(() => document.querySelector('.docs-directory').open);
    report.check('docs dir: user toggle survives resize', stillOpen);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(300);
    const d3 = await page.evaluate(() => {
      const d = document.querySelector('.docs-directory');
      return { open: d.open,
        summaryHidden: d.querySelector('summary').getBoundingClientRect().height === 0,
        linkVisible: d.querySelector('.docs-side a[href$=".html"]').getBoundingClientRect().height > 0 };
    });
    report.check('docs dir: desktop shows nav, hides summary',
      d3.open && d3.summaryHidden && d3.linkVisible, JSON.stringify(d3));
    if (process.env.CORN_SCREENSHOTS === '1') await page.screenshot({ path: '/tmp/corn-dirnav-mobile.png' });
    await ctx.close();
  }
  // no-JS: summary is a real disclosure widget
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(base + 'components/button.html');
    const d = await page.evaluate(() => {
      const el = document.querySelector('.docs-directory');
      return { enhanced: el.classList.contains('is-enhanced'),
        sumH: el.querySelector('summary').getBoundingClientRect().height };
    });
    report.check('docs dir: no-JS summary visible', !d.enhanced && d.sumH > 0, JSON.stringify(d));
    await page.click('.docs-directory summary');
    const opened = await page.evaluate(() => document.querySelector('.docs-directory').open);
    report.check('docs dir: no-JS click opens nav', opened);
    await ctx.close();
  }
  // drawer.html: bottom-half component active highlight visible on desktop & mobile + compact mobile gap
  {
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mp = await mctx.newPage();
    await mp.goto(base + 'components/drawer.html');
    const gapInfo = await mp.evaluate(() => {
      const docs = document.querySelector('.docs');
      const main = document.querySelector('.docs-main');
      return { gap: parseFloat(getComputedStyle(docs).rowGap) || 0, padTop: parseFloat(getComputedStyle(main).paddingTop) };
    });
    await mp.click('.docs-directory summary');
    await mp.waitForTimeout(100);
    const mobVis = await mp.evaluate(() => {
      const side = document.querySelector('.docs-side');
      const cur = side.querySelector('[aria-current="page"]');
      const sr = side.getBoundingClientRect(), cr = cur.getBoundingClientRect();
      return { inView: cr.top >= sr.top - 1 && cr.bottom <= sr.bottom + 1, scrollTop: side.scrollTop };
    });
    report.check('docs dir @390: drawer active link scrolls into view + compact mobile gap',
      mobVis.inView && gapInfo.gap === 0 && gapInfo.padTop <= 24, JSON.stringify({ gapInfo, mobVis }));
    await mctx.close();
  }
}

export async function multiWorkbenches({ browser, base, report, errors, pickSelect }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('wb-multi: ' + e.message));

  await page.goto(base + 'components/tag.html');
  await pickSelect(page, '#wb-dot', 'live');
  await pickSelect(page, '#wb-tone', 'danger');
  const tagRes = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-stage] .corn-tag');
    return el && el.classList.contains('corn-tag-live') && el.classList.contains('corn-tag-danger') &&
      document.querySelector('[data-wb-code]').textContent === el.outerHTML;
  });
  report.check('wb tag: live dot + tone + exact HTML', !!tagRes);

  await page.goto(base + 'components/alert.html');
  await pickSelect(page, '#wb-dismissible', 'yes');
  const alertRes = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-stage] .corn-alert');
    const svg = el && el.querySelector('.corn-alert-icon svg');
    return el && el.hasAttribute('data-corn-dismissible') && !!el.querySelector('[data-corn-dismiss] svg') &&
      !!svg && svg.getAttribute('width') === '15' &&
      document.querySelector('[data-wb-code]').textContent === el.outerHTML;
  });
  report.check('wb alert: 15x15 SVG icon + dismissible hook + exact HTML', !!alertRes);

  await page.goto(base + 'components/progress.html');
  const progRange = await page.evaluate(() => document.getElementById('wb-value').classList.contains('corn-range'));
  await pickSelect(page, '#wb-kind', 'spinner');
  await pickSelect(page, '#wb-size', 'lg');
  const progRes = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-stage] .corn-spinner-lg');
    return !!el && document.querySelector('[data-wb-code]').textContent === el.outerHTML;
  });
  report.check('wb progress: corn-range + spinner mode + exact HTML', progRange && !!progRes);

  await page.goto(base + 'components/card.html');
  await pickSelect(page, '#wb-kind', 'well');
  await pickSelect(page, '#wb-footer', 'yes');
  const cardRes = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-stage] .corn-well');
    return !!el && !!el.querySelector('.corn-card-foot') &&
      document.querySelector('[data-wb-code]').textContent === el.outerHTML;
  });
  report.check('wb card: well variant + footer + exact HTML', !!cardRes);

  await page.goto(base + 'components/badge.html');
  await pickSelect(page, '#wb-tone', 'brand');
  await pickSelect(page, '#wb-mode', 'dot');
  const badgeRes = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-stage] .corn-badge-dot');
    return !!el && el.classList.contains('corn-badge-brand') &&
      document.querySelectorAll('[data-wb-code] .tk-t').length > 0 &&
      document.querySelector('[data-wb-code]').textContent === el.outerHTML;
  });
  report.check('wb badge: tone + dot mode + highlight + exact HTML', !!badgeRes);

  await page.goto(base + 'components/avatar.html');
  await pickSelect(page, '#wb-size', 'lg');
  await pickSelect(page, '#wb-shape', 'square');
  const avatarRes = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-stage] .corn-avatar-lg');
    return !!el && el.classList.contains('corn-avatar-square') &&
      document.querySelectorAll('[data-wb-code] .tk-t').length > 0 &&
      document.querySelector('[data-wb-code]').textContent === el.outerHTML;
  });
  report.check('wb avatar: size + square + highlight + exact HTML', !!avatarRes);
  await ctx.close();
}
