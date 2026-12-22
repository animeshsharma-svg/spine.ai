// TYPE A VALUE BY HAND INTO A FORM FIELD (Playwright snippet) — the "control" when checking a prefill or a rule: what does
// the form do when a person types the same value? Open the form first. Replace __STEP__ with [["<key_attribute>", "<value>"], …].
// Each field is found by its wrapper id "#<key_attribute>"; after each value it waits 9 s for the form's own checks.
// Read the result afterwards with draftvals.sh (the form's draft) or readform.js (the screen).
async (page) => {
  const STEP = __STEP__;
  const wrap = (k) => page.locator(`[id$="#${k}"]`).first();
  for (const [k, v] of STEP) { const w = wrap(k); await w.scrollIntoViewIfNeeded(); const i = w.locator('input, textarea').first(); await i.click(); await i.fill(v); await i.press('Tab'); await page.waitForTimeout(9000); }
  return 'typed ' + STEP.map((s) => s[0]).join(',');
}
