// Theme correctness: light/dark contrast across components, data-corn-theme="auto"
// prefers-color-scheme tracking, and zero-leak brand color overrides (--corn-maize / --corn-husk).
import { contrast, fixturePage, listPages, openFixture } from '../lib.mjs';

function audit(page) {
  return page.evaluate(() => {
    const opaque = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const bg = getComputedStyle(n).backgroundColor;
        const a = bg.match(/[\d.]+/g);
        if (a && (a.length < 4 || Number(a[3]) > 0.95)) return bg;
      }
      return 'rgb(255,255,255)';
    };
    const out = [];
    const nodes = document.querySelectorAll('.specimen-stage *, .corn-dark *');
    nodes.forEach((el) => {
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (!own || !el.getClientRects().length) return;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.6 || cs.color === 'rgba(0, 0, 0, 0)') return;
      if (el.closest('[disabled], :disabled, [aria-disabled="true"], [aria-busy="true"], [role="tooltip"], .corn-code-card')) return;
      out.push({ text: el.textContent.trim().slice(0, 24), fg: cs.color, bg: opaque(el), size: parseFloat(cs.fontSize), bold: Number(cs.fontWeight) >= 700 });
    });
    return out;
  });
}

function toRgbStr(str) {
  const srgb = str.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  return srgb ? `rgb(${srgb.slice(1, 4).map((v) => Number(v) * 255).join(', ')})` : str;
}

function parseRgb(str) {
  const srgb = str.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (srgb) return [srgb[1], srgb[2], srgb[3]].map((v) => Math.round(Number(v) * 255));
  const rgb = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map((v) => Math.round(Number(v)));
  return null;
}

function hasColorNear(str, [tr, tg, tb], tol = 8) {
  const re = /color\(srgb\s+[\d.]+\s+[\d.]+\s+[\d.]+[^)]*\)|rgba?\([^)]+\)/g;
  for (const m of str.match(re) || []) {
    const c = parseRgb(m);
    if (c && Math.abs(c[0] - tr) <= tol && Math.abs(c[1] - tg) <= tol && Math.abs(c[2] - tb) <= tol) return true;
  }
  return false;
}

async function testAutoTheme(browser, base, report) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
    const html = fixturePage('<section class="corn-light" id="nested">浅色局部</section>', { theme: 'auto' });
    const { page, problems } = await openFixture(ctx, base, html);
    const res = await page.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      scheme: getComputedStyle(document.documentElement).colorScheme,
      nestedBg: getComputedStyle(document.getElementById('nested')).backgroundColor,
    }));
    const expectBg = scheme === 'dark' ? 'rgb(27, 30, 26)' : 'rgb(242, 243, 233)';
    report.check(`data-corn-theme="auto" follows OS (${scheme})`,
      res.bg === expectBg && res.scheme.includes(scheme) && problems.length === 0,
      `bg=${res.bg} scheme=${res.scheme} problems=${problems.join('; ')}`);
    if (scheme === 'dark') {
      report.check('nested .corn-light overrides auto-dark', res.nestedBg === 'rgb(242, 243, 233)', `nestedBg=${res.nestedBg}`);
    }
    await ctx.close();
  }
}

async function testBrandRetheme(browser, base, report) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const body = `
    <span class="corn-tag corn-tag-accent" id="t-acc">Accent</span>
    <span class="corn-tag corn-tag-brand" id="t-brand">Brand</span>
    <input class="corn-input" id="inp" type="text" value="ok">
    <div class="corn-card" id="card" style="box-shadow: var(--corn-shadow-card-hover)">Card</div>
    <button class="corn-btn corn-btn-maize" id="btn">Go</button>
  `;
  for (const mode of ['light', 'dark']) {
    const { page, problems } = await openFixture(ctx, base, fixturePage(body, { theme: mode }));
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--corn-maize', '#2563eb');
      document.documentElement.style.setProperty('--corn-husk', '#0f766e');
      document.getElementById('inp').focus();
    });
    await page.waitForTimeout(300);
    const res = await page.evaluate(() => ({
      btnBg: getComputedStyle(document.getElementById('btn')).backgroundColor,
      accSoft: getComputedStyle(document.getElementById('t-acc')).backgroundColor,
      brandSoft: getComputedStyle(document.getElementById('t-brand')).backgroundColor,
      focusShadow: getComputedStyle(document.getElementById('inp')).boxShadow,
      cardShadow: getComputedStyle(document.getElementById('card')).boxShadow,
    }));
    const blue = [37, 99, 235];
    const teal = [15, 118, 110];
    const oldMaize = [242, 200, 75];
    const oldHusk = [77, 104, 71];
    const ok = hasColorNear(res.btnBg, blue)
      && hasColorNear(res.accSoft, blue)
      && hasColorNear(res.brandSoft, teal)
      && hasColorNear(res.focusShadow, blue)
      && hasColorNear(res.cardShadow, blue)
      && !hasColorNear(res.accSoft, oldMaize)
      && !hasColorNear(res.focusShadow, oldMaize)
      && !hasColorNear(res.cardShadow, oldMaize)
      && !hasColorNear(res.brandSoft, oldHusk)
      && problems.length === 0;
    report.check(`brand override --corn-maize/--corn-husk zero leak (${mode})`, ok, JSON.stringify(res));
    await page.close();
  }
  await ctx.close();
}

async function testDarkSurfaceHierarchy(browser, base, report) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const body = `
    <div id="p-sunken" style="background:var(--corn-surface-sunken)">s</div>
    <div id="p-sub" style="background:var(--corn-bg-subtle)">s</div>
    <div id="p-bg" style="background:var(--corn-bg)">s</div>
    <div id="p-surf" style="background:var(--corn-surface)">s</div>
    <div id="p-raised" style="background:var(--corn-surface-raised)">s</div>
    <div id="p-hover" style="background:var(--corn-surface-hover)">s</div>
    <input id="ro-in" class="corn-input" value="ro" readonly>
    <input id="ed-in" class="corn-input" value="ed">
    <div class="corn-tabs" data-corn-segmented role="group" aria-label="m" id="dk-seg">
      <button type="button" aria-pressed="true">A</button><button type="button" aria-pressed="false">B</button>
    </div>
  `;
  const { page, problems } = await openFixture(ctx, base, fixturePage(body, { theme: 'dark' }));
  const res = await page.evaluate(() => {
    const bg = (id) => getComputedStyle(document.getElementById(id)).backgroundColor;
    const seg = document.getElementById('dk-seg');
    return {
      sunken: bg('p-sunken'), sub: bg('p-sub'), bg: bg('p-bg'),
      surf: bg('p-surf'), raised: bg('p-raised'), hover: bg('p-hover'),
      roBg: bg('ro-in'), edBg: bg('ed-in'),
      segTrack: getComputedStyle(seg).backgroundColor,
      segPill: getComputedStyle(seg, '::before').backgroundColor,
    };
  });
  const luma = (s) => {
    const c = parseRgb(s);
    return c ? c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722 : -1;
  };
  const ladder = [res.sunken, res.sub, res.bg, res.surf, res.raised, res.hover].map(luma);
  const monotonic = ladder.every((v, i) => v >= 0 && (i === 0 || v > ladder[i - 1]));
  report.check('dark surface hierarchy: surface-raised !== surface & monotonic ladder',
    res.raised !== res.surf && res.sub !== res.bg && monotonic && problems.length === 0,
    JSON.stringify({ ...res, ladder }));
  report.check('dark surface hierarchy: readonly vs editable input & segmented pill visible',
    res.roBg !== res.edBg && res.segPill !== res.segTrack,
    JSON.stringify({ roBg: res.roBg, edBg: res.edBg, segTrack: res.segTrack, segPill: res.segPill }));
  await ctx.close();
}

export default async function theme({ browser, base, dist, report }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const targets = listPages(dist)
    .filter((p) => p.startsWith('components/') && p !== 'components/index.html')
    .map((p) => p.slice('components/'.length, -'.html'.length));
  report.check('theme discovers all component pages', targets.length >= 25, `found ${targets.length}`);
  for (const mode of ['light', 'dark']) {
    for (const name of targets) {
      await page.goto(`${base}components/${name}.html`);
      await page.evaluate((m) => document.documentElement.setAttribute('data-corn-theme', m), mode);
      await page.evaluate(() => document.querySelectorAll('[data-reveal]').forEach((e) => e.classList.add('is-in')));
      await page.waitForTimeout(350);
      const bad = (await audit(page))
        .map((s) => ({ ...s, ratio: contrast(toRgbStr(s.fg), toRgbStr(s.bg)) }))
        .filter((s) => s.ratio < (s.size >= 24 || (s.size >= 18.66 && s.bold) ? 3 : 4.5));
      report.check(`${name} text contrast (${mode})`, bad.length === 0,
        bad.slice(0, 3).map((b) => `"${b.text}" ${b.ratio.toFixed(2)} ${b.fg} on ${b.bg}`).join('; '));
    }
  }
  await ctx.close();
  await testDarkSurfaceHierarchy(browser, base, report);
  await testAutoTheme(browser, base, report);
  await testBrandRetheme(browser, base, report);
}
