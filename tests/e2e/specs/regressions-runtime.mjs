// Runtime regressions for second-round review (#60/#61/#62):
// disabled select zero-ghosting, modal close race / nesting / backdrop guard,
// unified Corn._overlays LIFO + focusin + dialog portals, code/stat/reveal/i18n,
// and status semantic tones (success/warning/info).
import { contrast, fixturePage, openFixture } from '../lib.mjs';

function blendOver(fgStr, bgStr) {
  const parse = (s) => {
    const n = (s.match(/[\d.]+/g) || []).map(Number);
    return s.startsWith('color(') ? [n[0] * 255, n[1] * 255, n[2] * 255, n.length >= 4 ? n[3] : 1] : [n[0], n[1], n[2], n.length >= 4 ? n[3] : 1];
  };
  const f = parse(fgStr), b = parse(bgStr), a = f[3];
  const ch = [0, 1, 2].map((i) => Math.round(f[i] * a + b[i] * (1 - a)));
  return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`;
}

export async function runtimeRegressions({ browser, base, report }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const ev = (p, fn, arg) => p.evaluate(fn, arg);

  // 1. Disabled custom Select: zero ghosting in both light & dark themes
  for (const theme of ['light', 'dark']) {
    const page = await ctx.newPage();
    await page.goto(`${base}components/select.html`);
    await ev(page, (t) => document.documentElement.setAttribute('data-corn-theme', t), theme);
    const res = await ev(page, () => {
      const s = document.getElementById('sel-disabled');
      const trig = s.closest('.corn-select-wrap').querySelector('.corn-select-trigger');
      const sc = getComputedStyle(s);
      return { op: sc.opacity, pe: sc.pointerEvents, dis: trig.disabled, h: Math.round(trig.getBoundingClientRect().height) };
    });
    report.check(`disabled custom select zero ghosting (${theme})`,
      res.op === '0' && res.pe === 'none' && res.dis && res.h === 40, JSON.stringify(res));
    await page.close();
  }

  // 2. Modal fast reopen race, nested dialog close bubbling, backdrop click with open child overlay
  {
    const body = `<button id="o-race" data-corn-dialog-open="d-race">open</button>
<dialog id="d-race" class="corn-dialog"><form method="dialog"><button id="race-sub" type="submit">ok</button></form></dialog>
<button id="o-nest" data-corn-dialog-open="d-outer">outer</button>
<dialog id="d-outer" class="corn-dialog"><div class="corn-dialog-body">
  <button id="o-inner" data-corn-dialog-open="d-inner">inner</button>
  <dialog id="d-inner" class="corn-dialog"><div class="corn-dialog-foot"><button id="c-inner" data-corn-dialog-close="in">关内</button></div></dialog>
</div></dialog>
<button id="o-bd" data-corn-dialog-open="d-bd">bd</button>
<dialog id="d-bd" class="corn-dialog" data-backdrop-close><div class="corn-dialog-body">
  <select id="bd-sel" class="corn-select" data-corn-select><option value="1">一</option><option value="2">二</option></select>
</div></dialog>`;
    const { page, problems } = await openFixture(ctx, base, fixturePage(body));
    await page.click('#o-race');
    await page.waitForTimeout(80);
    const race = await ev(page, () => {
      const d = document.getElementById('d-race');
      window.Corn.closeDialog(d, 'anim');
      d.querySelector('#race-sub').click();
      d.showModal();
      return { openNow: d.open, closingNow: d.hasAttribute('data-closing') };
    });
    await page.waitForTimeout(800);
    const after700 = await ev(page, () => {
      const d = document.getElementById('d-race'), ok = d.open && !d.hasAttribute('data-closing');
      d.close(); return ok;
    });
    report.check('modal: fast reopen clears data-closing & ignores stale 700ms timer',
      race.openNow && !race.closingNow && after700, JSON.stringify({ race, after700 }));

    await page.click('#o-nest'); await page.waitForTimeout(80);
    await page.click('#o-inner'); await page.waitForTimeout(80);
    await page.click('#c-inner'); await page.waitForTimeout(350);
    const nest = await ev(page, () => {
      const out = document.getElementById('d-outer'), inn = document.getElementById('d-inner');
      const r = { outerOpen: out.open, innerOpen: inn.open }; out.close(); return r;
    });
    report.check('modal: nested close button does not bubble to outer dialog',
      nest.outerOpen && !nest.innerOpen, JSON.stringify(nest));

    await page.click('#o-bd'); await page.waitForTimeout(100);
    await page.click('#d-bd .corn-select-trigger'); await page.waitForTimeout(80);
    await page.mouse.click(10, 10); await page.waitForTimeout(250);
    const bd1 = await ev(page, () => ({
      dlgOpen: document.getElementById('d-bd').open,
      selOpen: document.querySelector('#d-bd .corn-select-menu').matches(':popover-open')
    }));
    await page.mouse.click(10, 10); await page.waitForTimeout(350);
    const bd2 = await ev(page, () => document.getElementById('d-bd').open);
    report.check('modal: backdrop click dismisses open overlay before closing dialog',
      bd1.dlgOpen && !bd1.selOpen && !bd2 && problems.length === 0, JSON.stringify({ bd1, bd2, problems }));
    await page.close();
  }

  // 3. Corn._overlays: Popover+Select LIFO Esc, Popover focusin & sibling Menu, Portal inside modal <dialog>
  {
    const body = `<button id="ext-btn" type="button" class="corn-btn">外部焦点</button>
<div class="corn-popover-wrap">
  <button id="pop-btn" type="button" class="corn-btn" data-corn-popover="pop-card" aria-controls="pop-card">打开浮层</button>
  <div id="pop-card" class="corn-popover">
    <select id="pop-sel" class="corn-select" data-corn-select><option value="a">甲</option><option value="b">乙</option></select>
  </div>
</div>
<div class="corn-menu-wrap">
  <button id="sib-menu-btn" type="button" class="corn-btn" data-corn-menu aria-controls="sib-menu">菜单</button>
  <div id="sib-menu" class="corn-menu" role="menu"><button type="button" role="menuitem" value="x">项X</button></div>
</div>
<button id="o-pdlg" data-corn-dialog-open="d-portal">门户弹窗</button>
<dialog id="d-portal" class="corn-dialog"><div class="corn-dialog-body">
  <button id="pp-btn" type="button" class="corn-btn" data-corn-popover="portal-pop" aria-controls="portal-pop">门户浮层</button>
  <button id="pm-btn" type="button" class="corn-btn" data-corn-menu aria-controls="portal-menu">门户菜单</button>
</div></dialog>
<div id="portal-pop" class="corn-popover"><button id="pp-act" type="button" class="corn-btn">内按钮</button></div>
<div id="portal-menu" class="corn-menu" role="menu"><button id="pm-item" type="button" role="menuitem" value="picked">选此项</button></div>`;
    const { page, problems } = await openFixture(ctx, base, fixturePage(body));
    await page.click('#pop-btn');
    await page.waitForTimeout(80);
    await page.click('#pop-card .corn-select-trigger');
    await page.waitForTimeout(80);
    const depth2 = await ev(page, () => window.Corn._overlays.length);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    const afterEsc1 = await ev(page, () => ({
      len: window.Corn._overlays.length,
      popOpen: document.getElementById('pop-card').matches(':popover-open'),
      selOpen: document.querySelector('#pop-card .corn-select-menu').matches(':popover-open')
    }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    const afterEsc2 = await ev(page, () => ({
      len: window.Corn._overlays.length,
      popOpen: document.getElementById('pop-card').matches(':popover-open'),
      refocus: document.activeElement === document.getElementById('pop-btn')
    }));
    report.check('overlays: Popover+Select LIFO Esc closes Select first then Popover',
      depth2 === 2 && afterEsc1.len === 1 && afterEsc1.popOpen && !afterEsc1.selOpen &&
      afterEsc2.len === 0 && !afterEsc2.popOpen && afterEsc2.refocus,
      JSON.stringify({ depth2, afterEsc1, afterEsc2 }));

    // Popover focusin outside closes; sibling Menu closes Popover
    await page.click('#pop-btn');
    await page.focus('#ext-btn');
    await page.waitForTimeout(60);
    const focusClosed = await ev(page, () => !document.getElementById('pop-card').matches(':popover-open'));
    await page.click('#pop-btn');
    await page.click('#sib-menu-btn');
    await page.waitForTimeout(60);
    const sibState = await ev(page, () => ({
      popOpen: document.getElementById('pop-card').matches(':popover-open'),
      menuOpen: document.getElementById('sib-menu').matches(':popover-open')
    }));
    await page.keyboard.press('Escape');
    const sibAfterEsc = await ev(page, () => !document.getElementById('sib-menu').matches(':popover-open'));
    report.check('overlays: Popover focusin auto-close & sibling Menu exclusion',
      focusClosed && !sibState.popOpen && sibState.menuOpen && sibAfterEsc,
      JSON.stringify({ focusClosed, sibState, sibAfterEsc }));

    // Portal Popover & Portal Menu triggered inside modal <dialog> stay interactive & restore on close
    await page.click('#o-pdlg');
    await page.waitForTimeout(80);
    await ev(page, () => {
      window.__ppHit = 0; window.__pmVal = '';
      document.getElementById('pp-act').addEventListener('click', () => { window.__ppHit++; });
      document.getElementById('portal-menu').addEventListener('corn:select', (e) => { window.__pmVal = e.detail.value; });
    });
    await page.click('#pp-btn');
    await page.waitForTimeout(80);
    const ppOpen = await ev(page, () => {
      const p = document.getElementById('portal-pop'), d = document.getElementById('d-portal');
      return { open: p.matches(':popover-open'), inDlg: d.contains(p), focused: p.contains(document.activeElement) };
    });
    await page.click('#pp-act');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    const ppRestored = await ev(page, () => ({
      hit: window.__ppHit, dlgOpen: document.getElementById('d-portal').open,
      backInBody: document.getElementById('portal-pop').parentNode === document.body
    }));
    await page.click('#pm-btn');
    await page.waitForTimeout(80);
    const pmOpen = await ev(page, () => {
      const m = document.getElementById('portal-menu'), d = document.getElementById('d-portal');
      return { open: m.matches(':popover-open'), inDlg: d.contains(m), focused: m.contains(document.activeElement) };
    });
    await page.click('#pm-item');
    await page.waitForTimeout(80);
    const pmRestored = await ev(page, () => ({
      val: window.__pmVal, backInBody: document.getElementById('portal-menu').parentNode === document.body,
      dlgOpen: document.getElementById('d-portal').open
    }));
    report.check('overlays: portal Popover/Menu inside modal <dialog> stay interactive & restore DOM',
      ppOpen.open && ppOpen.inDlg && ppOpen.focused && ppRestored.hit === 1 && ppRestored.dlgOpen && ppRestored.backInBody &&
      pmOpen.open && pmOpen.inDlg && pmOpen.focused && pmRestored.val === 'picked' && pmRestored.backInBody &&
      pmRestored.dlgOpen && problems.length === 0,
      JSON.stringify({ ppOpen, ppRestored, pmOpen, pmRestored, problems }));
    await page.close();
  }

  // 4. Code icon preservation + destroy, Stat bad decimals + locale + destroy, Reveal teardown, invalid replay target, Corn.config
  {
    const body = `<pre id="src-code">hello-corn</pre>
<button id="cp-svg" type="button" class="corn-btn" data-corn-copy="#src-code"><svg width="12" height="12"><path d="M1 1h10"/></svg><span>复制</span></button>
<button id="cp-ov" type="button" class="corn-btn" data-corn-copy="#src-code" data-corn-copied="Done!">Copy</button>
<div id="st-card" class="corn-stat"><span id="st-bad" class="corn-stat-value" data-corn-count="1234.5" data-decimals="abc">1234.5</span></div>
<div id="st-neg-card" class="corn-stat"><span id="st-neg" class="corn-stat-value" data-corn-count="99.5" data-decimals="-3">99.5</span></div>
<div id="st-de-card" class="corn-stat"><span id="st-de" class="corn-stat-value" data-corn-count="1234.5" data-decimals="1">1234.5</span></div>
<button id="bad-replay" type="button" data-corn-replay="corn-pop-in" data-corn-target="[bad">replay</button>
<div style="height:2000px"></div>
<div id="rev-far" data-corn-reveal>far</div>`;
    const { page, problems } = await openFixture(ctx, base, fixturePage(body));
    await ev(page, () => {
      window.Corn.copyText = () => Promise.resolve(true);
      const stCard = document.getElementById('st-de-card');
      window.Corn.destroy(stCard);
      window.Corn.config({ locale: 'de-DE', i18n: { copied: 'Copied!' } });
      window.Corn.init(stCard);
    });
    await page.waitForTimeout(80);
    await page.click('#cp-svg');
    await page.waitForTimeout(50);
    const cpMid = await ev(page, () => {
      const b = document.getElementById('cp-svg');
      const mid = { hasSvg: !!b.querySelector('svg'), state: b.getAttribute('data-state'), text: b.textContent.trim() };
      window.Corn.destroy(b);
      return { mid, after: { hasSvg: !!b.querySelector('svg'), state: b.getAttribute('data-state'), text: b.textContent.trim() } };
    });
    await page.click('#cp-ov');
    await page.waitForTimeout(50);
    const cpOvText = await ev(page, () => document.getElementById('cp-ov').textContent.trim());
    await page.click('#bad-replay');
    const misc = await ev(page, () => {
      const stCard = document.getElementById('st-de-card'), stDe = document.getElementById('st-de');
      window.Corn.destroy(stCard);
      const rev = document.getElementById('rev-far');
      const hadRev = rev.classList.contains('corn-reveal');
      window.Corn.destroy(rev);
      return {
        stNoCount: !stCard.classList.contains('is-counting'),
        stDeText: stDe.textContent.trim(),
        hadRev, revGone: !rev.classList.contains('corn-reveal'),
        revOp: getComputedStyle(rev).opacity,
        cfgLoc: window.Corn.config().locale
      };
    });
    report.check('code/stat/reveal/config: SVG preserved, bad decimals safe, i18n & clean destroy',
      cpMid.mid.hasSvg && cpMid.mid.state === 'ok' && cpMid.mid.text === 'Copied!' &&
      cpMid.after.hasSvg && cpMid.after.state === null && cpMid.after.text === '复制' &&
      cpOvText === 'Done!' && misc.stNoCount && misc.stDeText === '1.234,5' &&
      misc.hadRev && misc.revGone && misc.revOp === '1' && misc.cfgLoc === 'de-DE' && problems.length === 0,
      JSON.stringify({ cpMid, cpOvText, misc, problems }));
    await page.close();
  }

  // 5. Status semantic tones (success/warning/info) in Toast, Alert, Tag, Badge across light & dark
  for (const theme of ['light', 'dark']) {
    const tones = ['success', 'warning', 'info'];
    const body = tones.map((t) =>
      `<div id="al-${t}" class="corn-alert corn-alert-${t}"><span class="corn-alert-icon">!</span><p class="corn-alert-title">${t}</p></div>` +
      `<span id="tg-${t}" class="corn-tag corn-tag-${t}">${t}</span>` +
      `<span id="bd-${t}" class="corn-badge corn-badge-${t}">9</span>`
    ).join('');
    const { page } = await openFixture(ctx, base, fixturePage(body, { theme }));
    const res = await ev(page, (list) => {
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const neutral = getComputedStyle(window.Corn.toast({ title: 'n', duration: 0 }).element).borderLeftColor;
      return {
        bodyBg, neutral,
        items: list.map((t) => {
          const to = window.Corn.toast({ title: t, tone: t, duration: 0 }).element;
          const al = document.getElementById('al-' + t), tg = document.getElementById('tg-' + t), bd = document.getElementById('bd-' + t);
          return {
            t, toastBd: getComputedStyle(to).borderLeftColor,
            alIcon: getComputedStyle(al.querySelector('.corn-alert-icon')).color, alBg: getComputedStyle(al).backgroundColor,
            tgFg: getComputedStyle(tg).color, tgBg: getComputedStyle(tg).backgroundColor,
            bdFg: getComputedStyle(bd).color, bdBg: getComputedStyle(bd).backgroundColor
          };
        })
      };
    }, tones);
    const ok = res.items.every((x) => {
      const cTg = contrast(x.tgFg, blendOver(x.tgBg, res.bodyBg));
      const cBd = contrast(x.bdFg, x.bdBg);
      const cAl = contrast(x.alIcon, blendOver(x.alBg, res.bodyBg));
      return x.toastBd !== res.neutral && cTg >= 4.5 && cBd >= 4.5 && cAl >= 3;
    });
    report.check(`status tones (success/warning/info) styled & high contrast (${theme})`, ok, JSON.stringify(res));
    await page.close();
  }
  await ctx.close();
}
