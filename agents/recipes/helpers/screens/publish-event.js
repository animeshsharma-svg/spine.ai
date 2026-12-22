// PUBLISH AN EVENT FROM THE CREATE SCREEN (Playwright snippet): picks the multi-select cells, adds vendors by search,
// sets a custom bidding time, clicks Publish Event and UNTICKS "Publish as open tender" (it is ticked by default).
// Replace __S__ with {picks:[{type,row,opts:[…]}], vendors:[[search, match]], minutes, shot:'<png path>'}.
async (page) => {
  const S = __S__; // {title, picks:[{type,row,opts}], vendors:[search,match], minutes, shot}
  const cell = (t, r) => page.locator(`td[data-celltype="${t}"]`).nth(r);
  const out = {};
  for (const p of S.picks) {
    const c = cell(p.type, p.row); await c.scrollIntoViewIfNeeded(); await c.click(); await page.waitForTimeout(300); await c.dblclick(); await page.waitForTimeout(900);
    const dd = page.locator('.ant-select-dropdown--multiple:visible').last();
    for (const o of p.opts) { await dd.locator('li').filter({ hasText: new RegExp('^' + o + '$') }).first().click(); await page.waitForTimeout(300); }
    await page.locator('text=Event Title').first().click({ force: true }); await page.waitForTimeout(700);
  }
  out.cells = await page.locator('td[data-celltype^="qa_multi_buyer"]').evaluateAll(es => es.map(e => e.innerText.replace(/\n/g, ' ')));
  for (const [q, m] of S.vendors) {
    await page.getByText('Search vendors you want to add').click().catch(() => {}); await page.waitForTimeout(400);
    const inp = page.locator('.ant-select-search__field:visible').last(); await inp.fill(q); await page.waitForTimeout(3000);
    await page.locator('.ant-select-dropdown:visible li').filter({ hasText: new RegExp(m, 'i') }).first().click(); await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
  }
  out.vendors = await page.locator('.ant-select-selection__choice:visible').allInnerTexts();
  await page.getByText(/^Now - /).first().click(); await page.waitForTimeout(1200);
  const drawer = page.locator('.ant-drawer:visible');
  await drawer.getByText('30 Mins').first().click(); await page.waitForTimeout(800);
  await page.locator('.ant-popover:visible, .ant-dropdown:visible').getByText('Custom duration').click(); await page.waitForTimeout(800);
  const pop = page.locator('.ant-popover:visible'); await pop.locator('input').first().fill(String(S.minutes)); await pop.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(800);
  await drawer.getByRole('button', { name: 'Save Schedule' }).click(); await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Publish Event' }).click(); await page.waitForTimeout(2000);
  const modal = page.locator('.ant-modal:visible');
  out.modal = (await modal.innerText()).replace(/\n/g, ' | ').slice(0, 300);
  out.openTenderClass = await modal.locator('.ant-checkbox').first().getAttribute('class').catch(() => 'none');
  if (/checked/.test(out.openTenderClass || '')) { await modal.locator('.ant-checkbox').first().click(); await page.waitForTimeout(400); out.openTenderAfter = await modal.locator('.ant-checkbox').first().getAttribute('class'); }
  const resp = page.waitForResponse(r => r.url().includes('trade/template_input'), { timeout: 60000 });
  await modal.getByRole('button', { name: 'Publish' }).last().click();
  const r = await resp.catch(() => null); out.status = r && r.status();
  await page.waitForTimeout(9000);
  out.url = page.url();
  if (S.shot) await page.screenshot({ path: S.shot });
  return out;
}
