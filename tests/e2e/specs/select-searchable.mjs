import { fixturePage, openFixture } from '../lib.mjs';

export default async function searchableSelect({ browser, base, report }) {
  const context = await browser.newContext();
  try {
    const { page } = await openFixture(context, base, fixturePage(`
      <form id="plots">
        <label for="plot">地块</label>
        <select id="plot" name="plot" data-corn-select data-corn-searchable>
          <option selected value="a" label="北岭 A1"></option>
          <option value="archived" hidden>北岭封存</option>
          <optgroup label="河湾">
            <option value="b" label="河湾 B1">备用文字</option>
            <option disabled value="c">河湾 B2</option>
            <option value="d">河湾 B3</option>
          </optgroup>
          <optgroup disabled label="维护"><option value="offline">停用</option></optgroup>
          <optgroup hidden label="旧版本"><option value="old">河湾已撤销</option></optgroup>
        </select>
        <button type="reset">重置</button>
      </form>`));
    const field = page.getByRole('combobox', { name: '地块' });
    const activeText = () => field.evaluate(el => document.getElementById(el.getAttribute('aria-activedescendant'))?.textContent);
    const submitted = () => page.locator('form').evaluate(form => new FormData(form).get('plot'));
    report.check('searchable select displays native option label', await field.inputValue() === '北岭 A1');
    const editingKeys = await field.evaluate(el => ['Home', 'End', ' '].every(key =>
      el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))));
    report.check('closed searchable select leaves native text editing keys available',
      editingKeys && await field.getAttribute('aria-expanded') === 'false' && await field.inputValue() === '北岭 A1');
    await field.click();
    report.check('searchable select excludes hidden options/groups and keeps disabled options',
      await page.getByRole('option').count() === 5 && await page.getByRole('option', { name: '停用' }).isDisabled());
    await field.fill('河湾');
    report.check('searchable select filters Chinese labels and keeps input focus',
      await page.getByRole('option').count() === 3 && await activeText() === '河湾 B1' &&
      await field.evaluate(el => el === document.activeElement));
    const preserved = await field.evaluate(el => {
      el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      const keys = ['Enter', 'Escape'].map(key => el.dispatchEvent(new KeyboardEvent('keydown',
        { key, bubbles: true, cancelable: true, isComposing: true })));
      el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      return keys.every(Boolean) && el.getAttribute('aria-expanded') === 'true';
    });
    report.check('IME Enter and Escape leave selection and popup intact', preserved && await submitted() === 'a');
    await field.press('ArrowDown');
    report.check('searchable select skips disabled results', await activeText() === '河湾 B3');
    await page.locator('#plot').evaluate(el => {
      el.dataset.events = '';
      for (const type of ['input', 'change']) el.addEventListener(type, e => { el.dataset.events += e.type + ' '; });
    });
    await field.press('Enter');
    report.check('selection commits native form value, input and change',
      await submitted() === 'd' && await field.inputValue() === '河湾 B3' &&
      await page.locator('#plot').getAttribute('data-events') === 'input change ');
    await field.fill('no match');
    await field.press('Enter');
    report.check('empty result stays open and preserves native selection',
      await page.getByRole('status').filter({ hasText: '没有匹配的选项' }).isVisible() &&
      await activeText() === undefined && await submitted() === 'd');
    await field.press('Escape');
    report.check('Escape restores committed label', await field.inputValue() === '河湾 B3');
    await field.fill('ｂ１');
    await page.getByRole('option', { name: '河湾 B1' }).click();
    report.check('full-width, case-insensitive pointer selection', await submitted() === 'b' && await field.inputValue() === '河湾 B1');
    await field.fill('河湾');
    await field.press('Tab');
    report.check('Tab leaves picker without committing', await submitted() === 'b' &&
      await field.getAttribute('aria-expanded') === 'false' && await field.evaluate(el => el !== document.activeElement));
    await field.click();
    await page.locator('form').evaluate(form => form.reset());
    await page.waitForFunction(() => document.querySelector('.corn-select-search').value === '北岭 A1');
    report.check('native reset restores initial selection and closes results',
      await submitted() === 'a' && await field.getAttribute('aria-expanded') === 'false');
    await page.locator('#plot').evaluate(el => window.Corn.destroy(el));
    report.check('destroy restores native select and removes generated UI',
      await page.locator('.corn-select-wrap').count() === 0 && await page.locator('#plot').isVisible() &&
      await submitted() === 'a' && await page.locator('#plot').getAttribute('aria-hidden') === null);
  } finally {
    await context.close();
  }
}
