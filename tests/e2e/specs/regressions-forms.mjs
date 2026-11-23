// Regressions for custom [data-corn-select], form controls (.corn-select / .corn-range / .corn-color),
// dark invalid choice contrast & tick centering, and base thin scrollbars.
import { contrast, fixturePage, openFixture } from '../lib.mjs';
import { runtimeRegressions } from './regressions-runtime.mjs';

const SELECT_FIXTURE = `<p id="out-zone">outside</p>
<form id="sf" class="corn-stack corn-narrow">
  <div class="corn-field">
    <label class="corn-label" for="s1" id="l1">作物</label>
    <select id="s1" name="crop" class="corn-select corn-input-sm" data-corn-select aria-describedby="s1-hint">
      <optgroup label="主粮">
        <option value="maize">Alpha 玉米</option><option value="wheat">Beta 小麦</option>
        <option value="soy">Gamma 大豆</option><option value="oats" disabled>Delta 燕麦</option>
      </optgroup>
      <optgroup label="杂粮">
        <option value="millet">Millet 谷子</option><option value="barley">Omega 大麦</option>
      </optgroup>
    </select>
    <p class="corn-hint" id="s1-hint">提示</p>
  </div>
  <label class="corn-field" id="wrap-lbl" for="s2"><span>分组</span>
    <select id="s2" class="corn-select corn-input-xs" data-corn-select>
      <option value="all">全部</option><option value="input">表单</option>
    </select>
  </label>
</form>
<button id="open-dlg" type="button" class="corn-btn" data-corn-dialog-open="sel-dlg">弹窗</button>
<dialog class="corn-dialog" id="sel-dlg">
  <div class="corn-dialog-body">
    <label class="corn-label" for="s-dlg">弹窗选择</label>
    <select id="s-dlg" class="corn-select" data-corn-select>
      <option value="a">甲方案</option><option value="b">乙方案</option>
    </select>
  </div>
  <div class="corn-dialog-foot"><button type="button" class="corn-btn" data-corn-dialog-close="ok">关闭</button></div>
</dialog>`;

export async function formsAndSelectRegressions({ browser, base, report }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const ev = (p, fn, arg) => p.evaluate(fn, arg);

  // 1. Custom Select: progressive enhancement, open/close, keyboard, typeahead,
  //    disabled skip, bidirectional sync, form reset, MutationObserver, dialog top-layer, destroy.
  {
    const { page, problems } = await openFixture(ctx, base, fixturePage(SELECT_FIXTURE));
    await page.waitForTimeout(100);
    const info = await ev(page, () => {
      const s1 = document.getElementById('s1'), wrap = s1.closest('.corn-select-wrap');
      const trig = wrap && wrap.querySelector('.corn-select-trigger');
      const menu = trig && document.getElementById(trig.getAttribute('aria-controls'));
      const trig2 = document.getElementById('s2').closest('.corn-select-wrap').querySelector('.corn-select-trigger');
      return {
        wrapped: !!wrap, nativeCls: s1.classList.contains('corn-select-native'),
        nativeHidden: s1.getAttribute('aria-hidden') === 'true' && s1.getAttribute('tabindex') === '-1',
        role: trig && trig.getAttribute('role'), haspopup: trig && trig.getAttribute('aria-haspopup'),
        expanded: trig && trig.getAttribute('aria-expanded'), sm: trig && trig.classList.contains('corn-input-sm'),
        labelledBy: trig && trig.getAttribute('aria-labelledby'), describedBy: trig && trig.getAttribute('aria-describedby'),
        text: trig && trig.textContent.trim(), menuRole: menu && menu.getAttribute('role'),
        groups: menu ? [...menu.querySelectorAll('.corn-select-group-label')].map((g) => g.textContent) : [],
        s2Label: trig2.getAttribute('aria-label'), s2Xs: trig2.classList.contains('corn-input-xs'),
      };
    });
    report.check('select: progressive enhancement & ARIA contract',
      info.wrapped && info.nativeCls && info.nativeHidden && info.role === 'combobox' &&
      info.haspopup === 'listbox' && info.expanded === 'false' && info.sm && info.labelledBy === 'l1' &&
      info.describedBy === 's1-hint' && info.text === 'Alpha 玉米' && info.menuRole === 'listbox' &&
      info.groups.join(',') === '主粮,杂粮' && info.s2Label === '分组' && info.s2Xs,
      JSON.stringify(info));

    // Label click focuses trigger (both external and wrapping labels)
    await page.click('#l1');
    const lblF1 = await ev(page, () => document.activeElement === document.querySelector('#s1 ~ .corn-select-trigger'));
    await page.click('#wrap-lbl > span');
    const lblF2 = await ev(page, () => document.activeElement === document.querySelector('#s2 ~ .corn-select-trigger'));
    report.check('select: external & wrapping <label> click focuses trigger', lblF1 && lblF2, `${lblF1}/${lblF2}`);

    // Open in top layer with matching min-width, second click closes, outside click closes
    const trig1 = page.locator('#s1 ~ .corn-select-trigger');
    await trig1.click();
    await page.waitForTimeout(260);
    const openState = await ev(page, () => {
      const t = document.querySelector('#s1 ~ .corn-select-trigger');
      const m = document.getElementById(t.getAttribute('aria-controls'));
      return {
        expanded: t.getAttribute('aria-expanded'), popOpen: m.matches(':popover-open'),
        tw: Math.round(t.getBoundingClientRect().width), mw: m.offsetWidth,
        rw: Math.round(m.getBoundingClientRect().width),
      };
    });
    report.check('select: opens in top layer matching trigger width',
      openState.expanded === 'true' && openState.popOpen && openState.mw >= openState.tw - 1 && openState.rw >= openState.tw - 1,
      JSON.stringify(openState));

    await trig1.click();
    const closed2 = await ev(page, () => {
      const t = document.querySelector('#s1 ~ .corn-select-trigger');
      return t.getAttribute('aria-expanded') === 'false' && document.activeElement === t;
    });
    await trig1.click();
    await page.click('#out-zone');
    const closedOut = await ev(page, () =>
      document.querySelector('#s1 ~ .corn-select-trigger').getAttribute('aria-expanded') === 'false');
    report.check('select: second click & outside click close cleanly', closed2 && closedOut, `${closed2}/${closedOut}`);

    // Pointer selection syncs value and dispatches input + change
    await ev(page, () => {
      window.__selEv = { input: 0, change: 0 };
      const s = document.getElementById('s1');
      s.addEventListener('input', () => window.__selEv.input++);
      s.addEventListener('change', () => window.__selEv.change++);
    });
    await trig1.click();
    await page.click('#s1 ~ .corn-select-menu [role="option"]:has-text("Beta 小麦")');
    const picked = await ev(page, () => {
      const s = document.getElementById('s1'), t = document.querySelector('#s1 ~ .corn-select-trigger');
      return { val: s.value, text: t.textContent.trim(), ev: window.__selEv, focused: document.activeElement === t };
    });
    report.check('select: click option syncs value, dispatches input+change & returns focus',
      picked.val === 'wheat' && picked.text === 'Beta 小麦' &&
      picked.ev.input === 1 && picked.ev.change === 1 && picked.focused, JSON.stringify(picked));

    // Keyboard: ArrowDown skips disabled, End/Home/Escape, Space + Typeahead + Enter
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown'); // skips disabled Delta -> Millet
    const afterSkip = await ev(page, () => document.activeElement.textContent.trim());
    await page.keyboard.press('End');
    const atEnd = await ev(page, () => document.activeElement.textContent.trim());
    await page.keyboard.press('Home');
    const atHome = await ev(page, () => document.activeElement.textContent.trim());
    await page.keyboard.press('Escape');
    const afterEsc = await ev(page, () => ({
      val: document.getElementById('s1').value,
      focused: document.activeElement === document.querySelector('#s1 ~ .corn-select-trigger'),
    }));
    await page.keyboard.press('Space');
    await page.keyboard.press('o');
    await page.keyboard.press('Enter');
    const afterType = await ev(page, () => ({
      val: document.getElementById('s1').value,
      text: document.querySelector('#s1 ~ .corn-select-trigger').textContent.trim(),
    }));
    report.check('select: keyboard nav skips disabled, Home/End/Esc & typeahead+Enter',
      afterSkip === 'Millet 谷子' && atEnd === 'Omega 大麦' && atHome === 'Alpha 玉米' &&
      afterEsc.val === 'wheat' && afterEsc.focused && afterType.val === 'barley' && afterType.text === 'Omega 大麦',
      JSON.stringify({ afterSkip, atEnd, atHome, afterEsc, afterType }));

    // External bidirectional sync: corn:sync, change, form.reset(), MutationObserver
    const synced = await ev(page, () => new Promise((resolve) => {
      const s = document.getElementById('s1'), t = document.querySelector('#s1 ~ .corn-select-trigger');
      s.value = 'maize'; s.dispatchEvent(new Event('corn:sync'));
      const afterSync = t.textContent.trim();
      s.value = 'soy'; s.dispatchEvent(new Event('change'));
      const afterChange = t.textContent.trim();
      document.getElementById('sf').reset();
      setTimeout(() => {
        const afterReset = t.textContent.trim();
        const opt = document.createElement('option');
        opt.value = 'rye'; opt.textContent = 'Rye 黑麦';
        s.appendChild(opt);
        s.setAttribute('aria-invalid', 'true');
        setTimeout(() => {
          const menu = document.getElementById(t.getAttribute('aria-controls'));
          resolve({
            afterSync, afterChange, afterReset, invalid: t.getAttribute('aria-invalid'),
            hasRye: [...menu.querySelectorAll('[role="option"]')].some((o) => o.textContent.includes('Rye 黑麦')),
          });
        }, 50);
      }, 50);
    }));
    report.check('select: corn:sync, change, form.reset & MutationObserver sync',
      synced.afterSync === 'Alpha 玉米' && synced.afterChange === 'Gamma 大豆' &&
      synced.afterReset === 'Alpha 玉米' && synced.hasRye && synced.invalid === 'true', JSON.stringify(synced));

    // Inside modal <dialog>: opens in top layer above dialog, Escape keeps dialog open
    await page.click('#open-dlg');
    await page.waitForTimeout(300);
    await page.click('#sel-dlg .corn-select-trigger');
    await page.waitForTimeout(80);
    const inDlg = await ev(page, () => {
      const m = document.querySelector('#sel-dlg .corn-select-menu');
      return { popOpen: m.matches(':popover-open'), h: m.getBoundingClientRect().height, dlgOpen: document.getElementById('sel-dlg').open };
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    const afterDlgEsc = await ev(page, () => ({
      dlgOpen: document.getElementById('sel-dlg').open,
      selOpen: document.querySelector('#sel-dlg .corn-select-menu').matches(':popover-open'),
      focused: document.activeElement === document.querySelector('#sel-dlg .corn-select-trigger'),
    }));
    await page.click('#sel-dlg .corn-select-trigger');
    await page.click('#sel-dlg .corn-select-menu [role="option"]:has-text("乙方案")');
    const dlgVal = await ev(page, () => ({
      val: document.getElementById('s-dlg').value, dlgOpen: document.getElementById('sel-dlg').open,
    }));
    report.check('select inside <dialog>: top-layer open, Esc isolates menu & pick works',
      inDlg.popOpen && inDlg.h > 40 && inDlg.dlgOpen && afterDlgEsc.dlgOpen && !afterDlgEsc.selOpen &&
      afterDlgEsc.focused && dlgVal.val === 'b' && dlgVal.dlgOpen, JSON.stringify({ inDlg, afterDlgEsc, dlgVal }));

    // Corn.destroy restores native <select> and Corn.init re-enhances cleanly
    const destroyed = await ev(page, () => {
      const f = document.getElementById('sf'), s = document.getElementById('s1');
      window.Corn.destroy(f);
      const gone = !f.querySelector('.corn-select-wrap') && !s.classList.contains('corn-select-native') &&
        !s.hasAttribute('tabindex') && !s.hasAttribute('aria-hidden');
      window.Corn.init(f);
      return { gone, back: !!f.querySelector('.corn-select-wrap .corn-select-trigger') };
    });
    report.check('select: Corn.destroy restores original <select> & re-init works',
      destroyed.gone && destroyed.back && problems.length === 0, JSON.stringify({ ...destroyed, problems }));
    await page.close();
  }

  // 2. Dark & light invalid checked choice contrast >= 4.5 + checkbox tick centering
  for (const mode of ['light', 'dark']) {
    const body = `<input id="cb" type="checkbox" class="corn-checkbox" checked aria-invalid="true">
      <input id="rb" type="radio" class="corn-radio" checked aria-invalid="true">
      <input id="sw" type="checkbox" role="switch" class="corn-switch" checked aria-invalid="true">`;
    const { page } = await openFixture(ctx, base, fixturePage(body, { theme: mode }));
    const res = await ev(page, () => {
      const cb = document.getElementById('cb'), rb = document.getElementById('rb'), sw = document.getElementById('sw');
      const a = getComputedStyle(cb, '::after');
      return {
        cbBg: getComputedStyle(cb).backgroundColor, cbMark: a.borderRightColor, cbLeft: a.left, cbTop: a.top,
        rbBg: getComputedStyle(rb).backgroundColor, rbMark: getComputedStyle(rb, '::after').backgroundColor,
        swBg: getComputedStyle(sw).backgroundColor, swMark: getComputedStyle(sw, '::after').backgroundColor,
      };
    });
    const rCb = contrast(res.cbMark, res.cbBg), rRb = contrast(res.rbMark, res.rbBg), rSw = contrast(res.swMark, res.swBg);
    report.check(`invalid checked choice contrast >= 4.5 & tick centered (${mode})`,
      rCb >= 4.5 && rRb >= 4.5 && rSw >= 4.5 && res.cbLeft === '5px' && res.cbTop === '1.5px',
      `cb=${rCb.toFixed(2)} rb=${rRb.toFixed(2)} sw=${rSw.toFixed(2)} pos=${res.cbLeft},${res.cbTop}`);
    await page.close();
  }

  // 3. Pure CSS .corn-select chevron, .corn-range, .corn-color, .corn-input-group soft btn, .corn-light scrollbar
  {
    const body = `<select id="ps-md" class="corn-select"><option>A</option></select>
      <select id="ps-sm" class="corn-select corn-input-sm"><option>B</option></select>
      <select id="ps-xs" class="corn-select corn-input-xs"><option>C</option></select>
      <input id="rng" class="corn-range" type="range" value="50">
      <input id="clr" class="corn-color" type="color" value="#f2c84b">
      <div class="corn-input-group"><input class="corn-input corn-input-xs" type="text">
        <button id="grp-soft" type="button" class="corn-btn corn-btn-soft corn-btn-xs">筛选</button></div>
      <div id="lt-island" class="corn-light">x</div>`;
    const { page } = await openFixture(ctx, base, fixturePage(body, { theme: 'dark' }));
    await page.focus('#rng');
    const r = await ev(page, () => ({
      mdBg: getComputedStyle(document.getElementById('ps-md')).backgroundImage,
      heights: ['ps-md', 'ps-sm', 'ps-xs'].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().height)),
      rngOutline: getComputedStyle(document.getElementById('rng')).outlineStyle,
      softBorder: getComputedStyle(document.getElementById('grp-soft')).borderTopColor,
      ltScrollW: getComputedStyle(document.getElementById('lt-island')).scrollbarWidth,
      ltScrollC: getComputedStyle(document.getElementById('lt-island')).scrollbarColor,
      docScrollW: getComputedStyle(document.documentElement).scrollbarWidth,
    }));
    report.check('form polish: SVG select, range focus, input-group soft border & scrollbar',
      !r.mdBg.includes('linear-gradient') && r.heights.join(',') === '44,40,30' &&
      r.rngOutline === 'none' && r.softBorder !== 'rgba(0, 0, 0, 0)' &&
      r.ltScrollC !== 'auto' && (r.ltScrollW === 'thin' || r.docScrollW === 'none'), JSON.stringify(r));
    await page.close();
  }
  await ctx.close();
  await runtimeRegressions({ browser, base, report });
}
