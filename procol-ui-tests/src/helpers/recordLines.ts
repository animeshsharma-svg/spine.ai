import type { Locator, Page } from "@playwright/test";

/**
 * THE LINE GRID OF A FLEXI RECORD (a Purchase Order's "PO Line Item" tab, an invoice's lines …): a react-data-grid
 * (.rdg) whose required columns end in "*". 16 Dec 2026, KFIN PO quick check (SAN-001): the explorer filled two PO
 * lines one cell per AI turn — about 80 moves and 10+ minutes for 13 required columns × 2 lines, and Procol puts a
 * new line on TOP, so it looked like line 1 being filled again. This fills every required cell of every line
 * directly, the way a person would: double-click the cell, then pick (dropdown), take today (date) or type (text).
 *
 * Editors seen on KFIN (16 Dec): pro-select (Item Name, Material Group, UOM, Tax Code, Plant, Account Assignment,
 * GL Account), pro-input text (Item Description, Item Category, Quantity, Unit Price, Delivery Address) and the
 * pro-calendar date picker (Delivery Date). The columns are virtualised: only ~10 are in the page at a time.
 */

export interface LinesResult {
  rows: number;
  added: number;
  filled: string[];
  left: string[];
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Values a required text cell gets when the case names none: by the column's words. */
function textFor(column: string, line: number): string {
  const c = column.toLowerCase();
  if (/quantity|qty/.test(c)) return "2";
  if (/price|rate|amount|cost|value/.test(c)) return "100";
  if (/item category/.test(c)) return "Standard";
  if (/date/.test(c)) return "";
  if (/address/.test(c)) return "QA test address, Hyderabad";
  if (/description|text|specification|remark|note|name/.test(c)) return `spine.ai test line ${line}`;
  return "spine.ai test";
}

/** A dropdown column where the first option is a poor default (it pulls in more required columns). */
const PREFER: Array<[RegExp, RegExp]> = [
  [/account assignment/i, /cost cent/i], // "A - Asset" first, which then needs an Asset Number
  [/^uom$|unit of measure/i, /^(EA|Nos)$/i], // "BOQ" first on KFIN: a line in each, not a bill of quantities
];

function grid(page: Page): Locator {
  return page.locator(".rdg:visible").first();
}

/** Is there a flexi line grid with required columns on screen? */
export async function hasRecordLines(page: Page): Promise<boolean> {
  if (!/\/flexi_record\//.test(page.url())) return false;
  const g = grid(page);
  if (!(await g.count().catch(() => 0))) return false;
  const heads = await g.locator(".rdg-header-row [role=columnheader]").allInnerTexts().catch(() => [] as string[]);
  return heads.some((h) => /\*\s*$/.test(h.trim()));
}

/** Every column of the grid (scrolling it sideways: it only draws what is in view): index → name, required. */
async function columns(page: Page): Promise<Array<{ index: number; name: string; required: boolean }>> {
  const g = grid(page);
  const seen = new Map<number, string>();
  const width = await g.evaluate((el) => el.scrollWidth).catch(() => 4000);
  for (let x = 0; x <= width + 600; x += 500) {
    await g.evaluate((el, left) => { el.scrollLeft = left; }, x).catch(() => {});
    await page.waitForTimeout(120);
    const hs = await g
      .locator(".rdg-header-row [role=columnheader]")
      .evaluateAll((els) => els.map((h) => [Number(h.getAttribute("aria-colindex")), (h as HTMLElement).innerText] as [number, string]))
      .catch(() => [] as Array<[number, string]>);
    for (const [i, t] of hs) if (i && !seen.has(i)) seen.set(i, t);
  }
  await g.evaluate((el) => { el.scrollLeft = 0; }).catch(() => {});
  return [...seen]
    .sort((a, b) => a[0] - b[0])
    .map(([index, t]) => ({ index, name: clean(t).replace(/\s*\*$/, ""), required: /\*\s*$/.test(t.trim()) }))
    .filter((c) => c.name);
}

/** The data rows' aria-rowindex values, top to bottom. */
async function rowIndexes(page: Page): Promise<number[]> {
  return grid(page)
    .locator(".rdg-row")
    .evaluateAll((rs) => rs.map((r) => Number(r.getAttribute("aria-rowindex"))).filter(Boolean))
    .catch(() => [] as number[]);
}

/** The cell at (row, column), scrolled into view; null when it never renders. */
async function cellAt(page: Page, row: number, col: number): Promise<Locator | null> {
  const g = grid(page);
  const cell = g.locator(`.rdg-row[aria-rowindex="${row}"] [role=gridcell][aria-colindex="${col}"]`);
  const width = await g.evaluate((el) => el.scrollWidth).catch(() => 4000);
  for (let x = 0; x <= width + 300; x += 300) {
    if (await cell.count()) {
      await cell.scrollIntoViewIfNeeded().catch(() => {});
      return cell;
    }
    await g.evaluate((el, left) => { el.scrollLeft = left; }, x).catch(() => {});
    await page.waitForTimeout(100);
  }
  return null;
}

const textOf = async (cell: Locator) => clean((await cell.innerText().catch(() => "")) ?? "");

/** The open dropdown's options (pro-select / ant-select), visible only. */
function openOptions(page: Page): Locator {
  return page.locator(
    ".pro-select-dropdown:not(.pro-select-dropdown-hidden) li[role=option]:not([aria-disabled=true]), " +
      ".pro-select-dropdown:not(.pro-select-dropdown-hidden) .pro-select-dropdown-menu-item:not(.pro-select-dropdown-menu-item-disabled), " +
      ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:not(.ant-select-item-option-disabled)",
  ).filter({ visible: true });
}

/** Open one empty cell's editor and give it a value; null when the cell has no editor or no option to pick. */
async function fillCell(page: Page, cell: Locator, column: string, line: number, wanted?: string): Promise<string | null> {
  await cell.dblclick({ timeout: 8_000 }).catch(() => cell.click({ timeout: 5_000 }).catch(() => {}));
  await page.waitForTimeout(700);
  return fillEditor(page, cell, column, line, wanted);
}

/** The editor open inside `cell` (a grid cell or a header field): pick, set today, or type. */
async function fillEditor(page: Page, cell: Locator, column: string, line: number, wanted?: string): Promise<string | null> {
  const kind = await cell
    .evaluate((c) => (c.querySelector(".pro-select, .ant-select") ? "select" : c.querySelector(".pro-calendar-picker, .ant-picker, input[placeholder='Select date']") ? "date" : c.querySelector("input, textarea") ? "text" : "none"))
    .catch(() => "none");
  if (kind === "select") {
    const opts = openOptions(page);
    if (wanted) await page.keyboard.type(wanted.slice(0, 30), { delay: 30 }).catch(() => {});
    await opts.first().waitFor({ state: "visible", timeout: 8_000 }).catch(() => {});
    // a searched list (KFIN's Delivery Location) shows nothing until letters are typed
    if (!wanted && !(await opts.count())) {
      await page.keyboard.type("a", { delay: 40 }).catch(() => {});
      await opts.first().waitFor({ state: "visible", timeout: 8_000 }).catch(() => {});
    }
    const words = await opts.allInnerTexts().catch(() => [] as string[]);
    const prefer = PREFER.find(([col]) => col.test(column))?.[1];
    let at = 0;
    if (wanted) at = Math.max(0, words.findIndex((w) => w.toLowerCase().includes(wanted.toLowerCase())));
    else if (prefer) at = Math.max(0, words.findIndex((w) => prefer.test(w)));
    if (!words.length) {
      await page.keyboard.press("Escape").catch(() => {});
      return null;
    }
    await opts.nth(at).click({ timeout: 5_000 }).catch(() => {});
  } else if (kind === "date") {
    const today = page.locator(".pro-calendar-today-btn, .ant-picker-today-btn, .pro-calendar-footer a, .ant-picker-footer a").filter({ hasText: /today/i }).filter({ visible: true });
    if (await today.count()) await today.first().click({ timeout: 5_000 }).catch(() => {});
    else {
      const day = page.locator(".pro-calendar-today .pro-calendar-date, td.ant-picker-cell-today").filter({ visible: true });
      if (await day.count()) await day.first().click({ timeout: 5_000 }).catch(() => {});
    }
  } else if (kind === "text") {
    const box = cell.locator("input, textarea").first();
    const v = wanted ?? textFor(column, line);
    await box.fill(v, { timeout: 5_000 }).catch(() => {});
    await page.keyboard.press("Enter").catch(() => {});
  } else {
    return null;
  }
  await page.waitForTimeout(600);
  // a dropdown can stay open (the explorer saw picks that did not take the first time): close it
  await page.keyboard.press("Escape").catch(() => {});
  return "acted";
}

/** The cell's value once the grid has drawn it again (it re-renders after a save; read too early it looks empty). */
async function settled(page: Page, row: number, col: number): Promise<string> {
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(400);
    const cell = await cellAt(page, row, col);
    const t = cell ? await textOf(cell) : "";
    if (t) return t;
  }
  return "";
}

/** The record again from the server: the grid's own view of a just-added line can be stale (below). */
async function reopen(page: Page, tabName?: string): Promise<void> {
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  await openLinesTab(page, tabName);
  for (let i = 0; i < 30 && !(await rowIndexes(page)).length; i++) await page.waitForTimeout(500);
  await page.waitForTimeout(1500);
}

async function openLinesTab(page: Page, tabName?: string): Promise<void> {
  const tab = page.getByRole("tab", { name: tabName ? new RegExp(tabName, "i") : /line item/i }).first();
  await tab.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
  if (await tab.count().catch(() => 0)) await tab.click({ timeout: 5_000 }).catch(() => {});
  await grid(page).waitFor({ state: "visible", timeout: 20_000 });
}

/** Every empty required cell of every line, once. */
async function fillPass(page: Page, cols: Array<{ index: number; name: string }>, values: Record<string, string>): Promise<{ rows: number; filled: string[]; left: string[] }> {
  const rows = await rowIndexes(page);
  const filled: string[] = [];
  const left: string[] = [];
  for (let n = 0; n < rows.length; n++) {
    const line = n + 1;
    for (const c of cols) {
      const cell = await cellAt(page, rows[n], c.index);
      if (!cell) {
        left.push(`${c.name} (line ${line})`);
        continue;
      }
      const had = await textOf(cell);
      if (process.env.LINES_DEBUG) console.log(`[lines] row ${rows[n]} ${c.name}: "${had}"`);
      if (had) continue; // a value already there (or filled by another column's pick) is kept
      const wanted = values[c.name.toLowerCase()];
      let got = (await fillCell(page, cell, c.name, line, wanted)) ? await settled(page, rows[n], c.index) : "";
      if (!got) {
        const again = await cellAt(page, rows[n], c.index); // one more try, as a person would
        if (again && !(await textOf(again))) got = (await fillCell(page, again, c.name, line, wanted)) ? await settled(page, rows[n], c.index) : "";
      }
      if (got) filled.push(`${c.name} (line ${line}): ${got.slice(0, 40)}`);
      else left.push(`${c.name} (line ${line})`);
    }
  }
  return { rows: rows.length, filled, left };
}

/**
 * Add lines until there are `count` (when given), then fill every empty required cell of every line.
 * `values` names a value for a column ({"Item Name": "1.5 Ton AC"}); everything else gets a valid value of its kind.
 *
 * Only what the SERVER kept counts (16 Dec 2026, KFIN draft): right after New, Procol drew the new top line with the
 * old first line's values — "already filled" — and a pick made on it showed but was never saved. So after adding,
 * the record is opened again before filling, and after filling it is opened again and checked: an empty cell gets
 * one more pass, and only cells still empty then are reported as left.
 */
export async function fillRecordLines(page: Page, opts: { count?: number; values?: Record<string, string>; tab?: string } = {}): Promise<LinesResult> {
  await openLinesTab(page, opts.tab);
  let added = 0;
  const want = Math.min(50, Math.max(0, Number(opts.count ?? 0) || 0));
  for (let guard = 0; want && (await rowIndexes(page)).length < want && guard < want + 3; guard++) {
    const before = (await rowIndexes(page)).length;
    // the lines' own New sits above the grid (the record list's New is gone once the record is open)
    const nb = page.locator("button:visible", { hasText: /^\s*\+?\s*New\s*$/ });
    if (!(await nb.count())) throw new Error("no New button to add a line on this record");
    await nb.last().click({ timeout: 8_000 });
    for (let i = 0; i < 20 && (await rowIndexes(page)).length <= before; i++) await page.waitForTimeout(400);
    if ((await rowIndexes(page)).length > before) added++;
  }
  if (added) await reopen(page, opts.tab);
  const cols = (await columns(page)).filter((c) => c.required);
  const values = Object.fromEntries(Object.entries(opts.values ?? {}).map(([k, v]) => [k.toLowerCase().replace(/\s*\*$/, ""), v]));
  const first = await fillPass(page, cols, values);
  // the check: what the server kept
  await reopen(page, opts.tab);
  const second = await fillPass(page, cols, values);
  if (second.filled.length) {
    await reopen(page, opts.tab);
    const third = await fillPass(page, cols, values);
    second.left = third.left;
    second.filled.push(...third.filled);
  }
  await grid(page).evaluate((el) => { el.scrollLeft = 0; }).catch(() => {});
  const leftNow = new Set(second.left);
  const filled = [...first.filled, ...second.filled].filter((f) => !leftNow.has(f.replace(/:.*$/, "")));
  // a cell filled twice (shown, not kept, filled again) is said once, with the value it kept
  const byCell = new Map(filled.map((f) => [f.replace(/:.*$/, ""), f]));
  return { rows: second.rows, added, filled: [...byCell.values()], left: second.left };
}

// ── the record's own fields (its header) ────────────────────────────────────────────────────────────────────────────

/**
 * A flexi record's header fields are not inputs: each value is a box (role=button, aria-label "Empty") that turns into
 * an editor when clicked, and saves itself (16 Dec 2026, KFIN PO draft: Company Code, Purchasing Organization,
 * Purchasing Group, Delivery Location, Vendor Name, Currency, Payment Terms — fill_required's sweep saw none of them).
 */
const FIELD = "[class*='fieldWrapper']";
const EMPTY_BOX = "[class*='emptyField']";

/** The required (*) header fields still empty: their labels. */
async function emptyRequiredFields(page: Page): Promise<string[]> {
  return page
    .locator(FIELD)
    .evaluateAll((ws, sel) =>
      ws
        .filter((w) => !w.closest(".rdg") && w.querySelector(sel))
        .map((w) => ((w.querySelector("[class*='labelWrapper']") as HTMLElement | null)?.innerText ?? "").replace(/\s+/g, " ").trim())
        .filter((l) => /\*$/.test(l))
        .map((l) => l.replace(/\s*\*$/, "")),
    EMPTY_BOX)
    .catch(() => [] as string[]);
}

export async function hasRecordFields(page: Page): Promise<boolean> {
  if (!/\/flexi_record\//.test(page.url())) return false;
  return (await page.locator(FIELD).count().catch(() => 0)) > 0;
}

async function showAllFields(page: Page): Promise<void> {
  const more = page.getByText(/^\s*Show More\b/i).filter({ visible: true });
  if (await more.count().catch(() => 0)) {
    await more.first().click({ timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(1200);
  }
}

async function fieldPass(page: Page, values: Record<string, string>): Promise<{ filled: string[]; left: string[] }> {
  const filled: string[] = [];
  const left: string[] = [];
  await showAllFields(page);
  for (const label of await emptyRequiredFields(page)) {
    const wrap = page.locator(FIELD).filter({ has: page.locator("[class*='labelWrapper']", { hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\*?\\s*$`) }) }).first();
    const box = wrap.locator(EMPTY_BOX).first();
    if (!(await box.count())) continue; // filled by an earlier field's cascade
    await box.scrollIntoViewIfNeeded().catch(() => {});
    await box.click({ timeout: 8_000 }).catch(() => {});
    await page.waitForTimeout(800);
    const acted = await fillEditor(page, wrap, label, 1, values[label.toLowerCase()]);
    let got = "";
    for (let i = 0; acted && i < 10 && !got; i++) {
      await page.waitForTimeout(400);
      if (await wrap.locator(EMPTY_BOX).count()) continue;
      got = clean(((await wrap.locator("[class*='inputWrapper']").first().innerText().catch(() => "")) ?? "").replace(/^Empty$/, ""));
    }
    if (got) filled.push(`${label}: ${got.slice(0, 40)}`);
    else {
      await page.keyboard.press("Escape").catch(() => {});
      left.push(label);
    }
  }
  return { filled, left };
}

/**
 * Fill every required header field still empty (`values` by label, e.g. {"Vendor Name": "GP PARSIK"}), then open the
 * record again and check: only what the record kept counts, and a field still empty gets one more pass.
 */
export async function fillRecordFields(page: Page, opts: { values?: Record<string, string> } = {}): Promise<{ filled: string[]; left: string[] }> {
  const values = Object.fromEntries(Object.entries(opts.values ?? {}).map(([k, v]) => [k.toLowerCase().replace(/\s*\*$/, ""), v]));
  const first = await fieldPass(page, values);
  if (!first.filled.length && !first.left.length) return first;
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  await page.locator(FIELD).first().waitFor({ state: "visible", timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const second = await fieldPass(page, values);
  const left = new Set(second.left);
  const byField = new Map([...first.filled, ...second.filled].map((f) => [f.replace(/:.*$/, ""), f]));
  return { filled: [...byField].filter(([k]) => !left.has(k)).map(([, f]) => f), left: second.left };
}
