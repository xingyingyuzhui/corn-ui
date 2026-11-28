import { fixturePage, openFixture } from '../lib.mjs';

const markup = `<form><fieldset><div class="corn-file-picker" data-corn-file-picker>
  <label class="corn-file-drop">巡检照片<input name="files" type="file" multiple accept=".pdf,image/*"></label>
</div></fieldset><button type="submit">提交</button><button type="reset">重置</button></form>`;

async function drop(page, files) {
  await page.locator('[data-corn-file-picker]').evaluate((root, spec) => {
    const transfer = new DataTransfer();
    for (const [name, content, type] of spec) {
      transfer.items.add(new File([content], name, { type, lastModified: 42 }));
    }
    root.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, files);
}

export default async function filePicker({ browser, base, report }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const { page, problems } = await openFixture(context, base, fixturePage(markup, { theme: 'dark' }));
    const field = page.getByLabel('巡检照片');
    const rows = page.locator('.corn-file-row');
    const status = page.locator('.corn-file-status');
    const onceSettled = text => status.filter({ hasText: text }).waitFor();
    const values = () => field.evaluate(el => Array.from(new FormData(el.form).getAll('files'), f => f.name));
    const a = ['receipt.PDF', 'a', ''];
    await field.focus();
    report.check('file picker keeps native focus and drop zone fits a narrow screen',
      await field.evaluate(el => document.activeElement === el && el.closest('label').getBoundingClientRect().right <= innerWidth));
    await page.evaluate(() => {
      window.events = [];
      for (const type of ['input', 'change']) document.querySelector('form').addEventListener(type, event => {
        if (event.target.name === 'files') window.events.push([type, event.target.files.length]);
      });
    });
    await drop(page, [a, ['broken.txt', 'bad', 'text/plain'], ['plan.png', 'b', 'image/png']]);
    await onceSettled('broken.txt 的类型不受支持');
    report.check('mixed drop accepts extension and MIME wildcard, rejects others and emits committed native values',
      (await values()).join() === 'receipt.PDF,plan.png' && await rows.count() === 2 &&
      await page.evaluate(() => JSON.stringify(window.events) === '[["input",2],["change",2]]'));
    await drop(page, [a, ['receipt.PDF', 'z', '']]);
    await onceSettled('已选 3 个文件');
    report.check('metadata collisions compare bytes, retain distinct same-name files and report duplicates',
      await rows.count() === 3 && (await status.textContent()).includes('已在清单中') &&
      (await field.evaluate(async el => Promise.all(Array.from(el.files, f => f.text())))).join() === 'a,b,z');
    await field.setInputFiles({ name: 'capture.png', mimeType: 'image/png', buffer: Buffer.from('c') });
    await onceSettled('已选 4 个文件');
    report.check('native dialog selection appends to the native form payload and clears prior warning',
      (await values()).at(-1) === 'capture.png' && await status.getAttribute('data-rejected') === null);
    await field.dispatchEvent('cancel');
    report.check('cancel preserves all selected files', await rows.count() === 4 && (await values()).length === 4);
    await page.getByRole('button', { name: '移除plan.png' }).click();
    await onceSettled('已移除 plan.png');
    report.check('removal updates native payload and focuses next removal control', await rows.count() === 3 &&
      !(await values()).includes('plan.png') && await page.evaluate(() => document.activeElement.className === 'corn-file-remove'));
    await field.evaluate(el => { el.disabled = true; });
    await drop(page, [['disabled.png', 'd', 'image/png']]);
    report.check('disabled input prevents drop/removal', await rows.count() === 3 && await rows.first().getByRole('button').isDisabled());
    await field.evaluate(el => { el.disabled = false; el.form.reset(); });
    await page.waitForFunction(() => document.querySelector('.corn-file-list').childElementCount === 0);
    report.check('reset clears visible and native state', await field.evaluate(el => el.files.length === 0) && await status.textContent() === '');
    await field.evaluate(el => { el.multiple = false; });
    await drop(page, [a, ['skipped.png', 'x', 'image/png']]);
    await onceSettled('一次只能选择一个文件');
    await drop(page, [['invalid.txt', 't', 'text/plain']]);
    await onceSettled('invalid.txt 的类型不受支持');
    report.check('single mode retains last valid file when rejected', (await values()).join() === 'receipt.PDF');
    await drop(page, [['new.png', 'r', 'image/png']]);
    await onceSettled('已选 1 个文件');
    await page.waitForFunction(() => document.querySelector('input').files[0]?.name === 'new.png');
    report.check('single mode replaces accepted file', await rows.count() === 1 && await status.getAttribute('data-rejected') === null);
    await page.evaluate(() => {
      const read = Blob.prototype.arrayBuffer;
      const gate = new Promise(resolve => { window.finishCompare = resolve; });
      Blob.prototype.arrayBuffer = async function () {
        window.comparing = true;
        await gate;
        Blob.prototype.arrayBuffer = read;
        return read.call(this);
      };
      window.submitted = [];
      document.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        new FormData(event.target).get('files').text().then(data => window.submitted.push(data));
      });
    });
    await drop(page, [['new.png', 's', 'image/png']]);
    await page.waitForFunction(() => window.comparing);
    await page.locator('form').evaluate(form => {
      form.requestSubmit(); form.requestSubmit(); window.finishCompare();
    });
    await page.waitForFunction(() => window.submitted.length);
    report.check('submit during a content comparison submits the settled payload once',
      await page.evaluate(() => window.submitted.join() === 's'));
    await field.evaluate(el => window.Corn.destroy(el.closest('[data-corn-file-picker]')));
    report.check('destroy restores native control without losing committed file',
      await field.isVisible() && await status.count() === 0 && (await values()).join() === 'new.png');
    await field.evaluate(el => window.Corn.init(el.closest('[data-corn-file-picker]')));
    report.check('reinit renders existing input files', await rows.count() === 1 && await rows.first().textContent().then(t => t.includes('new.png')));
    report.check('file picker emits no console errors', problems.length === 0, problems.join(', '));
  } finally {
    await context.close();
  }
}
