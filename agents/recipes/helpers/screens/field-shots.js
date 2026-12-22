// PICTURE EACH FIELD OF A FORM, FOR PROOF (Playwright snippet): for each person/form in the list, opens the form with
// that person's session, takes a close-up of each named field and one full page, and notes whether the page shows an
// error or "saved as draft". Replace __CFG__ with:
//   [ { state: "<W>/state-<who>.json", url: "<form address>", shotDir: "<folder>", name: "<short name>", fields: ["<label>", …] }, … ]
async (page) => {
  const CFG = __CFG__;
  const out = [];
  for (const c of CFG) {
    await page.context().setStorageState(c.state);
    await page.goto(c.url);
    await page.waitForTimeout(16000);
    const x = page.locator('.ant-notification-notice-close').first(); if (await x.count()) await x.click().catch(() => {});
    const body = await page.locator('body').innerText();
    const err = /Oops|Something Broke|went wrong|Error/i.test(body.replace(/Error in GSTN API response/g, ''));
    const draft = /saved as draft/.test(body);
    const shots = [];
    for (const f of c.fields) {
      const lab = page.getByText(new RegExp('^' + f + '\\*?$')).first();
      if (!(await lab.count())) { shots.push(f + ': label not found'); continue; }
      const box = lab.locator("xpath=ancestor::div[.//input or .//textarea or .//*[contains(@class,'ant-select')]][1]");
      await box.scrollIntoViewIfNeeded().catch(() => {});
      const p = c.shotDir + '/' + c.name + '-' + f.replace(/[^A-Za-z0-9]+/g, '_') + '.png';
      await box.screenshot({ path: p }).catch((e) => shots.push(f + ': ' + e.message.slice(0, 80)));
      shots.push(p.split('/').pop());
    }
    await page.screenshot({ path: c.shotDir + '/' + c.name + '-full.png', fullPage: true });
    out.push({ name: c.name, url: page.url().split('/').slice(-2).join('/'), err, draft, shots });
  }
  return out;
}
