import type { Locator, Page } from "@playwright/test";
import { readView, listWords, type Control, type ScreenView } from "./view.js";
import { PLAYWRIGHT_VIEW } from "./viewSwitch.js";

/**
 * THE SCREEN AS PLAYWRIGHT'S OWN TEST AGENTS READ IT — behind a switch.
 *
 *   Home's "Playwright view" button, or UI_EXPLORE_VIEW=playwright in the
 *   server's environment (prototype/.env) — off by default (viewSwitch.ts)
 *
 * Playwright's planner / generator / healer agents see a page as its
 * accessibility tree, one element per line, indented under what it sits in
 * (a button under its row, under its table, inside its dialog), each with a
 * ref they act on. Since 1.5x that view is public: page.ariaSnapshot({ mode:
 * "ai" }) gives the tree with [ref=e12], and page.locator("aria-ref=e12") is
 * exactly that element. view.ts's header says an accessibility snapshot "has
 * no handle to act on" — the ai mode is the handle.
 *
 * With the switch on, the explorer's model reads this tree instead of the
 * flat CONTROLS list, and every click goes to the aria-ref. Everything else
 * stays: the page's text, headings, toasts, labels and open dropdown still
 * come from view.ts's readView (proof checks, "only a label" checks and the
 * stuck questions use them), and the controls are still listed as Control
 * objects — role, name, value, where — so step words, saved routes (recipes),
 * risky-click confirmation and circling detection work unchanged.
 *
 * Measured, not assumed: run benchmarks/procol-stress with the switch off and
 * on (Aanya, 13 Dec: "idts they work as good as playwright's agents").
 */
export const PW_VIEW = PLAYWRIGHT_VIEW;

/** Longest tree the model reads, in characters (the old view was ~11k with its text). */
const TREE_CHARS = Number(process.env.UI_EXPLORE_TREE_CHARS) || 20_000;

/** The ref numbers the model answers with → Playwright's aria refs, from the last read. */
let ariaRefs = new Map<number, string>();

interface Node {
  depth: number;
  role: string;
  name: string;
  attrs: Record<string, string>;
  ref?: string;
  /** text after the colon: a field's value, a cell's or a generic box's words */
  after: string;
  parent: Node | null;
  children: Node[];
  line: number;
}

// `- role "name" [attr] [attr=x]: text` — name is a JSON-ish quoted string, attrs in brackets.
const LINE = /^(\s*)- (\/?[\w-]+)(?: "((?:[^"\\]|\\.)*)")?((?: \[[^\]]*\])*)(:)?(?: (.*))?$/;

/** Parse the ai-mode snapshot into a tree (lines it cannot read are skipped, never fatal). */
export function parseAria(snapshot: string): Node[] {
  const roots: Node[] = [];
  const stack: Node[] = [];
  snapshot.split("\n").forEach((text, line) => {
    const m = LINE.exec(text);
    if (!m) return;
    const depth = m[1].length;
    const attrs: Record<string, string> = {};
    for (const a of (m[4] ?? "").matchAll(/\[([^\]=]+)(?:=([^\]]*))?\]/g)) attrs[a[1]] = a[2] ?? "true";
    let name = m[3] ?? "";
    try {
      name = m[3] ? JSON.parse(`"${m[3]}"`) : "";
    } catch {
      /* keep it as written */
    }
    let after = (m[6] ?? "").trim();
    if (/^".*"$/.test(after)) after = after.slice(1, -1);
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
    const parent = stack[stack.length - 1] ?? null;
    const node: Node = { depth, role: m[2], name, attrs, ref: attrs.ref, after, parent, children: [], line };
    if (parent) parent.children.push(node);
    else roots.push(node);
    stack.push(node);
  });
  return roots;
}

const clean = (t: string, n = 90) => t.replace(/\s+/g, " ").trim().slice(0, n);

/** All the words a node and everything under it show. */
function wordsOf(n: Node, max = 200): string {
  const out: string[] = [];
  const walk = (x: Node) => {
    if (out.join(" ").length > max) return;
    if (x.role === "/url") return;
    if (x.name) out.push(x.name);
    if (x.after) out.push(x.after);
    x.children.forEach(walk);
  };
  walk(n);
  return clean(out.join(" "), max);
}

const up = (n: Node, roles: string[]): Node | null => {
  for (let p = n.parent; p; p = p.parent) if (roles.includes(p.role)) return p;
  return null;
};

/** "e12" → 12; a ref inside a frame ("f1e3") gets a number of its own above 100000. */
function refNumber(ref: string, extra: { next: number }): number {
  const m = /^e(\d+)$/.exec(ref);
  return m ? Number(m[1]) : extra.next++;
}

const FIELD_ROLES = new Set(["textbox", "searchbox", "combobox", "spinbutton"]);

/** One node with a ref, as the explorer's Control. */
function controlOf(n: Node, ref: number, top: Node | null, dialogName: string): Control {
  let role = n.role;
  let name = n.name;
  let value: string | undefined;
  if (n.attrs.checked !== undefined) value = n.attrs.checked === "false" ? "unchecked" : "checked";
  else if (role === "checkbox" || role === "radio" || role === "switch") value = "unchecked";
  else if (n.attrs.selected) value = "selected";
  else if (FIELD_ROLES.has(role) && n.after) value = clean(n.after, 60);
  // A field with no name of its own: the words beside it (Ant draws "Select vendor" next to the input).
  if (!name && FIELD_ROLES.has(role) && n.parent) {
    const beside = n.parent.children.find((s) => s !== n && s.role === "text" && s.after);
    if (beside) name = clean(beside.after);
  }
  // A tick-box with no words: named for what it selects, as view.ts does (findByRecipe knows these names).
  if (role === "checkbox" && !name) name = up(n, ["columnheader"]) ? "select all rows" : up(n, ["row"]) ? "select this row" : "tick box";
  // A row reads as its cells' words; a cell or a plain box as its own words.
  if (role === "row" && !name) name = clean(wordsOf(n, 140), 140);
  // Only things a person reads as one item borrow the words inside them; a page section is not named
  // after everything on it.
  const oneItem = role === "cell" || role === "gridcell" || role === "button" || role === "link" || role === "tab" || role === "option" || role.startsWith("menuitem") || !!n.attrs.cursor;
  if (!name && !FIELD_ROLES.has(role)) name = clean(n.after || (oneItem ? wordsOf(n, 90) : ""));
  // An icon link with no words: where it goes.
  if (role === "link" && !name) {
    const url = n.children.find((c) => c.role === "/url")?.after;
    if (url && url.startsWith("/")) name = `link to ${url.split(/[?#]/)[0]}`;
  }
  // A table cell: role "gridcell", so a saved route finds it again by its words, not by the
  // hand-clicked-cell lookup (role "cell", named by its column) in findByRecipe.
  if (role === "cell") role = "gridcell";
  const row = up(n, ["row"]);
  const inDialog = top ? (function inside(x: Node | null): boolean { return !!x && (x === top || inside(x.parent)); })(n) : false;
  const where = inDialog && dialogName ? `in “${dialogName}”` : row && row !== n ? `row: ${clean(wordsOf(row, 70), 70)}` : undefined;
  // Dropdown lists and menus are drawn outside the dialog that opened them: never "behind" it.
  const floating = !!up(n, ["listbox", "menu", "tooltip"]) || role === "option" || role === "menuitem";
  return {
    ref,
    role,
    name: clean(name, role === "row" ? 140 : 90),
    value: value || undefined,
    disabled: n.attrs.disabled ? true : undefined,
    where,
    behind: top && !inDialog && !floating ? true : undefined,
    // explorer.ts `perform` fills an "input" straight away; a combobox is clicked open and typed into.
    tag: role === "textbox" || role === "searchbox" || role === "spinbutton" ? "input" : role,
  };
}

/**
 * Read the screen the Playwright way: the page facts from readView (text,
 * headings, toasts, labels, open list) plus Playwright's tree as the controls
 * and as what the model reads.
 */
export async function readAriaView(page: Page): Promise<ScreenView> {
  const facts = await readView(page);
  const snapshot = await page.ariaSnapshot({ mode: "ai", timeout: 15_000 });
  const roots = parseAria(snapshot);

  const all: Node[] = [];
  const walk = (n: Node) => {
    all.push(n);
    n.children.forEach(walk);
  };
  roots.forEach(walk);
  // The dialog on top: the last one in the tree.
  const top = [...all].reverse().find((n) => n.role === "dialog" || n.role === "alertdialog") ?? null;
  const dialogName = top ? clean(top.name || (top.children.find((c) => c.after || c.name) ? wordsOf(top.children.find((c) => c.after || c.name)!, 80) : ""), 80) : "";

  const refs = new Map<number, string>();
  const controls: Control[] = [];
  const extra = { next: 100_000 };
  let focused: Control | undefined;
  for (const n of all) {
    if (!n.ref) continue;
    const num = refNumber(n.ref, extra);
    refs.set(num, n.ref);
    const c = controlOf(n, num, top, dialogName);
    controls.push(c);
    if (n.attrs.active && (FIELD_ROLES.has(n.role) || n.role === "cell" || n.role === "gridcell")) focused = c;
  }
  ariaRefs = refs;

  // What the model reads: the tree, refs as plain numbers. The frame refs keep their own numbers.
  const back = new Map([...refs].map(([k, v]) => [v, k]));
  let tree = snapshot.replace(/\[ref=([\w]+)\]/g, (_m, r) => `[ref=${back.get(r) ?? r}]`);
  if (tree.length > TREE_CHARS) {
    const cut = tree.lastIndexOf("\n", TREE_CHARS);
    const more = tree.slice(cut).split("\n").length - 1;
    tree = `${tree.slice(0, cut)}\n… ${more} more lines not shown (scroll, open a narrower tab, or search to bring the part you need into view)`;
  }
  const fingerprint = hash([facts.path, facts.dialog ?? "", facts.messages.join("|"), facts.openList ? `${facts.openList.state}:${facts.openList.count}` : "", snapshot.replace(/\[ref=\w+\]/g, "")].join("\n"));
  return { ...facts, dialog: facts.dialog ?? (dialogName || undefined), controls, focused: focused ?? facts.focused, fingerprint, tree };
}

/** The screen as the model reads it with the switch on. */
export function ariaViewText(v: ScreenView): string {
  const lines = [`Address: ${v.path}`, `Page title: ${v.title || "(none)"}`];
  if (v.dialog) lines.push(`Open dialog/drawer: ${v.dialog} — elements outside the dialog node are behind it`);
  if (v.messages.length) lines.push(`Messages on screen: ${v.messages.map((m) => `“${m}”`).join(" · ")}`);
  if (v.openList) lines.push(`Open dropdown: ${listWords(v.openList)}`);
  if (v.focused) lines.push(`Typing goes to: [ref=${v.focused.ref}] ${v.focused.role} “${v.focused.name || "(no name)"}”${v.focused.value ? ` = “${v.focused.value}”` : " (empty)"}${v.openList ? "" : " — no list is open"}`);
  lines.push("", "PAGE (Playwright accessibility tree):", v.tree ?? "(could not be read)");
  return lines.join("\n");
}

/** The element a ref names, as numbered by the last readAriaView. */
export function ariaLocator(page: Page, ref: number): Locator {
  const aria = ariaRefs.get(ref);
  if (!aria) throw new Error(`there is no element [ref=${ref}] on the screen any more`);
  return page.locator(`aria-ref=${aria}`);
}

/** What the model is told about this screen, on top of brain.ts's SYSTEM. */
export const ARIA_SYSTEM = [
  ``,
  `THIS RUN READS THE SCREEN AS PLAYWRIGHT'S ACCESSIBILITY TREE (the view Playwright's own test agents use).`,
  `Where the rules above say "CONTROLS" or "VISIBLE TEXT", read the PAGE tree instead:`,
  `- One element per line, indented under what it sits in: a button under its row, under its table; fields inside`,
  `  a dialog under the dialog. Use the nesting to pick the right one of several "Edit" or "View" buttons.`,
  `- [ref=N] is the element's number: answer with "ref": N. ANY element with a ref can be clicked, including`,
  `  "generic" boxes marked [cursor=pointer] — Procol draws menus, cards and side-menu entries as plain boxes.`,
  `- States: [checked] ticked, [disabled] greyed out, [selected] the open tab, [expanded] an open dropdown or`,
  `  section, [active] has the keyboard. Words after a colon are a field's current value or an element's text.`,
  `- A row's tick-box is the "checkbox" line inside that row; the one under a columnheader selects all rows.`,
  `- When a "dialog" node is in the tree it is on top: elements outside it cannot be used until it closes.`,
  `- The tree can be long; a list or table that is cut off may need a scroll, a filter, or a search.`,
  ``,
  `Two more actions, which change nothing on the screen — use them to make sure before "done" or "fail":`,
  `  verify_text {value}        is this text visible on the screen now? (e.g. a PO number, a success message)`,
  `  verify_value {ref, value}  does this field / dropdown / tick-box hold this value now?`,
  `You are also told, after each action, about browser console errors and app calls that failed — an error`,
  `there after a save or submit usually means it did not go through.`,
].join("\n");

/**
 * What the browser said between two actions — console errors, uncaught page
 * errors, app calls that failed — the way Playwright's agents read
 * browser_console_messages and browser_network_requests after a step.
 */
const heard = new WeakMap<Page, { console: string[]; calls: string[] }>();

export function watchBrowser(page: Page): void {
  if (heard.has(page)) return;
  const box = { console: [] as string[], calls: [] as string[] };
  heard.set(page, box);
  const keep = (list: string[], s: string) => {
    s = clean(s, 160);
    if (s && !list.includes(s) && list.length < 20) list.push(s);
  };
  page.on("console", (m) => {
    if (m.type() === "error") keep(box.console, m.text());
  });
  page.on("pageerror", (e) => keep(box.console, `uncaught: ${e.message}`));
  const api = (t: string) => t === "xhr" || t === "fetch";
  const where = (u: string) => {
    try {
      return new URL(u).pathname;
    } catch {
      return u;
    }
  };
  page.on("response", (r) => {
    if (r.status() >= 400 && api(r.request().resourceType())) keep(box.calls, `${r.request().method()} ${where(r.url())} → ${r.status()}`);
  });
  page.on("requestfailed", (q) => {
    const why = q.failure()?.errorText ?? "";
    // A call cut off by leaving the page is not a failure of the app.
    if (api(q.resourceType()) && !/ERR_ABORTED|cancel/i.test(why)) keep(box.calls, `${q.method()} ${where(q.url())} → ${why || "failed"}`);
  });
}

/** Console errors and failed calls since the last ask, in words for the model; empties the box. */
export function browserNotes(page: Page): string {
  const box = heard.get(page);
  if (!box) return "";
  const parts: string[] = [];
  if (box.calls.length) parts.push(`App calls that failed: ${box.calls.slice(0, 4).join("; ")}${box.calls.length > 4 ? ` (+${box.calls.length - 4} more)` : ""}.`);
  if (box.console.length) parts.push(`Browser console errors: ${box.console.slice(0, 3).map((c) => `“${c}”`).join("; ")}${box.console.length > 3 ? ` (+${box.console.length - 3} more)` : ""}.`);
  box.calls = [];
  box.console = [];
  return parts.length ? ` ${parts.join(" ")}` : "";
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
