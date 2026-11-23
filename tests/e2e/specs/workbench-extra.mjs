// Extended UX regressions: multi-component Playground, directory mode/class/URL
// persistence, component cob status, colors contrast table & Theme Studio.
export async function uxExtras({ browser, base, report, errors }) {
  /* === button link/icon modes + highlight + dark stage toggle =============== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('wb-extra: ' + e.message));
    await page.goto(base + 'components/button.html');
    const hasHl = await page.evaluate(() =>
      document.querySelectorAll('[data-wb-code] .tk-t').length > 0);
    await page.selectOption('#wb-as', 'link');
    await page.selectOption('#wb-state', 'disabled');
    const linkBtn = await page.evaluate(() => {
      const a = document.querySelector('[data-wb-stage] a.corn-btn');
      return a ? { href: a.getAttribute('href'), dis: a.getAttribute('aria-disabled'),
        code: document.querySelector('[data-wb-code]').textContent } : null;
    });
    await page.selectOption('#wb-as', 'button');
    await page.selectOption('#wb-state', 'normal');
    await page.selectOption('#wb-icon', 'only');
    const iconBtn = await page.evaluate(() => {
      const b = document.querySelector('[data-wb-stage] button.corn-btn-icon');
      return b ? { aria: b.getAttribute('aria-label'), hasSvg: !!b.querySelector('svg'),
        code: document.querySelector('[data-wb-code]').textContent } : null;
    });
    await page.click('[data-wb-surface] [data-surface="dark"]');
    const stageDark = await page.evaluate(() => ({
      cls: document.querySelector('[data-wb-stage]').classList.contains('corn-dark'),
      pressed: document.querySelector('[data-wb-surface] [data-surface="dark"]').getAttribute('aria-pressed')
    }));
    report.check('wb button: syntax highlight + <a> link + icon-only + dark stage',
      hasHl && !!linkBtn && linkBtn.dis === 'true' && linkBtn.code.includes('<a ') &&
      !!iconBtn && iconBtn.hasSvg && iconBtn.aria === '保存设置' &&
      stageDark.cls && stageDark.pressed === 'true',
      JSON.stringify({ hasHl, linkBtn: !!linkBtn, iconBtn: !!iconBtn, stageDark }));
    await ctx.close();
  }

  /* === multi-component Playgrounds: tag, alert, progress, card ============== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('wb-multi: ' + e.message));

    await page.goto(base + 'components/tag.html');
    await page.selectOption('#wb-dot', 'live');
    await page.selectOption('#wb-tone', 'danger');
    const tagRes = await page.evaluate(() => {
      const el = document.querySelector('[data-wb-stage] .corn-tag');
      return el && el.classList.contains('corn-tag-live') && el.classList.contains('corn-tag-danger') &&
        document.querySelector('[data-wb-code]').textContent === el.outerHTML;
    });
    report.check('wb tag: live dot + tone + exact HTML', !!tagRes);

    await page.goto(base + 'components/alert.html');
    await page.selectOption('#wb-dismissible', 'yes');
    const alertRes = await page.evaluate(() => {
      const el = document.querySelector('[data-wb-stage] .corn-alert');
      return el && el.hasAttribute('data-corn-dismissible') && !!el.querySelector('[data-corn-dismiss]') &&
        document.querySelector('[data-wb-code]').textContent === el.outerHTML;
    });
    report.check('wb alert: dismissible hook + exact HTML', !!alertRes);

    await page.goto(base + 'components/progress.html');
    await page.selectOption('#wb-kind', 'spinner');
    await page.selectOption('#wb-size', 'lg');
    const progRes = await page.evaluate(() => {
      const el = document.querySelector('[data-wb-stage] .corn-spinner-lg');
      return !!el && document.querySelector('[data-wb-code]').textContent === el.outerHTML;
    });
    report.check('wb progress: spinner mode + exact HTML', !!progRes);

    await page.goto(base + 'components/card.html');
    await page.selectOption('#wb-kind', 'well');
    await page.selectOption('#wb-footer', 'yes');
    const cardRes = await page.evaluate(() => {
      const el = document.querySelector('[data-wb-stage] .corn-well');
      return !!el && !!el.querySelector('.corn-card-foot') &&
        document.querySelector('[data-wb-code]').textContent === el.outerHTML;
    });
    report.check('wb card: well variant + footer + exact HTML', !!cardRes);

    await page.goto(base + 'components/badge.html');
    await page.selectOption('#wb-tone', 'brand');
    await page.selectOption('#wb-mode', 'dot');
    const badgeRes = await page.evaluate(() => {
      const el = document.querySelector('[data-wb-stage] .corn-badge-dot');
      return !!el && el.classList.contains('corn-badge-brand') &&
        document.querySelectorAll('[data-wb-code] .tk-t').length > 0 &&
        document.querySelector('[data-wb-code]').textContent === el.outerHTML;
    });
    report.check('wb badge: tone + dot mode + highlight + exact HTML', !!badgeRes);

    await page.goto(base + 'components/avatar.html');
    await page.selectOption('#wb-size', 'lg');
    await page.selectOption('#wb-shape', 'square');
    const avatarRes = await page.evaluate(() => {
      const el = document.querySelector('[data-wb-stage] .corn-avatar-lg');
      return !!el && el.classList.contains('corn-avatar-square') &&
        document.querySelectorAll('[data-wb-code] .tk-t').length > 0 &&
        document.querySelector('[data-wb-code]').textContent === el.outerHTML;
    });
    report.check('wb avatar: size + square + highlight + exact HTML', !!avatarRes);
    await ctx.close();
  }

  /* === component directory: CSS/JS mode, class search, URL persistence ====== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('dir-ux: ' + e.message));
    await page.goto(base + 'components/index.html');

    await page.click('[data-comp-mode="js"]');
    await page.waitForTimeout(80);
    const jsOnly = await page.evaluate(() => {
      const vis = [...document.querySelectorAll('.comp-card:not([hidden])')];
      return { n: vis.length, allJs: vis.every((c) => c.dataset.mode === 'js'), search: location.search };
    });
    report.check('dir: JS mode filter + URL ?mode=js',
      jsOnly.n > 0 && jsOnly.allJs && jsOnly.search.includes('mode=js'), JSON.stringify(jsOnly));

    await page.click('[data-comp-mode="css"]');
    await page.fill('#comp-filter-q', 'corn-well');
    await page.waitForTimeout(80);
    const byCls = await page.evaluate(() => ({
      names: [...document.querySelectorAll('.comp-card:not([hidden])')].map((c) => c.dataset.component),
      search: location.search
    }));
    report.check('dir: class keyword search + URL query write',
      byCls.names.includes('card') && byCls.search.includes('q=corn-well') && byCls.search.includes('mode=css'),
      JSON.stringify(byCls));

    // Direct load with URL query hydrates controls and filtered grid
    await page.goto(base + 'components/index.html?q=corn-btn&group=action&mode=css');
    await page.waitForTimeout(80);
    const hydrated = await page.evaluate(() => ({
      q: document.getElementById('comp-filter-q').value,
      group: document.getElementById('comp-filter-group').value,
      modePressed: document.querySelector('[data-comp-mode="css"]').getAttribute('aria-pressed'),
      names: [...document.querySelectorAll('.comp-card:not([hidden])')].map((c) => c.dataset.component)
    }));
    report.check('dir: URL query hydrates filter state',
      hydrated.q === 'corn-btn' && hydrated.group === 'action' && hydrated.modePressed === 'true' &&
      hydrated.names.join(',') === 'button', JSON.stringify(hydrated));

    // Component cob hover/focus updates status hint
    await page.locator('.cob-components .cob-k-label').first().focus();
    const hint = await page.textContent('.site-hero-art .cob-status');
    report.check('dir: component cob focus shows full title hint', /components\//.test(hint), hint);
    await ctx.close();
  }

  /* === colors page: semantic copy + contrast + mobile targets + Theme Studio */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('colors-ux: ' + e.message));
    await page.goto(base + 'foundations/colors.html');
    const mobileColors = await page.evaluate(() => {
      const k = document.querySelector('.cob-k[data-copy]').getBoundingClientRect();
      const sw = document.querySelector('.swatch-copy').getBoundingClientRect();
      const ratios = [...document.querySelectorAll('.theme-table .theme-ratio')].map((e) => e.textContent);
      const copies = document.querySelectorAll('.theme-table .theme-copy[data-copy]').length;
      return { kw: k.width, kh: k.height, swh: sw.height, ratios: ratios.length,
        ratioFmt: ratios.every((r) => /^\d+\.\d:1$/.test(r)), copies };
    });
    report.check('colors @390: touch targets + semantic copy + WCAG ratios',
      mobileColors.kw >= 24 && mobileColors.kh >= 30 && mobileColors.swh >= 40 &&
      mobileColors.copies >= 15 && mobileColors.ratios >= 30 && mobileColors.ratioFmt,
      JSON.stringify(mobileColors));

    // Theme Studio live customization + contrast + CSS copy
    await page.fill('#ts-maize-hex', '#e5a93c');
    await page.locator('#ts-maize-hex').dispatchEvent('change');
    await page.fill('#ts-husk-hex', '#2f5d50');
    await page.locator('#ts-husk-hex').dispatchEvent('change');
    await page.evaluate(() => {
      const r = document.getElementById('ts-radius');
      r.value = '10';
      r.dispatchEvent(new Event('input', { bubbles: true }));
      window.__tsCopied = '';
      window.CornDemo.copy = (t) => { window.__tsCopied = t; return Promise.resolve(true); };
    });
    await page.click('[data-ts-copy]');
    await page.waitForTimeout(80);
    const ts = await page.evaluate(() => {
      const pv = document.querySelector('[data-ts-preview]');
      return {
        maize: pv.style.getPropertyValue('--corn-maize').trim(),
        husk: pv.style.getPropertyValue('--corn-husk').trim(),
        radius: pv.style.getPropertyValue('--corn-radius-md').trim(),
        badges: document.querySelectorAll('[data-ts-contrast] .ts-badge').length,
        code: document.querySelector('[data-ts-code]').textContent,
        copied: window.__tsCopied
      };
    });
    report.check('theme-studio: live vars, contrast readout, CSS copy',
      ts.maize === '#e5a93c' && ts.husk === '#2f5d50' && ts.radius === '10px' &&
      ts.badges === 3 && ts.code.includes('--corn-maize: #e5a93c') &&
      ts.code.includes('--corn-radius-md: 10px') && ts.copied === ts.code,
      JSON.stringify({ maize: ts.maize, husk: ts.husk, radius: ts.radius, badges: ts.badges }));
    await ctx.close();
  }
}
