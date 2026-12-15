// Screenshots for the bug sheet (test-cases/Platform_Bug_Hunt.xlsx, ARTEFACTS column).
//   page:  npx tsx scripts/bug-shot.ts page <out.png> <url> "<caption>" [--mark "text"]... [--wait ms] [--full] [--top] [--vendor <state.json>]
//   card:  npx tsx scripts/bug-shot.ts card <out.png> <card.json>
// A page shot opens the URL with the saved buyer login (.auth/user.json), outlines every element whose text
// contains a --mark string, and puts a caption bar on top. A card shot draws an evidence card from
// {id, title, where, blocks: [{label, text}]} — used for bugs that only show in an API reply or the data.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const [mode, out, src, ...rest] = process.argv.slice(2);
const flag = (name: string) => rest.flatMap((a, i) => (a === name ? [rest[i + 1]] : []));
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

const browser = await chromium.launch();
try {
  if (mode === "card") {
    const card = JSON.parse(readFileSync(src, "utf8"));
    const page = await (await browser.newContext({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 1 })).newPage();
    const blocks = (card.blocks as { label: string; text: string }[])
      .map((b) => `<div class="b"><div class="l">${esc(b.label)}</div><pre>${esc(b.text)}</pre></div>`).join("");
    await page.setContent(`<html><body style="margin:0;font-family:Arial,sans-serif;background:#f4f6fa">
      <div style="background:#c62828;color:#fff;padding:12px 18px;font-size:18px;font-weight:bold">${esc(card.id)} — ${esc(card.title)}</div>
      <div style="padding:6px 18px;color:#444;font-size:13px">${esc(card.where)}</div>
      <style>.b{margin:10px 18px;background:#fff;border:1px solid #d0d6e0;border-radius:6px}.l{background:#e8edf5;padding:6px 10px;font-weight:bold;font-size:13px}
      pre{margin:0;padding:10px;font-size:13px;white-space:pre-wrap;word-break:break-word;font-family:Menlo,Consolas,monospace}</style>${blocks}
      <div style="height:12px"></div></body></html>`);
    await page.screenshot({ path: out, fullPage: true });
  } else {
    const caption = rest[0] ?? "";
    const state = flag("--vendor")[0] ?? ".auth/user.json";
    const page = await (await browser.newContext({ storageState: state, viewport: { width: Number(flag("--width")[0] ?? 1500), height: 900 } })).newPage();
    await page.goto(src, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    await page.waitForTimeout(Number(flag("--wait")[0] ?? 2500));
    for (const t of flag("--click")) {
      const tab = page.getByRole("tab", { name: t, exact: true }).first();
      const target = (await tab.isVisible().catch(() => false)) ? tab : page.getByText(t, { exact: true }).first();
      await target.click({ timeout: 8000 }).catch((e) => console.log(`click "${t}" failed: ${String(e).slice(0, 80)}`));
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(2000);
    }
    for (const q of flag("--search")) {
      const box = page.locator('input[placeholder*="earch"]:visible').first();
      await box.fill(q).catch(() => {});
      await box.press("Enter").catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(2500);
    }
    for (const t of flag("--then")) {
      await page.getByText(t, { exact: true }).first().click({ timeout: 8000 }).catch((e) => console.log(`then "${t}" failed: ${String(e).slice(0, 80)}`));
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(3000);
    }
    for (const t of [/not now/i, /got it/i]) {
      const b = page.getByRole("button", { name: t }).first();
      if (await b.isVisible().catch(() => false)) await b.click().catch(() => {});
    }
    const marks = flag("--mark");
    const found = await page.evaluate(({ marks, caption, top }) => {
      let n = 0;
      for (const m of marks) {
        // the smallest elements whose own text contains the mark
        const hits = [...document.querySelectorAll<HTMLElement>("body *")].filter((e) =>
          e.offsetParent !== null && (e.innerText || "").includes(m) && ![...e.children].some((c) => ((c as HTMLElement).innerText || "").includes(m)));
        for (const h of hits.slice(0, 6)) {
          const e = (h.closest('td,th,[role="cell"],[role="gridcell"]') as HTMLElement | null) ?? h;
          e.style.outline = "3px solid #e53935"; e.style.outlineOffset = "-3px"; e.style.background = "rgba(255,235,59,.6)"; n++; }
        hits[0]?.scrollIntoView({ block: "center" });
      }
      const bar = document.createElement("div");
      bar.textContent = caption;
      bar.setAttribute("style", `position:fixed;${top ? "top" : "bottom"}:0;left:0;right:0;z-index:2147483647;background:#c62828;color:#fff;font:bold 15px Arial;padding:8px 14px;opacity:.93`);
      document.body.appendChild(bar);
      return n;
    }, { marks, caption, top: rest.includes("--top") });
    for (let k = 0; k < 3; k++) {
      await page.waitForTimeout(700);
      const x = page.locator(".ant-popover:visible .ant-popover-close, .ant-tour-close:visible, [aria-label='Close']:visible").first();
      if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
      const b = page.getByRole("button", { name: /not now/i }).first();
      if (await b.isVisible().catch(() => false)) await b.click().catch(() => {});
    }
    await page.screenshot({ path: out, fullPage: rest.includes("--full") });
    console.log(`${out}: ${found} element(s) outlined for ${marks.length} mark(s); url ${page.url()}`);
  }
} finally {
  await browser.close();
}
