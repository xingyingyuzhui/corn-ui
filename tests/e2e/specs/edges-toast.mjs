// Toast lifetime boundary cases: JS clock across pref flips, hover/focus
// pause and manual close. Split from edges.mjs for the file-size budget.
export async function toastEdges({ browser, base, report, errors }) {
  async function toastCase(setup) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('toast: ' + e.message));
    await page.goto(base + 'components/toast.html');
    await setup(page);
    return { ctx, page };
  }
  // normal → reduce mid-life: still expires on the original deadline
  {
    const { ctx, page } = await toastCase(async (page) => {
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-corn-motion', 'full');
        window.__t = window.Corn.toast({ title: 'toast clock', duration: 1500 });
      });
      await page.waitForTimeout(300);
      await page.evaluate(() => document.documentElement.setAttribute('data-corn-motion', 'reduce'));
    });
    await page.waitForTimeout(2000);
    const gone = await page.evaluate(() => !window.__t.element.isConnected);
    report.check('toast: normal→reduce still expires', gone);
    await ctx.close();
  }
  // reduce → normal: same deadline holds
  {
    const { ctx, page } = await toastCase(async (page) => {
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-corn-motion', 'reduce');
        window.__t = window.Corn.toast({ title: 'toast clock', duration: 1500 });
      });
      await page.waitForTimeout(300);
      await page.evaluate(() => document.documentElement.removeAttribute('data-corn-motion'));
    });
    await page.waitForTimeout(2000);
    const gone = await page.evaluate(() => !window.__t.element.isConnected);
    report.check('toast: reduce→normal still expires', gone);
    await ctx.close();
  }
  // under reduce the bar freezes at the live fraction (synced on the flip)
  {
    const { ctx, page } = await toastCase((page) =>
      page.evaluate(() => { window.__t = window.Corn.toast({ title: 'bar', duration: 1500 }); }));
    await page.waitForTimeout(600);
    await page.evaluate(() => document.documentElement.setAttribute('data-corn-motion', 'reduce'));
    await page.waitForTimeout(100);
    const frac = () => page.evaluate(() => {
      const m = getComputedStyle(window.__t.element.querySelector('.corn-toast-timer')).transform;
      const match = m.match(/matrix\(([^)]+)\)/);
      return match ? parseFloat(match[1].split(',')[0]) : (m === 'none' ? 1 : -1);
    });
    const f1 = await frac();
    await page.waitForTimeout(300);
    const f2 = await frac();
    await page.evaluate(() => document.documentElement.removeAttribute('data-corn-motion'));
    await page.waitForTimeout(100);
    const bar = await page.evaluate(() => {
      const el = window.__t.element;
      return { rem: parseFloat(el.style.getPropertyValue('--_remaining')),
        left: parseFloat(el.style.getPropertyValue('--_left')) };
    });
    await page.waitForTimeout(1100);
    const gone = await page.evaluate(() => !window.__t.element.isConnected);
    report.check('toast: bar shows real remaining after pref flip',
      f1 > 0 && f1 < 0.8 && f1 === f2 && bar.rem > 0 && bar.rem < 0.8 &&
      bar.left > 0 && bar.left < 1500 && gone, `f=${f1}/${f2} ` + JSON.stringify(bar));
    await ctx.close();
  }
  // keyboard focus on the toast pauses the clock too (mid-life hold)
  {
    const { ctx, page } = await toastCase((page) =>
      page.evaluate(() => { window.__t = window.Corn.toast({ title: 'focus', duration: 1500 }); }));
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__t.element.querySelector('.corn-toast-close').focus());
    await page.waitForTimeout(1700); // past life while held — clock must be paused
    const held = await page.evaluate(() => window.__t.element.isConnected);
    await page.evaluate(() => window.__t.element.querySelector('.corn-toast-close').blur());
    await page.waitForTimeout(1100); // ~600ms remaining + exit — must not restart a full life
    const gone = await page.evaluate(() => !window.__t.element.isConnected);
    report.check('toast: focus pauses, blur resumes expiry', held && gone, `held=${held} gone=${gone}`);
    await ctx.close();
  }
  // normal control: expires on its own
  {
    const { ctx, page } = await toastCase((page) =>
      page.evaluate(() => { window.__t = window.Corn.toast({ title: 'control', duration: 1500 }); }));
    await page.waitForTimeout(2200);
    const gone = await page.evaluate(() => !window.__t.element.isConnected);
    report.check('toast: control expires', gone);
    await ctx.close();
  }
  // hover pause stretches wall time, resume finishes the remainder
  {
    const { ctx, page } = await toastCase((page) =>
      page.evaluate(() => { window.__t = window.Corn.toast({ title: 'hover', duration: 1500 }); }));
    await page.waitForTimeout(900); // hold mid-life: ~600ms must remain, not 1500
    const box = await page.evaluate(() => {
      const r = window.__t.element.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(box.x, box.y);
    await page.waitForTimeout(1700); // past life while hovered
    const held = await page.evaluate(() => window.__t.element.isConnected);
    await page.mouse.move(box.x, 30); // leave → remainder resumes
    await page.waitForTimeout(1100);
    const gone = await page.evaluate(() => !window.__t.element.isConnected);
    report.check('toast: hover pauses, resume expires', held && gone, `held=${held} gone=${gone}`);
    await ctx.close();
  }
  // manual close: gone once, no leaks
  {
    const { ctx, page } = await toastCase((page) =>
      page.evaluate(() => { window.__t = window.Corn.toast({ title: 'manual', duration: 60000 }); }));
    await page.locator('.corn-toast-close').first().click();
    await page.waitForTimeout(800);
    const n = await page.evaluate(() => document.querySelectorAll('.corn-toast').length);
    report.check('toast: manual close removes + no duplicates', n === 0, `n=${n}`);
    await ctx.close();
  }
  // toast spawned while a modal <dialog> is open sits ABOVE the dialog in Top Layer
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('toast-dialog: ' + e.message));
    await page.goto(base + 'components/dialog.html');
    await page.click('[data-corn-dialog-open="dlg-archive"]');
    await page.waitForTimeout(200);
    const res = await page.evaluate(() => {
      const dlg = document.getElementById('dlg-archive');
      const beforeFocus = dlg.contains(document.activeElement);
      const t = window.Corn.toast({ title: '弹窗内通知', message: '应在顶层可见', tone: 'danger', duration: 8000 });
      const region = document.querySelector('.corn-toast-region');
      const r = t.element.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        beforeFocus,
        stillInDialog: dlg.contains(document.activeElement),
        popoverOpen: typeof region.showPopover === 'function' ? region.matches(':popover-open') : true,
        hitToast: !!(hit && t.element.contains(hit))
      };
    });
    report.check('toast: renders above open modal <dialog> without stealing focus',
      res.beforeFocus && res.stillInDialog && res.popoverOpen && res.hitToast, JSON.stringify(res));
    await page.locator('.corn-toast-close').first().click();
    await page.waitForTimeout(450);
    const closed = await page.evaluate(() => !document.querySelector('.corn-toast') && document.getElementById('dlg-archive').open);
    report.check('toast: clickable close button works over open modal <dialog>', closed);
    await ctx.close();
  }
  // P1: duration:0 persistent, tone:'danger' assertive alert, action button, hover-aware MAX eviction
  {
    const { ctx, page } = await toastCase(async (page) => {
      await page.evaluate(() => {
        window.__undone = false;
        window.__sticky = window.Corn.toast({ title: '常驻', duration: 0 });
        window.__danger = window.Corn.toast({
          title: '失败', tone: 'danger', duration: 8000,
          action: { label: '撤销', onClick: () => { window.__undone = true; } }
        });
      });
    });
    const roleOk = await page.evaluate(() => ({
      role: window.__danger.element.getAttribute('role'),
      live: window.__danger.element.getAttribute('aria-live'),
      noTimer: !window.__sticky.element.querySelector('.corn-toast-timer')
    }));
    await page.locator('.corn-toast-action').click();
    await page.waitForTimeout(2100);
    const after = await page.evaluate(() => ({
      undone: window.__undone,
      dangerGone: !window.__danger.element.isConnected,
      stickyAlive: window.__sticky.element.isConnected
    }));
    report.check('toast: duration:0 stays, danger role=alert/assertive, action runs & closes',
      roleOk.role === 'alert' && roleOk.live === 'assertive' && roleOk.noTimer &&
      after.undone && after.dangerGone && after.stickyAlive, JSON.stringify({ roleOk, after }));
    await page.evaluate(() => window.__sticky.close());
    await page.waitForTimeout(450);

    // hover toast #1 while pushing beyond MAX(3) -> evicts non-hovered #2, keeps hovered #1
    await page.evaluate(() => {
      window.__t1 = window.Corn.toast({ title: '第一条', duration: 0 });
      window.__t2 = window.Corn.toast({ title: '第二条', duration: 0 });
      window.__t3 = window.Corn.toast({ title: '第三条', duration: 0 });
    });
    const box1 = await page.evaluate(() => {
      const r = window.__t1.element.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(box1.x, box1.y);
    await page.evaluate(() => { window.__t4 = window.Corn.toast({ title: '第四条', duration: 0 }); });
    await page.waitForTimeout(450);
    const evict = await page.evaluate(() => ({
      t1Alive: window.__t1.element.isConnected,
      t2Gone: !window.__t2.element.isConnected,
      t4Alive: window.__t4.element.isConnected
    }));
    report.check('toast: overflow evicts earliest non-hovered toast',
      evict.t1Alive && evict.t2Gone && evict.t4Alive, JSON.stringify(evict));
    await ctx.close();
  }

  // Second-round review: 0 innerHTML (Trusted Types), tone guard, matchMedia guard,
  // Corn._modals real stack order, i18n defaults & toast-region Corn.destroy teardown.
  {
    const { ctx, page } = await toastCase(async () => {});
    const res = await page.evaluate(() => {
      const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      Object.defineProperty(Element.prototype, 'innerHTML', {
        configurable: true,
        get: desc.get,
        set() { throw new TypeError('TrustedHTML required'); }
      });
      const origMM = window.matchMedia;
      try {
        window.matchMedia = undefined;
        window.Corn.config({ i18n: { toastTitle: 'Done', toastClose: 'Dismiss' } });
        const t = window.Corn.toast({ tone: 'bad tone"!', duration: 4000 });
        const svg = t.element.querySelector('.corn-toast-close svg');
        const info = {
          cls: t.element.className,
          title: t.element.querySelector('.corn-toast-title').textContent,
          closeLbl: t.element.querySelector('.corn-toast-close').getAttribute('aria-label'),
          svgNs: svg && svg.namespaceURI
        };
        // Real modal stack order: DOM has d2 before d1; open d1 then d2 -> region enters d2
        const d2 = document.createElement('dialog'); d2.id = 'dlg-second'; d2.className = 'corn-dialog';
        const d1 = document.createElement('dialog'); d1.id = 'dlg-first'; d1.className = 'corn-dialog';
        document.body.append(d2, d1);
        window.Corn.init(document.body);
        d1.showModal();
        d2.showModal();
        window.Corn.toast({ title: 'top-stack', duration: 0 });
        const hostOnD2 = document.querySelector('.corn-toast-region').parentNode.id;
        d2.close();
        return new Promise((resolve) => setTimeout(() => {
          const hostAfterD2 = document.querySelector('.corn-toast-region').parentNode.id;
          d1.close();
          window.Corn.destroy();
          const goneRegion = !document.querySelector('.corn-toast-region');
          window.Corn.init();
          const backRegion = !!document.querySelector('.corn-toast-region');
          d1.remove(); d2.remove();
          resolve({ info, hostOnD2, hostAfterD2, goneRegion, backRegion });
        }, 60));
      } finally {
        window.matchMedia = origMM;
        Object.defineProperty(Element.prototype, 'innerHTML', desc);
      }
    });
    report.check('toast: 0 innerHTML, tone/matchMedia guard, modal stack order, i18n & destroy teardown',
      res.info.cls === 'corn-toast' && res.info.title === 'Done' && res.info.closeLbl === 'Dismiss' &&
      res.info.svgNs === 'http://www.w3.org/2000/svg' && res.hostOnD2 === 'dlg-second' &&
      res.hostAfterD2 === 'dlg-first' && res.goneRegion && res.backRegion, JSON.stringify(res));
    await ctx.close();
  }

}
