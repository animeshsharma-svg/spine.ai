// FILL A VENDOR'S ONBOARDING FORM ON THE SCREEN, FIELD BY FIELD (Playwright snippet for browser_run_code_unsafe), then
// optionally Submit and report what the screen said. Use it when the case is about what the SCREEN does (vfill.ts fills
// by request). Replace __CFG__ with:
//   { state: "<W>/state-<who>.json", url: "https://quotes.ag-ri.in/tender/<eg>/<trade>", shotDir: "<W>/shots", tag: "<case id>",
//     submit: true|false, steps: [ {f:"<label>", t:"text", v:"…"} | {f, t:"select", v:"<option>"} | {f, t:"radio", v}
//                                 | {f, t:"upload", k:"<key_attribute>", file:"<absolute path>"} ] }
// Traps handled: the notification pop-up, the upload window (input + Save), wrapper ids "#<key_attribute>".
async (page) => {
  const CFG = __CFG__;
  await page.context().setStorageState(CFG.state);
  await page.goto(CFG.url);
  await page.waitForTimeout(16000);
  const x = page.locator('.ant-notification-notice-close').first(); if (await x.count()) await x.click().catch(() => {});
  const box = (lab) => page.getByText(new RegExp('^' + lab + '\\*?$')).first().locator("xpath=ancestor::div[.//input or .//textarea or .//*[contains(@class,'ant-select')]][1]");
  const log = [];
  for (const s of CFG.steps) {
    try {
      const b = box(s.f); await b.scrollIntoViewIfNeeded();
      if (s.t === 'select') {
        await b.locator('.ant-select').first().click(); await page.waitForTimeout(700);
        const o = page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: s.v }).first();
        if (await o.count()) await o.click(); else { await page.keyboard.type(s.v); await page.waitForTimeout(600); await page.keyboard.press('Enter'); }
      } else if (s.t === 'radio') { await b.getByText(s.v, { exact: true }).first().click(); }
      else if (s.t === 'upload') {
        const w = page.locator(`[id$="#${s.k}"]`).first(); await w.scrollIntoViewIfNeeded(); await w.getByText(/Upload/).first().click(); await page.waitForTimeout(1500);
        const m = page.locator('.ant-modal-wrap:visible').last(); await m.locator('input[type=file]').first().setInputFiles(s.file); await page.waitForTimeout(5000);
        const sv = m.getByRole('button', { name: 'Save' }); if (await sv.count() && await sv.isEnabled()) await sv.click();
        await m.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      } else if (s.t === 'text') { const i = b.locator('input, textarea').first(); await i.click(); await i.fill(s.v); await i.press('Tab'); }
      await page.waitForTimeout(2500);
      log.push(s.f + ': ok');
    } catch (e) { log.push(s.f + ': ' + e.message.split('\n')[0].slice(0, 120)); }
  }
  await page.waitForTimeout(5000);
  await page.screenshot({ path: CFG.shotDir + '/' + CFG.tag + '-filled.png', fullPage: true });
  if (CFG.submit) {
    await page.getByRole('button', { name: 'Submit', exact: true }).last().click(); await page.waitForTimeout(7000);
    await page.screenshot({ path: CFG.shotDir + '/' + CFG.tag + '-after-submit.png' });
    const body = await page.locator('body').innerText();
    log.push('after submit: ' + (/Submitted/.test(body) ? 'SUBMITTED' : 'not submitted') + ' | ' + body.split('\n').filter((l) => /required|mandatory|invalid|incorrect|already|duplicate|error|please/i.test(l)).slice(0, 8).join(' / '));
  }
  return log;
}
