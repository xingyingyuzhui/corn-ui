// Extended UX regressions: multi-component Playground, directory mode/class/URL
// persistence, component cob status, colors contrast table, Theme Studio & light-stage contrast.
import { contrast, openFixture, fixturePage } from '../lib.mjs';
import { multiWorkbenches } from './workbench-docs.mjs';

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
    await pickSelect(page, '#wb-variant', 'danger-solid');
    await pickSelect(page, '#wb-size', 'xs');
    const extraBtn = await page.evaluate(() => {
      const b = document.querySelector('[data-wb-stage] button');
      return { cls: b?.className || '', code: document.querySelector('[data-wb-code]').textContent };
    });
    await page.evaluate(() => {
      let destroys = 0, renders = 0;
      const orig = window.Corn.destroy;
      window.Corn.destroy = (r) => { destroys++; return orig(r); };
      new MutationObserver(() => { renders++; }).observe(document.querySelector('[data-wb-stage]'), { childList: true });
      window.__wbStats = () => ({ destroys, renders });
    });
    await pickSelect(page, '#wb-size', 'default');
    const wbStats = await page.evaluate(() => window.__wbStats());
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
    report.check('wb button: highlight + danger-solid/xs + single render + destroy + link + icon + dark stage',
      hasHl && !!linkBtn && linkBtn.dis === 'true' && linkBtn.code.includes('<a ') &&
      extraBtn.cls === 'corn-btn corn-btn-danger-solid corn-btn-xs' &&
      wbStats.destroys === 1 && wbStats.renders === 1 &&
      !!iconBtn && iconBtn.hasSvg && iconBtn.aria === '保存设置' &&
      stageDark.cls && stageDark.pressed === 'true',
      JSON.stringify({ hasHl, extraBtn: extraBtn.cls, wbStats, iconBtn: !!iconBtn, stageDark }));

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
  await multiWorkbenches({ browser, base, report, errors, pickSelect });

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

    // Component cob hover/focus updates status hint + search aliases (skeleton/spinner/divider)
    await page.locator('.cob-components .cob-k-label').first().focus();
    const hint = await page.textContent('.site-hero-art .cob-status');
    report.check('dir: component cob focus shows full title hint', /components\//.test(hint), hint);
    await page.goto(base + 'components/index.html');
    const aliasHits = [];
    for (const [kw, exp] of [['skeleton', 'progress'], ['spinner', 'progress'], ['divider', 'surface']]) {
      await page.fill('#comp-filter-q', kw);
      const vis = await page.evaluate(() => [...document.querySelectorAll('.comp-card:not([hidden])')].map((c) => c.dataset.component));
      aliasHits.push(vis.includes(exp));
    }
    report.check('dir: skeleton/spinner/divider search aliases match progress & surface',
      aliasHits.every(Boolean), JSON.stringify(aliasHits));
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

    // Global dark mode -> Theme Studio dark contrast + light preview + pasted CSS dark-mode safety
    await page.evaluate(() => document.documentElement.setAttribute('data-corn-theme', 'dark'));
    await page.waitForTimeout(350);
    await page.click('[data-ts-surface="dark"]');
    await page.waitForTimeout(350);
    const tsDark = await page.evaluate(() => ({
      bg: getComputedStyle(document.querySelector('[data-ts-preview]')).backgroundColor,
      contrastText: document.querySelector('[data-ts-contrast]').textContent
    }));
    await page.click('[data-ts-surface="light"]');
    await page.waitForTimeout(350);
    const tsLight = await page.evaluate(() => {
      const pv = document.querySelector('[data-ts-preview]');
      return { bg: getComputedStyle(pv).backgroundColor, tagFg: getComputedStyle(pv.querySelector('.corn-tag-brand')).color,
        lightCls: pv.classList.contains('corn-light'), darkCls: pv.classList.contains('corn-dark') };
    });
    report.check('theme-studio: dark contrast uses dark bg + light preview stays light ≥4.5',
      isDarkRgb(tsDark.bg) && tsDark.contrastText.includes('深底') && !tsDark.contrastText.includes('浅底') &&
      isLightRgb(tsLight.bg) && tsLight.lightCls && !tsLight.darkCls && contrast(tsLight.tagFg, tsLight.bg) >= 4.5,
      JSON.stringify({ tsDark, tsLight }));
    // Paste exported CSS into dark fixture: dark --corn-brand-text contrast stays ≥4.5
    const fxHtml = fixturePage(`<style>${ts.code}</style><span class="corn-tag corn-tag-brand">运行中</span>`, { theme: 'dark' });
    const { page: fx, problems: fxErrs } = await openFixture(ctx, base, fxHtml);
    const pastedDark = await fx.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      fg: getComputedStyle(document.querySelector('.corn-tag-brand')).color,
      hasBrandTextOverride: document.querySelector('style').textContent.includes('--corn-brand-text')
    }));
    report.check('theme-studio: exported CSS keeps dark-mode brand-text contrast ≥4.5',
      fxErrs.length === 0 && !pastedDark.hasBrandTextOverride && isDarkRgb(pastedDark.bg) &&
      contrast(pastedDark.fg, pastedDark.bg) >= 4.5,
      JSON.stringify({ ...pastedDark, ratio: contrast(pastedDark.fg, pastedDark.bg).toFixed(2) }));
    await ctx.close();
  }
}
