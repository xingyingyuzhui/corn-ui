// Every built page: loads clean (no console errors/warnings, no 4xx, no failed
// requests), no horizontal overflow at mobile & desktop widths, every code
// trigger points at templates that exist, and mobile nav shows all 5 links.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { listPages, openTracked } from '../lib.mjs';

export default async function pages({ browser, base, dist, report }) {
  const list = listPages(dist);
  const tokens = JSON.parse(readFileSync(resolve(dist, '../packages/tokens/tokens.json'), 'utf8'));
  const expectedColors = Object.keys(tokens.color).length;
  report.note(`${list.length} pages`);
  for (const width of [320, 390, 1280, 1440]) {
    const height = width < 720 ? 844 : 900;
    const ctx = await browser.newContext({ viewport: { width, height } });
    for (const path of list) {
      const { page, problems } = await openTracked(ctx, base + path);
      await page.waitForTimeout(100);
      const info = await page.evaluate((vw) => {
        const de = document.documentElement;
        const missing = [];
        document.querySelectorAll('.code-trigger').forEach((t) => {
          for (const key of ['codeHtml', 'codeCss', 'codeJs', 'codeDeps']) {
            const id = t.dataset[key];
            if (id && !(document.getElementById(id) instanceof HTMLTemplateElement)) missing.push(id);
          }
        });
        const navLinks = [...document.querySelectorAll('.site-links a')];
        const navVis = navLinks.filter((a) => {
          const r = a.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= vw + 1;
        }).length;
        const togglesOk = [...document.querySelectorAll('.site-toggle')].every((b) => {
          const r = b.getBoundingClientRect();
          return r.width >= 32 && r.height >= 32;
        });
        const tocLinks = [...document.querySelectorAll('.doc-toc a[href^="#"]')];
        const tocOk = tocLinks.length > 0 && tocLinks.every((a) =>
          !!document.getElementById(a.getAttribute('href').slice(1)));
        return {
          overflow: de.scrollWidth - de.clientWidth,
          missing,
          navVis,
          navTotal: navLinks.length,
          togglesOk,
          bodyStyles: document.body.querySelectorAll('link[rel="stylesheet"]').length,
          specimens: document.querySelectorAll('.specimen').length,
          apiChips: document.querySelectorAll('#api .doc-api-chip').length,
          tocOk,
          leftover: /\{\{[>@]?\s*[\w-]/.test(document.body.innerHTML.replace(/<template[\s\S]*?<\/template>/g, '')),
          charset: document.characterSet
        };
      }, width);
      report.check(`${path}@${width} clean`, problems.length === 0, problems.join(' | '));
      report.check(`${path}@${width} no overflow`, info.overflow <= 0, `${info.overflow}px`);
      if (width === 390 && path === 'index.html') {
        report.check('nav @390: all primary links visible + toggles ≥32px',
          info.navVis === info.navTotal && info.navTotal === 5 && info.togglesOk,
          `${info.navVis}/${info.navTotal} toggles=${info.togglesOk}`);
      }
      if (width === 1280) {
        report.check(`${path} no body stylesheets`, info.bodyStyles === 0, `${info.bodyStyles}`);
        report.check(`${path} templates exist`, info.missing.length === 0, info.missing.join(','));
        report.check(`${path} no template markers`, !info.leftover);
        report.check(`${path} utf-8`, info.charset === 'UTF-8', info.charset);
        if (path.startsWith('components/') && path !== 'components/index.html') {
          report.check(`${path} has specimens + API table + TOC`,
            info.specimens > 0 && info.apiChips > 0 && info.tocOk,
            `spec=${info.specimens} api=${info.apiChips} toc=${info.tocOk}`);
        }
      }
      await page.close();
    }
    await ctx.close();
  }

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const tops = ['index.html', 'foundations/colors.html', 'foundations/typography.html',
    'foundations/motion.html', 'components/index.html', 'patterns.html'];
  for (const path of tops) {
    const page = await ctx.newPage();
    await page.goto(base + path);
    const r = await page.evaluate(() => {
      const t = document.querySelector('.site-hero-title, .doc-head h1, .hero-copy h1');
      return {
        bars: document.querySelectorAll('.site-progress').length,
        label: t && t.getAttribute('aria-label'),
        text: t && t.textContent
      };
    });
    report.check(`${path}: one progress bar`, r.bars === 1, `${r.bars}`);
    report.check(`${path}: split title label = text`, r.label === r.text, JSON.stringify(r));
    await page.close();
  }
  const cp = await ctx.newPage();
  await cp.goto(base + 'foundations/colors.html');
  const palette = await cp.evaluate(() => ({
    count: document.querySelectorAll('.cob-k[data-copy]').length,
    hasAlertText: !!document.querySelector('.cob-k[data-copy="var(--corn-alert-text)"]')
  }));
  report.check('colors: palette cob covers all color tokens (incl. alert-text)',
    palette.count === expectedColors && palette.hasAlertText,
    `${palette.count} vs ${expectedColors}`);
  await cp.close();
  const ip = await ctx.newPage();
  await ip.goto(base + 'components/index.html');
  const compCob = await ip.evaluate(() => {
    const kernels = [...document.querySelectorAll('.site-hero .cob-k')].filter((a) => a.getAttribute('href'));
    const labels = kernels.map((a) => a.textContent.trim());
    return {
      count: kernels.length,
      cards: document.querySelectorAll('.comp-card[data-component]').length,
      uniqueLabels: new Set(labels).size
    };
  });
  report.check('components: cob matches card count with unique labels',
    compCob.count === compCob.cards && compCob.count >= 18 && compCob.uniqueLabels === compCob.count,
    JSON.stringify(compCob));
  await ip.close();

  // On-demand head CSS, drawer sidebar active-link visibility, specimen box-shadow transition
  const dp = await ctx.newPage();
  await dp.goto(base + 'components/drawer.html');
  const drawerCheck = await dp.evaluate(() => {
    const side = document.querySelector('.docs-side');
    const cur = side?.querySelector('[aria-current="page"]');
    const sr = side?.getBoundingClientRect();
    const cr = cur?.getBoundingClientRect();
    const css = [...document.head.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href'));
    const sp = document.querySelector('.specimen');
    return {
      inView: !!cr && !!sr && cr.top >= sr.top - 1 && cr.bottom <= sr.bottom + 1,
      headOnly: !css.some((h) => /foundations|motion-gallery|workbench/.test(h)),
      shadowTrans: !!sp && getComputedStyle(sp).transitionProperty.includes('box-shadow')
    };
  });
  report.check('drawer @1280: active sidebar item visible + on-demand CSS + specimen shadow transition',
    drawerCheck.inView && drawerCheck.headOnly && drawerCheck.shadowTrans, JSON.stringify(drawerCheck));
  await dp.close();
  await ctx.close();
}
