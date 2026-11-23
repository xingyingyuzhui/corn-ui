// Extended UX regressions: multi-component Playground, directory mode/class/URL
// persistence, component cob status, colors contrast table, Theme Studio & light-stage contrast.
import { contrast } from '../lib.mjs';

// Forward-compatible select helper: drives both native <select> and
// [data-corn-select] enhanced comboboxes (.corn-select-native has pointer-events:none).
export async function pickSelect(page, selector, value) {
  await page.locator(selector).selectOption(value, { force: true });
}

function isLightRgb(str) {
  const m = (str || '').match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/);
  return !!m && Number(m[1]) >= 220 && Number(m[2]) >= 220 && Number(m[3]) >= 220;
}

function isDarkRgb(str) {
  const m = (str || '').match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/);
  return !!m && Number(m[1]) <= 50 && Number(m[2]) <= 55 && Number(m[3]) <= 50;
}

export async function uxExtras({ browser, base, report, errors }) {
  /* === button link/icon modes + highlight + dark/light stage toggle ========= */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('wb-extra: ' + e.message));
    await page.goto(base + 'components/button.html');
    const hasHl = await page.evaluate(() =>
      document.querySelectorAll('[data-wb-code] .tk-t').length > 0);
    await pickSelect(page, '#wb-as', 'link');
    await pickSelect(page, '#wb-state', 'disabled');
    const linkBtn = await page.evaluate(() => {
      const a = document.querySelector('[data-wb-stage] a.corn-btn');
      return a ? { href: a.getAttribute('href'), dis: a.getAttribute('aria-disabled'),
        code: document.querySelector('[data-wb-code]').textContent } : null;
    });
    await pickSelect(page, '#wb-as', 'button');
    await pickSelect(page, '#wb-state', 'normal');
    await pickSelect(page, '#wb-icon', 'only');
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

    // Global dark mode + explicit light stage toggle yields real light paper RGB
    await page.evaluate(() => document.documentElement.setAttribute('data-corn-theme', 'dark'));
    await page.waitForTimeout(350);
    const wbDarkBg = await page.evaluate(() => getComputedStyle(document.querySelector('[data-wb-stage]')).backgroundColor);
    await page.click('[data-wb-surface] [data-surface="light"]');
    await page.waitForTimeout(350);
    const wbLight = await page.evaluate(() => {
      const st = document.querySelector('[data-wb-stage]');
      const sel = document.getElementById('wb-variant');
      return {
        bg: getComputedStyle(st).backgroundColor,
        lightCls: st.classList.contains('corn-light'),
        darkCls: st.classList.contains('corn-dark'),
        dogfood: sel.classList.contains('corn-select') && sel.hasAttribute('data-corn-select') &&
          document.getElementById('wb-label').classList.contains('corn-input') &&
          document.querySelector('[data-wb-surface]').classList.contains('corn-tabs')
      };
    });
    report.check('wb: global dark -> light stage stays real light paper + dogfoods controls',
      isDarkRgb(wbDarkBg) && isLightRgb(wbLight.bg) && wbLight.lightCls && !wbLight.darkCls && wbLight.dogfood,
      JSON.stringify({ wbDarkBg, wbLight }));
    await ctx.close();
  }

  /* === multi-component Playgrounds: tag, alert, progress, card ============== */
  {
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

  /* === component directory: CSS/JS mode, class search, URL persistence ====== */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('dir-ux: ' + e.message));
    await page.goto(base + 'components/index.html');

    const dirDogfood = await page.evaluate(() => ({
      input: document.getElementById('comp-filter-q').classList.contains('corn-input'),
      select: document.getElementById('comp-filter-group').classList.contains('corn-select') &&
        document.getElementById('comp-filter-group').hasAttribute('data-corn-select'),
      tabs: document.querySelector('.comp-filter-modes').classList.contains('corn-tabs') &&
        document.querySelector('.comp-filter-modes').hasAttribute('data-corn-segmented')
    }));
    report.check('dir: filter dogfoods corn-input, corn-select, corn-tabs',
      dirDogfood.input && dirDogfood.select && dirDogfood.tabs, JSON.stringify(dirDogfood));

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

    // Theme Studio live customization + contrast + CSS copy + dogfooding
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
        badges: document.querySelectorAll('[data-ts-contrast] .corn-tag').length,
        dogfood: document.getElementById('ts-maize').classList.contains('corn-color') &&
          document.getElementById('ts-maize-hex').classList.contains('corn-input') &&
          document.getElementById('ts-radius').classList.contains('corn-range') &&
          document.querySelector('[data-ts-surface-group]').classList.contains('corn-tabs'),
        code: document.querySelector('[data-ts-code]').textContent,
        copied: window.__tsCopied
      };
    });
    report.check('theme-studio: live vars, corn-tag contrast readout, CSS copy',
      ts.maize === '#e5a93c' && ts.husk === '#2f5d50' && ts.radius === '10px' &&
      ts.badges === 3 && ts.dogfood && ts.code.includes('--corn-maize: #e5a93c') &&
      ts.code.includes('--corn-radius-md: 10px') && ts.copied === ts.code,
      JSON.stringify({ maize: ts.maize, husk: ts.husk, radius: ts.radius, badges: ts.badges, dogfood: ts.dogfood }));

    // Global dark mode -> Theme Studio light preview stays true light paper with readable brand tag
    await page.evaluate(() => document.documentElement.setAttribute('data-corn-theme', 'dark'));
    await page.waitForTimeout(350);
    await page.click('[data-ts-surface="dark"]');
    await page.waitForTimeout(350);
    const tsDarkBg = await page.evaluate(() => getComputedStyle(document.querySelector('[data-ts-preview]')).backgroundColor);
    await page.click('[data-ts-surface="light"]');
    await page.waitForTimeout(350);
    const tsLight = await page.evaluate(() => {
      const pv = document.querySelector('[data-ts-preview]');
      const tag = pv.querySelector('.corn-tag-brand');
      return {
        bg: getComputedStyle(pv).backgroundColor,
        tagFg: getComputedStyle(tag).color,
        lightCls: pv.classList.contains('corn-light'),
        darkCls: pv.classList.contains('corn-dark')
      };
    });
    report.check('theme-studio: global dark -> light preview stays light paper + contrast ≥ 4.5',
      isDarkRgb(tsDarkBg) && isLightRgb(tsLight.bg) && tsLight.lightCls && !tsLight.darkCls &&
      contrast(tsLight.tagFg, tsLight.bg) >= 4.5,
      JSON.stringify({ tsDarkBg, tsLight, ratio: contrast(tsLight.tagFg, tsLight.bg).toFixed(2) }));
    await ctx.close();
  }
}
