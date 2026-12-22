// CLOSE PR LINE ITEMS WITH A PO ON THE SCREEN (Playwright snippet for browser_run_code_unsafe): on Purchase Requisitions >
// Open, tick the given line items (their checkbox sits in the fixed-left table, found by item uuid = data-row-key, across
// pages), open Actions > Add PO & Close, fill PO number / date / file, Submit, and return what the screen said — the
// request it sent, the answer, the message and the tab counts. Only line items of PRs this run made.
// Replace __ARGS__ with { keys:["<item uuid>", …], prs:["<PR number>", …], po:"<PO number>", date: true|false,
//   file:"<absolute path or empty>", shotDir:"<folder>", shot:"<name>", dontSubmit: false, origin:"https://cpanel.ag-ri.in" }
async (page) => {
  const ARGS = __ARGS__;
  const S = (ARGS.shotDir || '.') + '/';
  await page.goto((ARGS.origin || 'https://cpanel.ag-ri.in') + '/purchase-requisitions?tab=active');
  await page.waitForTimeout(5000);
  for (const sel of ['button:has-text("Not now")']) { const b = page.locator(sel); if (await b.count()) await b.first().click().catch(() => {}); }
  const ticked = [];
  for (let pg = 1; pg <= 4 && ticked.length < ARGS.keys.length; pg++) {
    for (const k of ARGS.keys) {
      if (ticked.includes(k)) continue;
      const cb = page.locator(`.ant-table-fixed-left tr[data-row-key="${k}"] input[type=checkbox]`).first();
      if (await cb.count()) { await cb.scrollIntoViewIfNeeded(); await cb.check({ force: true }); ticked.push(k); }
    }
    if (ticked.length < ARGS.keys.length) {
      const next = page.locator('.ant-pagination-next:not(.ant-pagination-disabled)').first();
      if (!(await next.count())) break;
      await next.click(); await page.waitForTimeout(3500);
    }
  }
  if (ticked.length !== ARGS.keys.length) return { stop: 'not all line items found on Open', ticked };
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.waitForTimeout(800);
  await page.locator('[role=menuitem]:visible, .ant-dropdown-menu-item:visible').filter({ hasText: /^Add PO & Close/ }).last().click();
  await page.waitForTimeout(1500);
  const d = page.locator('.ant-drawer-content:visible').last();
  const dtxt = await d.innerText();
  const selected = (dtxt.match(/Selected Line Items \((\d+)\)/) || [])[1];
  if (Number(selected) !== ARGS.keys.length) return { stop: `drawer shows ${selected} selected, expected ${ARGS.keys.length}` };
  for (const pr of ARGS.prs) if (!dtxt.includes(pr)) return { stop: `drawer does not show PR ${pr}` };
  await d.getByPlaceholder('Enter PO Number').fill(ARGS.po);
  const typed = await d.getByPlaceholder('Enter PO Number').inputValue();
  if (ARGS.date !== false) {
    await d.getByPlaceholder('Select Date').click(); await page.waitForTimeout(600);
    await page.locator('.ant-calendar-picker-container:visible').last().getByText(/^Today$/).first().click(); await page.waitForTimeout(400);
  }
  if (ARGS.file) { await d.locator('input[type=file]').setInputFiles(ARGS.file); await page.waitForTimeout(3500); }
  const label = (dtxt.match(/Upload PO\*?/) || [])[0];
  const submitDisabled = await d.getByRole('button', { name: /submit/i }).isDisabled();
  await page.screenshot({ path: S + ARGS.shot + '-filled.png' });
  if (submitDisabled || ARGS.dontSubmit) return { typed, label, submitDisabled, submitted: false };
  let req = null, resp = null;
  const onReq = (r) => { if (/purchase_requests\/close/.test(r.url())) req = r.postData(); };
  const onResp = async (r) => { if (/purchase_requests\/close/.test(r.url())) { try { resp = { status: r.status(), body: (await r.text()).slice(0, 300) }; } catch (e) {} } };
  page.on('request', onReq); page.on('response', onResp);
  await d.getByRole('button', { name: /submit/i }).click();
  for (let i = 0; i < 25 && !resp; i++) await page.waitForTimeout(300);
  await page.waitForTimeout(500);
  const msg = (await page.locator('.ant-message, .ant-notification').allInnerTexts()).join(' | ');
  await page.screenshot({ path: S + ARGS.shot + '-after.png' });
  page.off('request', onReq); page.off('response', onResp);
  const tabs = (await page.locator('[role=tab]').allInnerTexts()).map((t) => t.replace(/\n/g, ' '));
  return { typed, label, req, resp, msg, tabs };
}
