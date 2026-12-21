import { Page, Locator } from "@playwright/test";
import { BasePage } from "./BasePage.js";
import { recordStuck } from "../oracle/stuck.js";
import { TIMEOUTS } from "../config.js";
import { qaVendorNames, isQaVendorName, allowRealVendors, NoQaVendorError, vendorLogins, sameVendorName } from "../db/qaVendors.js";
import { failedVendorEmails, learnedVendorLogins } from "../support/learnedStore.js";
import { InlineSheet, WidgetConfig } from "../helpers/inlineSheet.js";
import { forEachSequential } from "../helpers/data.js";
import { templateChoice, scheduleMinutes, vendorCount } from "../master/params.js";
import { heal, healerEnabled } from "../ai/healer.js";

export type StageKey = "rfp" | "rfq" | "auction";

export interface ProductInput {
  searchText: string;
  quantity?: string;
}

/**
 * Stage names as the app renders them, both as `Add Stages` menu items and as
 * tab titles. Tab titles come from `getTitleForStage`, which appends a count
 * (`RFQ ${n > 0 ? n + 1 : ""}`) — so the label carries a trailing space for the
 * first stage of a kind and a number for the second. Anchored regexes such as
 * /^RFQ$/ therefore cannot be relied on for tabs.
 */
const STAGE_LABEL: Record<StageKey, RegExp> = {
  rfp: /technical stage/i,
  rfq: /\bRFQ\b/i,
  auction: /\bauction\b/i,
};

/** The option each stage kind has in a stage's "Configuration for Event" drawer. */
const STAGE_TYPE_OPTION: Record<StageKey, RegExp> = {
  rfp: /^\s*Technical Stage\s*$/i,
  rfq: /^\s*RFQ\s*$/i,
  auction: /^\s*Auction\s*$/i,
};
const STAGE_NAME: Record<StageKey, string> = { rfp: "Technical", rfq: "RFQ", auction: "Auction" };

/** Every stage kind, for reconciling what is on screen against what we want. */
const ALL_STAGES: StageKey[] = ["rfp", "rfq", "auction"];

/**
 * The eRFX event-create page. Ported from the proven procol-client-dashboard
 * e2e flow, with every interaction routed through resilient multi-candidate
 * locators and validated as it goes.
 */
export class CreateEventPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /**
   * The validation toast the quantity field showed, captured the instant it
   * was typed — not read later by a separate assertion step. An antd message
   * is gone in ~3 seconds; the rest of `addLineItems` (searching the product,
   * picking a variant, saving the drawer) easily takes 20-30s on its own, so a
   * later `expect_error` step waiting on a FRESH toast was simply too late —
   * the real rejection had already happened and faded. This is that rejection,
   * preserved for whichever step checks for it.
   */
  lastQuantityError: string | null = null;

  // ── line items (the "Manage Line Items" drawer) ───────────────────────────
  /**
   * The panel that the toolbar's `Items N` button opens.
   *
   * Everything to do with line items lives INSIDE this panel. Scoping to it is
   * what stops our locators wandering off into the page behind — that is how
   * `input.ant-select-search__field` used to resolve to the DISABLED vendor
   * picker `#participantSelection` and burn 15s clicking a dead element.
   */
  private lineItemsDrawer() {
    return this.page
      .locator(".ant-drawer-content, .ant-drawer-body, .ant-modal-content, .ant-drawer, .ant-modal, [role='dialog']")
      // Identify the drawer by its OWN combobox prompt, which exists nowhere
      // else. Filtering on /Manage Line Items/ looked right but is a trap: once
      // a template is picked the MAIN page prints "You can manage the product
      // and quantity from the Manage Line Items section", so a page-level
      // container matched, we believed the drawer was already open, never
      // clicked `Items`, and typed the product name into the project title.
      .filter({ hasText: /Search and add line items/i })
      .last();
  }

  /** True only when the panel is actually on screen — attached is not enough. */
  private async lineItemsDrawerOpen(): Promise<boolean> {
    return this.lineItemsDrawer()
      .first()
      .isVisible()
      .catch(() => false);
  }

  /** The drawer if it is open, else the whole page (so callers never crash). */
  private async lineItemsScope() {
    return (await this.lineItemsDrawerOpen()) ? this.lineItemsDrawer() : this.page.locator("body");
  }

  /**
   * Open the "Manage Line Items" panel.
   *
   * This was the missing step behind every stalled event run. The create page
   * shows `Items 0` in the toolbar and the banner "Please add line items in the
   * manage line items section and choose a template to proceed!" — but the
   * line-item combobox does not exist on the page at all. It lives in a drawer,
   * and the `Items` button is INERT until a template has been chosen (the
   * template defines the sheet schema the items are added into). Clicking
   * `Items` before a template leaves the page byte-for-byte unchanged, which is
   * exactly what we observed for the whole run.
   */
  async openLineItemsSection(): Promise<void> {
    const p = this.page;
    await this.dismissDistractions();
    if (await this.lineItemsDrawerOpen()) return; // already open

    const clicked = await this.clickIfPresent(
      [
        p.getByRole("button", { name: /items\s*\d+/i }),
        p.locator("button").filter({ hasText: /^\s*Items\s*\d+\s*$/ }),
        p.getByRole("button", { name: /manage line items/i }),
      ],
      { label: "open-line-items-drawer", timeout: TIMEOUTS.MEDIUM },
    );
    if (!clicked) await heal(p, "click the Items button in the toolbar to open the Manage Line Items panel");

    const opened = await this.lineItemsDrawer()
      .first()
      .waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM })
      .then(() => true)
      .catch(() => false);
    if (!opened) {
      throw new Error(
        "the Manage Line Items panel did not open. The toolbar `Items` button is inert until a " +
          "template is selected, so the template must be chosen before line items are added.",
      );
    }
    await this.dismissDistractions();
  }

  /**
   * Remove line items in the Manage Line Items drawer: each row's trash icon asks "Are you sure
   * to delete this line item?" (Popconfirm, okText "Delete"), then Save commits the change
   * (projectLineItem.jsx handleDeleteLineItem → deleted_line_items). Removes from the END so
   * the first items stay. Returns the row counts before and after.
   */
  async removeLineItems(count: number): Promise<{ before: number; after: number; removed: string[] }> {
    await this.openLineItemsSection();
    const drawer = this.lineItemsDrawer();
    const rows = () => drawer.getByText(/^Qty\. Requested$/);
    const before = await rows().count();
    if (before === 0) throw new Error("the Manage Line Items panel lists no line items to remove");
    if (count >= before) throw new Error(`asked to remove ${count} of ${before} line item(s) — an event must keep at least one`);
    const removed: string[] = [];
    for (let i = 0; i < count; i++) {
      const n = await rows().count();
      const trash = drawer.locator("[class*='deleteIcon']").last();
      const name = ((await drawer.locator("[class*='productHeader']").last().textContent().catch(() => "")) ?? "").replace(/\s+/g, " ").trim();
      await trash.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.SHORT }).catch(() => {});
      await trash.click({ timeout: TIMEOUTS.MEDIUM });
      const pop = this.page.locator(".ant-popover:not(.ant-popover-hidden)").filter({ hasText: /delete this line item/i }).last();
      await pop.waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM });
      await pop.getByRole("button", { name: /^\s*delete\s*$/i }).click({ timeout: TIMEOUTS.MEDIUM });
      const deadline = Date.now() + TIMEOUTS.MEDIUM;
      while (Date.now() < deadline && (await rows().count()) !== n - 1) await this.page.waitForTimeout(150);
      if ((await rows().count()) !== n - 1) throw new Error(`line item ${name || n} was not removed after confirming Delete (still ${await rows().count()} rows)`);
      removed.push(name);
    }
    const after = await rows().count();
    this.lastQuantityError = null;
    await this.saveLineItemsDrawer();
    if (this.lastQuantityError) throw new Error(`removing line items was not saved — the app said: ${this.lastQuantityError}`);
    console.log(`[create-event] removed ${removed.length} line item(s): ${before} → ${after}`);
    return { before, after, removed };
  }

  /** Commit the drawer's line items back to the sheet and wait for it to close. */
  private async saveLineItemsDrawer(): Promise<void> {
    const scope = await this.lineItemsScope();
    await this.dismissDistractions();
    await this.click([scope.getByRole("button", { name: /^save$/i }), scope.getByText(/^Save$/)], {
      label: "line-items-save",
      timeout: TIMEOUTS.MEDIUM,
    });
    await this.waitForSpinnerHidden();
    // Save is where this drawer validates quantities: an invalid one keeps the
    // drawer open and flashes "Please fill valid quantity on every line item"
    // for about three seconds. Watch for that toast while waiting for the
    // drawer to close, so a refusal is recorded instead of lost.
    const drawer = this.lineItemsDrawer().first();
    const toast = this.page.locator(".ant-message-error, .ant-notification-notice-error").first();
    const deadline = Date.now() + TIMEOUTS.LONG;
    while (Date.now() < deadline) {
      if (!(await drawer.isVisible().catch(() => false))) return;
      if (await toast.isVisible().catch(() => false)) {
        const err = await this.errorToastText(500);
        if (err) {
          this.lastQuantityError ??= err;
          console.log(`[create-event] line items not saved — the app said: ${err}`);
        }
        return;
      }
      await this.page.waitForTimeout(150);
    }
  }

  async addLineItems(products: ProductInput[]): Promise<void> {
    await this.openLineItemsSection();
    await forEachSequential(products, async (product) => {
      await this.addOneLineItem(product.searchText, product.quantity ?? "10");
    });
    await this.saveLineItemsDrawer();
  }

  /**
   * The line-item count the app itself reports in the toolbar badge (`Items 3`).
   * This is the app's own number, not ours — so it is a real oracle for "did the
   * requested number of line items actually get created?". Returns null if the
   * badge cannot be read.
   */
  async lineItemCountBadge(): Promise<number | null> {
    const text = await this.page
      .getByRole("button", { name: /items\s*\d+/i })
      .first()
      .textContent()
      .catch(() => null);
    const m = text?.match(/(\d+)/);
    return m ? Number(m[1]) : null;
  }

  private async addOneLineItem(searchText: string, quantity: string): Promise<void> {
    const p = this.page;
    // Re-assert the panel before each item: it early-returns when already open,
    // and reopens it if anything closed it between items.
    await this.openLineItemsSection();
    const scope = await this.lineItemsScope();

    // (Re)open the drawer's product combobox to reveal its 0-width search input.
    // The notification popup intermittently reappears and intercepts the click,
    // so dismiss distractions each pass and force-click as a last resort.
    let opened = false;
    for (let attempt = 0; attempt < 4 && !opened; attempt++) {
      await this.dismissDistractions();
      try {
        await this.click(
          [
            scope.getByText(/Search and add line items/i),
            scope.locator(".ant-select-selection"),
            scope.getByRole("combobox"),
          ],
          { label: "open-line-item-combobox", timeout: 3_000, force: attempt >= 2 },
        );
        opened = true;
      } catch {
        await this.page.waitForTimeout(150);
      }
    }
    if (!opened) {
      const healed = await heal(p, "click the line item product search box to open its dropdown");
      if (!healed)
        throw new Error(
          "could not open the line-item combobox inside the Manage Line Items panel" +
            (healerEnabled() ? " (the AI healer also could not do it)" : " — set UI_AI_HEAL=1 to let the AI try"),
        );
    }

    // Every candidate is restricted to an ENABLED input inside the drawer.
    const searchInput = await this.find(
      [
        scope.locator(".ant-select-open input:not([disabled])"),
        scope.locator(".ant-select-focused input:not([disabled])"),
        scope.locator("input.ant-select-search__field:not([disabled])"),
        scope.locator("[role='combobox'] input:not([disabled])"),
      ],
      { label: "line-item-search", timeout: TIMEOUTS.SHORT },
    );

    let typed = false;
    if (searchInput) {
      try {
        await searchInput.click({ timeout: 5_000 });
        await searchInput.fill(searchText);
        typed = true;
      } catch {
        /* fall through to the AI */
      }
    }
    if (!typed) {
      const healed = await heal(
        p,
        `type "${searchText}" into the line item product search box and wait for the dropdown options`,
      );
      if (!healed)
        throw new Error(
          "could not type into the line-item search box" +
            (healerEnabled() ? " (the AI healer also could not)" : " — set UI_AI_HEAL=1 to let the AI try"),
        );
    }

    // Options render in a body-level portal, OUTSIDE the drawer — page-scoped.
    //
    // Re-resolve the option at CLICK time, every attempt. The product search is
    // debounced, so the dropdown re-renders while we are looking at it: a
    // locator resolved a moment earlier points at a detached node, and clicking
    // it waits out the full 15s actionTimeout for an element that will never be
    // actionable. That was the intermittent "add_line_items: locator.click:
    // Timeout 15000ms exceeded" — nothing to do with the product, and it only
    // showed up when the search happened to refresh mid-click.
    const optionLists = () => [
      p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option']"),
      p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-dropdown-menu-item"),
      p.getByRole("option"),
      p.locator(".ant-select-item-option"),
    ];

    // Signals to compare against after the click.
    const before = await this.lineItemCountBadge();
    const chipsBefore = await scope.locator(".ant-select-selection__choice, .ant-select-selection-item").count();
    // The drawer lists what it holds as numbered rows ("1. <code> | <name>"): the one signal that
    // cannot lie about whether the pick landed.
    const drawerRows = () => scope.getByText(/^\s*\d+\.\s+\S/).count().catch(() => 0);
    const rowsBefore = await drawerRows();
    let picked = false;
    // The CLICK is what retries — up to 3 tries at getting a row to actually
    // register. Confirming it is a SEPARATE, best-effort question asked only
    // once a click has genuinely landed.
    let clickedOnce = false;
    for (let attempt = 0; attempt < 3 && !clickedOnce; attempt++) {
      // Wait for a populated list before reaching for a row — and for the search to have
      // ANSWERED: on a slow day (2026-10-22) the dropdown showed only its spinner for 10 s+,
      // the click landed on nothing, and "1 line item(s)" was reported with Items still 0.
      const list = await this.find(optionLists(), { label: "line-item-option", timeout: TIMEOUTS.SHORT });
      if (!list) {
        await this.page.waitForTimeout(300);
        continue;
      }
      const named = list.filter({ hasText: /\S/ });
      const spinner = p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-spin, .ant-select-dropdown:not(.ant-select-dropdown-hidden) .anticon-loading").first();
      const until = Date.now() + TIMEOUTS.LONG;
      while (Date.now() < until && ((await spinner.isVisible().catch(() => false)) || !(await named.count().catch(() => 0)))) await this.page.waitForTimeout(250);
      if (!(await named.count().catch(() => 0))) {
        console.log(`[create-event] the product search for "${searchText}" showed no result within ${Math.round(TIMEOUTS.LONG / 1000)}s`);
        continue;
      }
      // The drawer MERGES the same product + variant into one line (a UAT build change seen
      // 2026-10-22: three adds of the first result left ONE line with the last quantity). So the
      // option to click is the first one NOT already in the drawer; the first result only when
      // every option is already there.
      const already = ((await scope.innerText().catch(() => "")) || "").toLowerCase();
      const texts = (await list.allTextContents().catch(() => [] as string[])).map((x) => x.replace(/\s+/g, " ").trim());
      let pick = list.first();
      for (let k = 0; k < texts.length; k++) {
        const code = texts[k].match(/[A-Z0-9_]{6,}/i)?.[0]?.toLowerCase();
        const name = texts[k].toLowerCase().slice(0, 40);
        if ((code && !already.includes(code)) || (!code && name && !already.includes(name))) {
          pick = list.nth(k);
          if (k > 0) console.log(`[create-event] line item ${(before ?? 0) + 1}: "${texts[k].slice(0, 50)}" (result ${k + 1}) — the first result is already in the drawer`);
          break;
        }
      }
      clickedOnce = await pick
        .click({ timeout: 5_000, force: attempt >= 1 })
        .then(() => true)
        .catch(() => false);
      if (!clickedOnce) {
        // Detached or covered; let the list settle and look again.
        await this.page.waitForTimeout(300);
        continue;
      }
      // A successful click IS the pick. The confirmation signals below (a chip
      // in the select, a marked row) usually show at once, but they sometimes
      // do not surface within a poll on this build — and burning two more 5s
      // find attempts on a dropdown that has already served us cost ~13s per
      // successful add. So trust the click, glance once for a signal to log,
      // and let `expect_line_items` read the app's own badge after saving —
      // which is the real oracle and catches a genuine miss with a number.
      picked = true;
      const chips = await scope.locator(".ant-select-selection__choice, .ant-select-selection-item").count().catch(() => 0);
      if (chips <= chipsBefore) {
        await this.page.waitForTimeout(250);
      }
    }

    // A click that landed but showed no confirmation signal is NOT reported.
    //
    // It used to print "could not confirm the pick for "a"" on every run, and
    // that line was pure noise: this build simply doesn't render the signal it
    // was looking for, the pick works anyway, and the real check — the app's
    // own line-item tally, read by `expect_line_items` after the drawer is
    // saved — comes a few steps later and would catch a genuine miss with a
    // number. A warning nobody can act on, on every single run, trains readers
    // to ignore warnings. Only a click that never landed is worth saying.
    if (!clickedOnce) {
      console.log(`[create-event] could not click a line-item option for "${searchText}" after 3 tries`);
    }
    // The pick must show as a new numbered row in the drawer; otherwise nothing was added and
    // saying "1 line item" would be a lie that expect_line_items catches four steps later.
    const rowsDeadline = Date.now() + 8_000;
    let rowsAfter = await drawerRows();
    while (Date.now() < rowsDeadline && rowsAfter <= rowsBefore) {
      await this.page.waitForTimeout(250);
      rowsAfter = await drawerRows();
    }
    if (rowsAfter <= rowsBefore) {
      throw new Error(`no line item was added for "${searchText}": the drawer still lists ${rowsAfter} row(s) — the product search answered nothing usable within ${Math.round(TIMEOUTS.LONG / 1000)}s (not evidence about the product)`);
    }
    await this.page.waitForTimeout(250);

    // Quantity is optional here: on this build the drawer only picks products
    // and quantity is filled in the pricing sheet afterwards. Best-effort, so a
    // drawer without a qty column no longer fails the whole run.
    const qty = scope.getByRole("spinbutton").or(scope.locator("input[type='number']")).last();
    if (await qty.count()) {
      let took = true;
      await qty.fill(quantity).catch(() => {
        took = false;
      });
      await p.keyboard.press("Tab").catch(() => {});
      await this.pause(200);
      // Short wait: this validation is a client-side field check, not a
      // network round-trip, so it shows near-instantly when it shows at all.
      // A long wait here would tax every normal line-item add for a toast
      // that, on a valid quantity, never comes.
      this.lastQuantityError = await this.errorToastText(1_200).catch(() => null);
      // A number field refuses letters by not taking them: "ten" cannot be typed into it and the
      // box stays as it was. That IS the app's answer to text in a number cell (21 Oct, A17: no
      // toast came, and the check read the refusal as missing).
      const now = (await qty.inputValue().catch(() => "")).trim();
      if (!this.lastQuantityError && !/^-?\d+(\.\d+)?$/.test(quantity.trim()) && (!took || now !== quantity.trim())) {
        this.lastQuantityError = `the quantity field did not take “${quantity}” — it is a number field and accepts digits only${now ? ` (it holds ${now})` : ""}`;
      }
    }
  }

  // ── stages + title ──────────────────────────────────────────────────────────
  private createProjectButtonCandidates() {
    const p = this.page;
    return [
      p.getByRole("button", { name: /create project/i }),
      p.getByRole("button", { name: /continue|proceed|next/i }),
    ];
  }

  /**
   * Which stage tabs are on screen right now.
   */
  async currentStages(): Promise<StageKey[]> {
    const out: StageKey[] = [];
    for (const key of ALL_STAGES) {
      if (await this.page.getByRole("tab", { name: STAGE_LABEL[key] }).count()) out.push(key);
    }
    return out;
  }

  /**
   * Would the app's own `isValidStage` let this stage be added right now?
   * (projectCreation.jsx: a stage already present is filtered out of the menu,
   * and RFQ / Auction are mutually exclusive.)
   */
  private stageIsAddable(stage: StageKey, current: StageKey[]): boolean {
    if (current.includes(stage)) return false;
    if (stage === "rfq" && current.includes("auction")) return false;
    if (stage === "auction" && current.includes("rfq")) return false;
    return true;
  }

  /** The open stage `⋮` menu, identified by its own "Edit title" row. */
  private stageMenu() {
    return this.page
      .locator(".ant-dropdown:not(.ant-dropdown-hidden)")
      .filter({ hasText: /edit title/i })
      .last();
  }

  /**
   * Open a stage tab's `⋮` menu. It is an unlabelled `<span><svg/></span>` at
   * the end of the tab and its dropdown opens on HOVER, not click — so each
   * icon-bearing span in the tab is hovered from the right until the menu shows.
   */
  private async openStageMenu(stage: StageKey): Promise<boolean> {
    const p = this.page;
    const tab = p.getByRole("tab", { name: STAGE_LABEL[stage] }).first();
    if (!(await tab.count())) return false;
    const icons = tab.locator("span:has(svg), i");
    const n = await icons.count();
    for (let i = n - 1; i >= 0; i--) {
      await tab.hover({ timeout: TIMEOUTS.SHORT }).catch(() => {});
      await icons.nth(i).hover({ timeout: TIMEOUTS.SHORT }).catch(() => {});
      // Wait for the hover menu to appear rather than sampling once at 400ms:
      // a miss here costs a whole reconciliation round.
      const shown = await this.stageMenu()
        .waitFor({ state: "visible", timeout: 2_500 })
        .then(() => true)
        .catch(() => false);
      if (shown) return true;
    }
    return false;
  }

  /**
   * Open the "Add Stages" menu. Its trigger is an ICON-ONLY "+" button beside the
   * stage tabs (projectCreation.jsx:3203-3231, a hover Dropdown); "Add Stages" is
   * only the menu's group title, never a button. Stages that may not be added are
   * left OUT of the menu, and the "+" button's tooltip says why (e.g. "Remove RFQ to
   * add Auction"). Returns the offered stages, the tooltip and whether "+" is disabled.
   */
  async openAddStageMenu(): Promise<{ items: string[]; tooltip: string; buttonDisabled: boolean }> {
    // The add-stage "+" is ICON-ONLY; other "+" buttons carry text ("+ Add Evaluator" …) and must
    // never be mistaken for it.
    const plus = this.page.getByRole("button", { name: /^\s*(icon:\s*)?plus\s*$/i }).filter({ visible: true }).first();
    if (!(await plus.count())) throw new Error('no icon-only "+" (add stage) button on the create screen — it is only shown once a stage exists');
    const buttonDisabled = await plus.isDisabled().catch(() => false);
    await plus.hover({ force: true }).catch(() => {});
    const menu = this.page.locator(".ant-dropdown:not(.ant-dropdown-hidden)").filter({ hasText: /Add Stages/i }).last();
    if (!buttonDisabled) await menu.waitFor({ state: "visible", timeout: 5_000 }).catch(() => {});
    const items = (await menu.locator("[role='menuitem'], .ant-dropdown-menu-item").allInnerTexts().catch(() => [] as string[])).map((t) => t.trim()).filter(Boolean);
    // The "+" explains itself in a tooltip ("Remove RFQ to add Auction"); a stage tab's own
    // title tooltip ("Technical Stage", "RFQ") can be showing too — keep only an explanation.
    await plus.hover({ force: true }).catch(() => {});
    await this.page.waitForTimeout(700);
    const tips = (await this.page.locator(".ant-tooltip:not(.ant-tooltip-hidden) .ant-tooltip-inner").allInnerTexts().catch(() => [] as string[])).map((t) => t.trim());
    const tooltip = tips.find((t) => /remove|maximum|only|cannot|can't|not allowed|add/i.test(t) && !/^(technical stage|rfq|rfp|auction|rfi)$/i.test(t)) ?? "";
    if (!buttonDisabled && !items.length) throw new Error('the "+" add-stage menu did not open (no "Add Stages" menu appeared) — not evidence about the product');
    return { items, tooltip, buttonDisabled };
  }

  /**
   * Open a stage tab's `⋮` menu for a plan step and report what it holds.
   *
   * UI-CRE-010 checks that Delete is disabled while one stage remains; the
   * item is invisible until this hover menu is open, so a step has to be able
   * to open it and leave it open for the assertion that follows. Defaults to
   * the only/first stage tab when none is named.
   */
  async openStageMenuFor(stage?: StageKey): Promise<Array<{ label: string; disabled: boolean }>> {
    await this.dismissDistractions();
    let target = stage;
    if (!target) {
      for (const k of Object.keys(STAGE_LABEL) as StageKey[]) {
        if (await this.page.getByRole("tab", { name: STAGE_LABEL[k] }).count()) {
          target = k;
          break;
        }
      }
    }
    if (!target || !(await this.openStageMenu(target))) {
      throw new Error(`could not open the ⋮ menu on the ${target ?? "stage"} tab — no stage tab, or the hover menu did not appear`);
    }
    const items = this.stageMenu().getByRole("menuitem");
    const out: Array<{ label: string; disabled: boolean }> = [];
    for (const it of await items.all()) {
      const label = ((await it.textContent()) ?? "").replace(/\s+/g, " ").trim();
      const aria = await it.getAttribute("aria-disabled").catch(() => null);
      const cls = (await it.getAttribute("class").catch(() => "")) ?? "";
      out.push({ label, disabled: aria === "true" || /disabled/.test(cls) });
    }
    return out;
  }

  /** Delete a stage tab. Returns false when the app refuses (see ensureStages). */
  private async deleteStage(stage: StageKey): Promise<boolean> {
    const p = this.page;
    if (!(await this.openStageMenu(stage))) {
      console.log(`[create-event] could not open the stage menu on the "${stage}" tab`);
      return false;
    }
    const del = this.stageMenu().getByRole("menuitem", { name: /delete/i }).first();
    if (!(await del.count())) {
      await p.keyboard.press("Escape").catch(() => {});
      return false;
    }
    // Delete is disabled while a single stage remains; antd renders that as an
    // aria-disabled menu item that silently swallows the click.
    const aria = await del.getAttribute("aria-disabled").catch(() => null);
    const cls = (await del.getAttribute("class").catch(() => "")) ?? "";
    if (aria === "true" || /disabled/.test(cls)) {
      await p.keyboard.press("Escape").catch(() => {});
      return false;
    }
    await del.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
    await this.pause(600);
    await this.dismissDistractions();
    return !(await p.getByRole("tab", { name: STAGE_LABEL[stage] }).count());
  }

  /**
   * Add a stage through the tablist `+` -> "Add Stages" menu.
   *
   * The `+` lives in `.ant-tabs-extra-content` and is only rendered once the
   * create screen has mounted its tabs. An early `count()` check returned 0 on
   * arrival and made the whole reconciler give up before it started — so the
   * control is WAITED for, not probed.
   */
  private async addStage(stage: StageKey): Promise<boolean> {
    const p = this.page;
    const plus = p.getByRole("button", { name: /icon: plus/i }).first();
    const ready = await plus
      .waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM })
      .then(() => true)
      .catch(() => false);
    if (!ready) {
      console.log(`[create-event] add "${stage}": the tablist + control never appeared`);
      return false;
    }
    // Disabled at two stages, and while a title is being edited.
    if (await plus.isDisabled().catch(() => false)) {
      console.log(`[create-event] add "${stage}": the + control is disabled`);
      return false;
    }
    await plus.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
    // Wait for the menu to RENDER rather than guessing at 700ms. Reporting
    // "not in the Add Stages menu (offered: [])" when the menu simply had not
    // appeared yet sent the reconciler round again and again — a one-stage
    // composition was taking eight rounds, each with its own waits.
    const menu = p.locator(".ant-dropdown:not(.ant-dropdown-hidden)").last();
    await menu
      .getByRole("menuitem")
      .first()
      .waitFor({ state: "visible", timeout: TIMEOUTS.SHORT })
      .catch(() => {});
    const item = menu.getByRole("menuitem", { name: STAGE_LABEL[stage] }).first();
    if (!(await item.count())) {
      const offered = await p
        .locator(".ant-dropdown:not(.ant-dropdown-hidden)")
        .last()
        .getByRole("menuitem")
        .allTextContents()
        .catch(() => []);
      console.log(`[create-event] add "${stage}": not in the Add Stages menu (offered: ${JSON.stringify(offered)})`);
      await p.keyboard.press("Escape").catch(() => {});
      return false;
    }
    await item.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
    await this.waitForSpinnerHidden();
    // The new tab is mounted asynchronously; wait for it rather than guessing.
    await p
      .getByRole("tab", { name: STAGE_LABEL[stage] })
      .first()
      .waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM })
      .catch(() => {});
    await this.dismissDistractions();
    return (await this.currentStages()).includes(stage);
  }

  /**
   * Turn the screen's one default stage into the stage we want, directly.
   *
   * The stage body's "Event Type" control (it reads "Rank on lot" on the
   * default Auction stage) opens a "Configuration for Event" drawer whose
   * first row is the stage's own type: Auction, RFQ or Technical Stage. With
   * a single stage on screen the app lets that type change freely
   * (projectCreation.jsx: "Remove Auction to add RFQ" only applies once two
   * stages exist), so RFQ-only is one change and a Save, where adding and
   * deleting tabs took four moves (add Technical, delete Auction, add RFQ,
   * delete Technical) and about 25 seconds.
   *
   * Only used when the default stage is not one we want; returns false, having
   * changed nothing, if the control or the option is not there, so the caller
   * composes tab by tab as before.
   */
  private async switchLoneStage(desired: StageKey[]): Promise<boolean> {
    const p = this.page;
    const current = await this.currentStages();
    if (current.length !== 1 || desired.includes(current[0])) return false;
    const from = current[0];
    const target = desired[0];

    const chip = p
      .getByText(/^Event Type$/)
      .first()
      .locator("xpath=..")
      .getByRole("button")
      .first();
    if (!(await chip.waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM }).then(() => true).catch(() => false))) {
      console.log(`[create-event] no Event Type control on the ${STAGE_NAME[from]} stage — composing the stages tab by tab`);
      return false;
    }
    await this.dismissDistractions();
    await chip.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});

    const drawer = p
      .locator(".ant-drawer, [role='dialog']")
      .filter({ hasText: /Configuration for Event/i })
      .first();
    const option = drawer.locator(".pro-radio-tabs__tab").filter({ hasText: STAGE_TYPE_OPTION[target] }).first();
    const shown = await option.waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM }).then(() => true).catch(() => false);
    // The browser-notifications prompt lands on top of this drawer's type row.
    await this.dismissDistractions();
    if (!shown) {
      console.log(`[create-event] the Event Type drawer offered no ${STAGE_NAME[target]} option — composing the stages tab by tab`);
      await drawer.getByRole("button", { name: /^cancel$/i }).first().click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
      return false;
    }
    // An ordinary click, not a forced one: the drawer slides in, and Playwright
    // waits for the option to stop moving. A forced click during the slide
    // landed beside it and the stage stayed an Auction.
    await option.click({ timeout: TIMEOUTS.SHORT }).catch(async () => {
      await this.dismissDistractions();
      await option.click({ force: true, timeout: TIMEOUTS.SHORT }).catch(() => {});
    });
    const picked = await option
      .evaluate((el) => el.getAttribute("aria-checked") === "true" || /checked|active|selected/.test(el.className))
      .catch(() => false);
    if (!picked) {
      console.log(`[create-event] the ${STAGE_NAME[target]} option would not select — composing the stages tab by tab`);
      await drawer.getByRole("button", { name: /^cancel$/i }).first().click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
      return false;
    }
    await drawer.getByRole("button", { name: /^save$/i }).first().click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
    await drawer.waitFor({ state: "hidden", timeout: TIMEOUTS.MEDIUM }).catch(() => {});
    await p
      .getByRole("tab", { name: STAGE_LABEL[target] })
      .first()
      .waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM })
      .catch(() => {});

    const now = await this.currentStages();
    if (now.length === 1 && now[0] === target) {
      console.log(`[create-event] switched the first stage from ${STAGE_NAME[from]} to ${STAGE_NAME[target]} in its Event Type settings, with no tabs added or deleted`);
      return true;
    }
    console.log(
      `[create-event] the ${STAGE_NAME[from]} stage did not become ${STAGE_NAME[target]} (on screen: ${now.join(", ") || "none"}) — composing the stages tab by tab`,
    );
    // Leave nothing half-open for the reconciler.
    if (await drawer.isVisible().catch(() => false)) {
      await drawer.getByRole("button", { name: /^cancel$/i }).first().click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
    }
    return false;
  }

  /**
   * Compose the project's stages EXACTLY, then verify it.
   *
   * The app's rules (projectCreation.jsx `isValidStage` / `getDropdownMenu` /
   * `getTabBarExtraContent`) make this a dance rather than a set of clicks:
   *   - the create screen arrives with ONE default stage tab: Auction;
   *   - the `+` menu lists only stages that are still valid — a stage already
   *     present is hidden, and RFQ and Auction exclude each other outright
   *     ("Remove Auction to add RFQ");
   *   - `+` is disabled once two stages exist (two is the maximum);
   *   - a tab's `⋮` Delete is DISABLED while only one stage remains.
   * So RFQ-only took four moves: add Technical (to unlock Delete), delete
   * Auction, add RFQ, delete Technical. It now goes straight there first —
   * switchLoneStage() changes the default stage's type in its settings — and
   * the moves below only add a second stage, or recover if that switch fails.
   *
   * This used to be a best-effort `ensureStageTabs` that skipped whatever the
   * menu did not offer and logged `stage "rfq" is not offered`. Every RFQ flow
   * then silently published an AUCTION event on the leftover default tab, and
   * rfp_only published a technical stage next to an untouched auction stage —
   * which is what produced "Please select a valid column for savings", since
   * that orphan auction stage had no template and so no savings column.
   */
  async ensureStages(desired: StageKey[]): Promise<void> {
    if (!desired.length) throw new Error("ensureStages needs at least one stage");
    if (desired.includes("rfq") && desired.includes("auction")) {
      throw new Error(
        "Procol does not allow an RFQ stage and an Auction stage in the same project — " +
          'isValidStage() rejects it and the UI says "Remove Auction to add RFQ". An ' +
          "RFQ-then-auction event is produced by converting a published RFQ event to an " +
          "auction, not by composing both stages at create time.",
      );
    }
    if (desired.length > 2) {
      throw new Error(`a project holds at most 2 stages, ${desired.length} requested`);
    }

    await this.dismissDistractions();
    // Nothing can be reconciled until the tab bar exists.
    await this.page
      .getByRole("tab")
      .first()
      .waitFor({ state: "visible", timeout: TIMEOUTS.LONG })
      .catch(() => {});

    // Straight to the right type when the default stage is not one we want.
    await this.switchLoneStage(desired);

    let stalled = 0;
    for (let round = 0; round < 10; round++) {
      const current = await this.currentStages();
      const missing = desired.filter((s) => !current.includes(s));
      const extra = current.filter((s) => !desired.includes(s));
      // Said only while something is still to change, so a layout that is
      // already right is not reported as a round of adding and removing tabs.
      if (!missing.length && !extra.length) break;
      console.log(
        `[create-event] stages round ${round}: on screen [${current.join(", ") || "none"}], want [${desired.join(", ")}]`,
      );

      // Add what we still need, while there is room and the app allows it.
      const addable = missing.find((s) => this.stageIsAddable(s, current));
      if (addable && current.length < 2 && (await this.addStage(addable))) {
        stalled = 0;
        continue;
      }

      // Otherwise drop a stage we do not want (needs two present for Delete).
      //
      // WHICH one matters. Taking `extra[0]` ping-ponged forever: reaching
      // RFQ-only means parking a Technical stage to unlock Delete, and
      // `extra[0]` was that very Technical stage — so each round added it and
      // the next round deleted it again, never touching the Auction stage that
      // was actually blocking RFQ. Remove the blocker first.
      const blocking = extra.find((s) => missing.some((m) => !this.stageIsAddable(m, [s])));
      const victim = blocking ?? extra[0];
      if (extra.length && current.length > 1 && (await this.deleteStage(victim))) {
        stalled = 0;
        continue;
      }

      // Stuck: the one stage on screen is unwanted AND blocks what we need, but
      // Delete is disabled at one stage. Park a throwaway stage to unlock it.
      if (extra.length && current.length === 1) {
        const filler = ALL_STAGES.find((s) => this.stageIsAddable(s, current));
        if (filler && (await this.addStage(filler))) {
          stalled = 0;
          continue;
        }
      }
      // A round that changed nothing is usually the screen still settling, so
      // give it a moment and try again before declaring the layout impossible.
      if (++stalled >= 3) break;
      await this.pause(1_000);
    }

    const final = await this.currentStages();
    const ok = final.length === desired.length && desired.every((s) => final.includes(s));
    if (!ok) {
      throw new Error(
        `stage composition failed: wanted [${desired.join(", ")}] but the create screen shows ` +
          `[${final.join(", ") || "none"}]. Auction is the default stage, Delete is disabled ` +
          `while one stage remains, and RFQ/Auction are mutually exclusive.`,
      );
    }

    // Deleting a tab can leave the Tabs with no rendered panel: the delete
    // handler picks a new currentStageId, but the panel does not always remount,
    // and the stage body came back completely BLANK — no template picker, no
    // sheet, so publish had nothing to submit and simply never navigated.
    // Selecting the tab explicitly forces the panel to render.
    await this.switchToStageTab(STAGE_LABEL[desired[0]]);
    const bodyReady = await this.page
      .getByRole("button", { name: /select templates?/i })
      .or(this.page.getByText(/select templates?/i))
      .first()
      .waitFor({ state: "visible", timeout: TIMEOUTS.LONG })
      .then(() => true)
      .catch(() => false);
    if (!bodyReady) {
      throw new Error(
        `the "${desired[0]}" stage panel rendered empty after composing stages [${final.join(", ")}] — ` +
          "no template picker appeared, so there is nothing to configure or publish.",
      );
    }

    console.log(`[create-event] stages composed: [${final.join(", ")}]`);
  }

  async createProjectWithStages(stages: StageKey[]): Promise<void> {
    if (!stages.length) throw new Error("createProjectWithStages needs at least one stage");
    // The older build opened a "Create Project" dialog with a stage checkbox
    // list. The current build drops straight onto a tab-based create screen with
    // no such button, and insisting on it threw before anything else could run.
    const dialog = await this.clickIfPresent(this.createProjectButtonCandidates(), {
      label: "create-project-open",
      timeout: TIMEOUTS.SHORT,
    });
    if (!dialog) {
      await this.ensureStages(stages);
      return;
    }
    await this.pause(500);

    // Reconcile each stage checkbox to the desired selection.
    for (const key of ALL_STAGES) {
      const menuItem = this.page.getByRole("menuitem", { name: STAGE_LABEL[key] });
      const checkbox = menuItem.getByRole("checkbox");
      const present = await checkbox.count();
      if (!present) continue;
      const want = stages.includes(key);
      const isChecked = await checkbox.isChecked().catch(() => false);
      if (want && !isChecked) await checkbox.check({ timeout: TIMEOUTS.SHORT }).catch(() => {});
      if (!want && isChecked) await checkbox.uncheck({ timeout: TIMEOUTS.SHORT }).catch(() => {});
    }

    await this.click(this.createProjectButtonCandidates(), { label: "create-project-confirm", timeout: TIMEOUTS.MEDIUM });
    await this.waitForSpinnerHidden();
  }

  async setTitle(title: string): Promise<void> {
    const p = this.page;
    await this.fill(
      [
        p.getByRole("textbox", { name: /enter the title of (the|this)/i }),
        p.getByPlaceholder(/enter the title/i),
      ],
      title,
      { label: "project-title", timeout: TIMEOUTS.MEDIUM },
    );
  }

  // ── templates + sheet ────────────────────────────────────────────────────────
  /**
   * The stage's own template picker: "Select Templates", plural, always. The singular "Template: Select
   * Template ▾" on a Technical stage is the Vendor Assessment's questionnaire picker, a different control;
   * matching it failed expect_template_selected on a stage whose template was applied (27 Oct, plan-mvpo4yu0:
   * "Item Template: Test" on screen, reported as "the stage still offers 'Select Templates'").
   */
  private selectTemplatesButtonCandidates() {
    const p = this.page;
    return [
      p.getByRole("button", { name: /select templates\b/i }),
      p.getByText(/select templates\b/i),
    ];
  }

  /**
   * Template rows inside the OPEN template dropdown.
   *
   * The old code fell back to a bare `getByRole("menuitem")`, which matched the
   * LEFT NAV first ("clara", "Intake", "Events", ...) — so "pick a template"
   * navigated away from the create page entirely. The dropdown's own first row
   * is a search box, so rows containing an input are excluded too.
   */
  private templateItemCandidates() {
    const p = this.page;
    return [p.getByTestId(/^template-item-/), this.templateRows(), p.locator("[data-template-name]")];
  }

  /**
   * The selectable template rows in the OPEN dropdown.
   *
   * Scoped with `:visible` rather than `.last()`: antd leaves earlier dropdowns
   * in the DOM, and picking the last one landed on a stale hidden menu whose
   * rows could never be clicked. The dropdown's own first row is a search box,
   * so rows containing an input are excluded — clicking that row does nothing
   * and the flow then waits forever on a template that was never applied.
   */
  private templateRows() {
    const p = this.page;
    return p
      .locator(".ant-dropdown:visible, .ant-select-dropdown:visible")
      .locator(".ant-dropdown-menu-item, [role='menuitem'], .ant-select-item-option")
      .filter({ hasNot: p.locator("input") });
  }

  /** Template names currently offered — the basis for choosing one by name. */
  async availableTemplates(): Promise<string[]> {
    const rows = await this.templateRows().allTextContents();
    return rows.map((t) => t.trim()).filter(Boolean);
  }

  /**
   * Pick a template and PROVE it was applied.
   *
   * The old version clicked "Select Templates" exactly once and then waited for
   * a row. When that click was swallowed — a notification strip over the
   * button, or the control not yet mounted after a stage switch — no dropdown
   * ever opened, so the wait timed out and the run "got stuck on the
   * templates". Now: open with retries, verify real rows are on screen, click,
   * and confirm the picker stopped saying "Select Templates". Nothing
   * downstream (the sheet, the Items drawer, publish) works without this, so it
   * is worth being loud about instead of drifting on.
   *
   * @param preferred substring of the wanted template's name; the first row
   *        wins when it is absent or matches nothing.
   */
  /**
   * The template Procol has already set on this tab, or "". An event made from a PR opens with one
   * ("Templates: test 1 ▾") and no "Select Templates" button at all, so opening the picker failed
   * four times over (27 Oct, PR → RFQ stopped at select_template).
   */
  async templateAlreadyChosen(tries = 10): Promise<string> {
    // "Templates" (an RFQ) or "Item Template" (a Technical stage made from a PR) — never the Vendor
    // Assessment's "Template:", which has a colon.
    const label = this.page.getByText(/^\s*(item\s+)?templates?\s*$/i).filter({ visible: true }).first();
    for (let i = 0; i < tries; i++) {
      if (await this.page.getByRole("button", { name: /select templates\b/i }).filter({ visible: true }).count().catch(() => 0)) return "";
      // The button right after the label is the template control; "Add Columns" there means it has not drawn yet.
      const name = (await label.locator("xpath=following::button[1]").innerText({ timeout: 1_000 }).catch(() => "")).replace(/\s+/g, " ").trim();
      if (name && !/select templates?\b|add columns/i.test(name)) return name;
      await this.page.waitForTimeout(500);
    }
    return "";
  }

  async selectTemplate(preferred?: string): Promise<string> {
    const p = this.page;
    await this.waitForSpinnerHidden();
    // Already set by Procol and the case names none (or names this one): that is the template. Another
    // named template is still picked.
    const already = await this.templateAlreadyChosen(preferred ? 3 : 10);
    if (already && (!preferred || already.toLowerCase().includes(preferred.toLowerCase()))) {
      console.log(`[template] Procol has already set the template "${already}" on this screen — keeping it`);
      return already;
    }

    let opened = false;
    for (let attempt = 0; attempt < 4 && !opened; attempt++) {
      await this.dismissDistractions();
      // On a long stage the picker sits below the fold. Playwright auto-scrolls
      // for a normal click, but a FORCED click does not — and the retry path
      // forces — so an off-screen control was being "clicked" at coordinates
      // nothing occupied. Scroll it in first, every attempt.
      await this.page
        .getByRole("button", { name: /select templates\b/i })
        .first()
        .scrollIntoViewIfNeeded({ timeout: TIMEOUTS.SHORT })
        .catch(() => {});
      // A template Procol already set shows as a button carrying ITS name ("test4567 ▾"), not "Select Templates" —
      // to pick another one, that button opens the list (14 Dec: a named template on DEMO's PR screen never opened)
      const current = already ? [p.getByRole("button", { name: new RegExp(already.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 40), "i") }).first()] : [];
      await this.clickIfPresent([...current, ...this.selectTemplatesButtonCandidates()], {
        label: "open-templates",
        force: attempt >= 1,
        timeout: TIMEOUTS.SHORT,
      });
      opened = await this.templateRows()
        .first()
        .waitFor({ state: "visible", timeout: 4_000 })
        .then(() => true)
        .catch(() => false);
      if (!opened) {
        // Close whatever half-open state we are in before trying again.
        await p.keyboard.press("Escape").catch(() => {});
        await this.pause(500);
      }
    }
    // Opened, but with nothing in it: Procol offered no templates on this tab.
    // That is what the screen holds, not a control that failed to respond —
    // and no amount of clicking (or asking the AI) adds a template to it.
    if (!opened) {
      await this.clickIfPresent(this.selectTemplatesButtonCandidates(), { label: "open-templates", timeout: TIMEOUTS.SHORT });
      const emptyMenu = await p
        .locator(".ant-dropdown:visible")
        .filter({ has: p.locator("input") })
        .count()
        .catch(() => 0);
      if (emptyMenu && !(await this.templateRows().count().catch(() => 0))) {
        await p.keyboard.press("Escape").catch(() => {});
        throw new Error(
          "the template list on this tab opened empty — Procol offered no templates to choose, and nothing on this " +
            "tab (sheet, line items, publish) works without one",
        );
      }
    }
    if (!opened) {
      const healed = await heal(p, "click the Select Templates control to open the template list");
      if (healed) {
        opened = await this.templateRows()
          .first()
          .waitFor({ state: "visible", timeout: 4_000 })
          .then(() => true)
          .catch(() => false);
      }
    }
    if (!opened) {
      throw new Error(
        "the template list never opened — the `Select Templates` control did not respond after four " +
          "attempts, and nothing on this screen (sheet, line items, publish) works without a template.",
      );
    }

    const names = await this.availableTemplates();
    const rows = this.templateRows();
    let index = 0;
    if (preferred) {
      const want = preferred.trim().toLowerCase();
      const found = names.findIndex((n) => n.toLowerCase().includes(want));
      if (found >= 0) index = found;
      else console.log(`[create-event] template "${preferred}" not offered (have: ${names.join(", ")}) — taking the first`);
    } else {
      // A technical (RFP) stage needs a questionnaire template — a buy/pricing one has no
      // evaluator controls (23 Oct, B08: "BuyBuy Template" first on a technical-only event, and
      // "no evaluator could be assigned"). Prefer the first that does not read as pricing.
      const active = ((await p.locator("[role='tab'][aria-selected='true'], .ant-tabs-tab-active").first().textContent().catch(() => "")) || "").trim();
      if (/\b(rfp|rfi|technical)\b/i.test(active)) {
        const q = names.findIndex((n) => !/\b(buy|pricing|price|rfq|auction)\b/i.test(n));
        if (q >= 0) index = q;
      }
    }
    const chosen = names[index] ?? "(unnamed)";
    await rows.nth(index).click({ timeout: TIMEOUTS.MEDIUM });
    // Switching from a template Procol already set asks "Do you really want to change the template?" — confirm it, or
    // the old template stays and the open dialog blocks everything after (14 Dec, FLOW-M3WWET: Publish not clickable)
    const confirm = this.page.locator(".ant-modal-confirm, .ant-modal, .ant-popover").filter({ hasText: /change the template/i }).getByRole("button", { name: /^\s*(yes|ok|confirm|change)\s*$/i }).first();
    if (await confirm.waitFor({ state: "visible", timeout: 4_000 }).then(() => true).catch(() => false)) {
      await confirm.click({ timeout: TIMEOUTS.MEDIUM }).catch(() => {});
      console.log("[template] confirmed the template change");
      await this.waitForSpinnerHidden();
    }
    await this.waitForSpinnerHidden();

    // Applied means EITHER the trigger stopped offering a choice OR the sheet
    // the template defines has rendered. Waiting only for the trigger to vanish
    // was too strict: applying a template is a network round-trip, and on a slow
    // response the button lingers a moment after the schema has already
    // arrived — which failed the step on an event that was perfectly fine.
    const gone = p.getByRole("button", { name: /select templates\b/i }).first();
    const sheet = p.locator("[data-testid^='sheet-header-'], .data-grid-container").first();
    const applied = await Promise.race([
      gone.waitFor({ state: "hidden", timeout: TIMEOUTS.LONG }).then(() => true),
      sheet.waitFor({ state: "visible", timeout: TIMEOUTS.LONG }).then(() => true),
    ]).catch(() => false);
    if (!applied) {
      throw new Error(
        `clicking the template "${chosen}" did not apply it — the picker still offers "Select Templates", ` +
          "so the pricing sheet and the Items drawer will both stay inert.",
      );
    }
    console.log(`[create-event] template applied: ${chosen}${names.length > 1 ? ` (of ${names.length} offered)` : ""}`);
    return chosen;
  }

  /**
   * The keys of the pricing sheet's header row, as rendered.
   *
   * `sheet-header-<key>` testids are the template's widget keys made visible,
   * which is what "the sheet schema comes from the template" means on screen.
   * Returns [] when no sheet has rendered — an observation, not an error.
   */
  async sheetHeaderKeys(): Promise<string[]> {
    await this.waitForSpinnerHidden();
    return this.page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid^="sheet-header-"]'))
        .map((el) => (el.getAttribute("data-testid") || "").replace("sheet-header-", ""))
        .filter((k) => k && !["row_key", "delete"].includes(k)),
    );
  }

  /** The template name the stage now shows, or null when the picker is still offering a choice. */
  async appliedTemplateName(): Promise<string | null> {
    if (await this.templatePickerPresent()) return null;
    const named = await this.templateAlreadyChosen(2);
    if (named) return named;
    const trigger = this.page.locator("[class*='templateName'], [data-testid*='template-name'], [class*='selectedTemplate']").first();
    const text = (await trigger.textContent().catch(() => null))?.replace(/\s+/g, " ").trim();
    return text || "(applied — name not displayed)";
  }

  /** Switch to a stage tab (multi-stage layout). Firm click, tolerant if absent. */
  async switchToStageTab(label: RegExp): Promise<void> {
    await this.dismissDistractions();
    await this.clickIfPresent(
      [
        this.page.getByRole("tab", { name: label }),
        this.page.locator('[data-testid="project-stage-tabs"]').getByText(label),
        this.page.getByText(label),
      ],
      { label: "stage-tab", timeout: TIMEOUTS.MEDIUM },
    );
    await this.waitForSpinnerHidden();
    await this.pause(500);
  }

  /** True if this stage still needs a template picked (vs one already applied). */
  private async templatePickerPresent(): Promise<boolean> {
    return !!(await this.find(this.selectTemplatesButtonCandidates(), { timeout: 4_000, label: "template-picker" }));
  }

  /**
   * Open the template picker, select the first available template, and capture
   * its schema from the /templates/ GET response to extract creator widgets.
   */
  async selectFirstTemplateAndExtractWidgets(): Promise<Record<string, WidgetConfig>> {
    await this.waitForSpinnerHidden();
    // A later stage may inherit a template already — no picker to click.
    if (!(await this.templatePickerPresent())) {
      return this.extractWidgetsFromRenderedSheet();
    }
    const responsePromise = this.page.waitForResponse(
      (r) => r.url().includes("/templates/") && r.request().method() === "GET" && r.status() === 200,
      { timeout: TIMEOUTS.XLONG },
    );

    await this.selectTemplate(templateChoice());

    let widgets: Record<string, WidgetConfig> = {};
    try {
      const res = await responsePromise;
      const json = (await res.json()) as Record<string, unknown>;
      widgets = InlineSheet.extractCreatorWidgets(json);
    } catch {
      // Response race missed; fall through to reading the rendered sheet.
    }
    await this.waitForSpinnerHidden();
    if (!Object.keys(widgets).length) {
      // Losing the /templates/ response race used to leave `widgets` empty,
      // which made `fillSheet` a silent no-op: Price and Quantity Available
      // stayed blank and the publish was rejected with no explanation. The
      // rendered sheet carries the same schema in its cell testids, so read it.
      widgets = await this.extractWidgetsFromRenderedSheet();
      console.log(`[create-event] template response not captured; read ${Object.keys(widgets).length} widget(s) from the sheet`);
    }
    if (!Object.keys(widgets).length) {
      throw new Error(
        "no fillable sheet widgets could be determined for this template — neither the /templates/ " +
          "response nor the rendered sheet produced any creator columns, so the sheet cannot be filled.",
      );
    }
    return widgets;
  }

  /**
   * When a stage inherits a template (no picker), derive widget configs from the
   * already-rendered sheet so we can still fill it. Reads `sheet-cell-1-{key}`
   * testids and their `data-celltype`. Returns {} if nothing fillable renders.
   */
  private async extractWidgetsFromRenderedSheet(): Promise<Record<string, WidgetConfig>> {
    await this.waitForSpinnerHidden();
    const keyTypes = await this.page.evaluate(() => {
      const out: Record<string, string> = {};
      document.querySelectorAll('[data-testid^="sheet-cell-1-"]').forEach((el) => {
        const tid = el.getAttribute("data-testid") || "";
        const key = tid.replace("sheet-cell-1-", "");
        if (!key || ["row_key", "delete"].includes(key)) return;
        out[key] = el.getAttribute("data-celltype") || "number";
      });
      return out;
    });
    const widgets: Record<string, WidgetConfig> = {};
    for (const [key, type] of Object.entries(keyTypes)) widgets[key] = { key, type };
    return widgets;
  }

  /** Select the first available template WITHOUT expecting a pricing sheet (used for technical/RFP stages). */
  /** Kept for callers that do not care which template — honours UI_TEMPLATE. */
  async selectFirstTemplate(): Promise<void> {
    await this.selectTemplate(templateChoice());
  }

  /**
   * Technical stage: assign the first available evaluator to EVERY line item.
   * Each line item shows an `evaluator-add-button`; clicking it opens a picker
   * whose options are `evaluator-option-*`. No typing needed (typing a query
   * can filter out the only evaluator). Returns how many were assigned.
   */
  /**
   * The "Vendor Assessment" section on a technical (RFP) stage — the vendor
   * questionnaire, rendered as its own `_rfiSectionWrapper_` with a
   * `Template: Select Template` dropdown, an `Add Evaluator` button, and a grid
   * whose question column is `rfi_question` ("Specification").
   */
  private vendorAssessmentSection() {
    return this.page
      .locator("[class*='rfiSectionWrapper']")
      .filter({ hasText: /vendor assessment/i })
      .first();
  }

  /**
   * Every RFI section on a technical stage.
   *
   * A technical stage does NOT have one questionnaire — it has one per line
   * item PLUS a global one:
   *
   *   Vendor Assessment    Template: Select Template   + Add Evaluator
   *   AAC BLOCKS           Item Template: Select Template
   *   BACK FILLING         Item Template: Select Template
   *
   * Handling only the global section left every per-item template unset, and
   * the event could still publish — so events went out with empty item
   * questionnaires, which is worse than a hard failure because nobody notices.
   */
  private rfiSections() {
    return this.page.locator("[class*='rfiSectionWrapper']");
  }

  /**
   * Rows in one RFI section that the app would reject.
   *
   * Matching the app's own rule rather than a stricter one: `validateStage`
   * flags a row that has a DESCRIPTION but no QUESTION. Every grid also carries
   * a trailing blank row for adding the next entry — that row has neither, is
   * perfectly legal, and treating it as a gap made the journey fail on a
   * section the app was happy with. Separately, a section with no question
   * anywhere trips `isEntireGlobalSectionEmpty`, so that case reports row 0.
   */
  private async unansweredRows(section: Locator): Promise<number[]> {
    const questions = section.locator('[data-celltype="rfi_question"]:not([data-testid^="sheet-header"])');
    const descriptions = section.locator('[data-celltype="rfi_description"]:not([data-testid^="sheet-header"])');
    const total = await questions.count();
    const bad: number[] = [];
    let anyQuestion = false;
    for (let i = 0; i < total; i++) {
      const q = ((await questions.nth(i).textContent().catch(() => "")) ?? "").trim();
      const d = ((await descriptions.nth(i).textContent().catch(() => "")) ?? "").trim();
      if (q) anyQuestion = true;
      else if (d) bad.push(i); // described but unanswered — the app rejects this
    }
    if (!anyQuestion && total > 0 && !bad.length) bad.push(0);
    return bad;
  }

  /**
   * Give every RFI section a template, and fill anything left blank.
   *
   * A section whose trigger still reads "Select Template" has none applied;
   * once one is chosen the trigger shows the template's name instead, which is
   * how we tell the difference without tracking state.
   */
  async fillVendorAssessment(): Promise<void> {
    const p = this.page;
    const sections = this.rfiSections();
    const count = await sections.count();
    if (!count) {
      console.log("[create-event] no RFI sections on this stage");
      return;
    }

    let applied = 0;
    let filled = 0;
    for (let i = 0; i < count; i++) {
      const section = sections.nth(i);
      const title =
        ((await section.locator("h2, h3").first().textContent().catch(() => "")) ?? "").trim() || `section ${i + 1}`;

      // 1 · template, if this section still offers to pick one
      const trigger = section.locator("[class*='templateName']").first();
      if (await trigger.count()) {
        const label = ((await trigger.textContent().catch(() => "")) ?? "").trim();
        if (/select template/i.test(label)) {
          await trigger.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.SHORT }).catch(() => {});
          await trigger.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
          await this.pause(700);
          const item = await this.find(this.templateItemCandidates(), {
            label: `rfi-template:${title}`,
            timeout: TIMEOUTS.SHORT,
          });
          if (item) {
            await item.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
            await this.waitForSpinnerHidden();
            await this.pause(600);
            applied++;
          } else {
            await p.keyboard.press("Escape").catch(() => {});
            console.log(`[create-event] no template offered for RFI section "${title}"`);
          }
        }
      }

      // 2 · anything the template did not fill
      const empty = await this.unansweredRows(section);
      if (empty.length) {
        const grid = section.locator(".data-grid-container").first();
        if (await grid.count()) {
          const sheet = new InlineSheet(p, grid);
          for (const row of empty) {
            await sheet.fillCell(row, "rfi_question", { key: "rfi_question", type: "text" }, `QA specification ${row + 1}`);
            filled++;
          }
        }
      }
    }

    // Prove it: nothing may be left blank anywhere.
    const stillEmpty: string[] = [];
    for (let i = 0; i < (await sections.count()); i++) {
      const section = sections.nth(i);
      const title = ((await section.locator("h2, h3").first().textContent().catch(() => "")) ?? "").trim() || `section ${i + 1}`;
      const empty = await this.unansweredRows(section);
      if (empty.length) stillEmpty.push(`${title} (${empty.length})`);
    }
    console.log(
      `[create-event] RFI sections: ${count} · templates applied: ${applied} · questions typed: ${filled}` +
        (stillEmpty.length ? ` · STILL EMPTY: ${stillEmpty.join(", ")}` : ""),
    );
    if (stillEmpty.length) {
      throw new Error(
        `these RFI sections still have blank questions: ${stillEmpty.join(", ")}. A technical stage can ` +
          "publish in this state, so the event would go out with an empty questionnaire.",
      );
    }
  }

  async assignEvaluatorToAllLineItems(): Promise<number> {
    const p = this.page;
    const buttons = p.getByTestId("evaluator-add-button");
    let assigned = 0;
    let index = 0;

    for (let guard = 0; guard < 40; guard++) {
      const count = await buttons.count();
      if (!count || index >= count) break;

      // A line item's evaluator control below the fold counts as not visible until it is
      // scrolled to (21 Oct, A02: 2 line items, only the first got an evaluator, and the app
      // refused to publish "Please add Evaluator to all the line items in the Technical Stage").
      await buttons.nth(index).scrollIntoViewIfNeeded({ timeout: 2_000 }).catch(() => {});
      if (!(await buttons.nth(index).isVisible().catch(() => false))) {
        index++;
        continue;
      }
      const opened = await this.openEvaluatorPicker(index);
      if (!opened) {
        console.log(`[create-event] the evaluator picker would not open for control ${index + 1}`);
        index++;
        continue;
      }

      // The run's OWN account as evaluator, so the run can score the technical answers itself (29 Oct: the
      // first name in the list was a real M3M person, Satish Kumar Kaushik; Procol then let only him score —
      // is_allowed_to_evaluate false for the run, no "Submit Score"). UI_EVALUATOR names someone else.
      // Procol's evaluator list never offers the account that makes the event (29 Oct: get_all_users with
      // include_current_user=false — PROCOL DEMO lists only Satish Kumar Kaushik), and evaluate_technical signs in as
      // whoever is assigned. So no search by default: searching for the run's own account only cost time on every run.
      const self = (process.env.UI_EVALUATOR || "").trim();
      const search = this.evaluatorPanel().getByPlaceholder(/search users/i).first();
      let searched = false;
      if (self && (await search.isVisible().catch(() => false))) {
        await search.fill(self).catch(() => {});
        await this.pause(1_500);
        searched = true;
      }
      // 14 Dec: ONLY a QA or Procol Support account is ever picked. On PROCOL DEMO the list offers a real M3M person
      // (Satish Kumar Kaushik) first; picking "the first user offered" put a real person on our event (13 Dec, RFX-22820).
      // No QA evaluator offered → nobody is picked; Publish then refuses for the missing evaluator, and the case says so.
      const QA_PERSON = /^\s*(qa[\s_]|procol\s+support\b)/i;
      const wanted = self ? new RegExp(self.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*"), "i") : QA_PERSON;
      let picked = await this.pickFirstNamedOption("evaluator", undefined, wanted);
      if (!picked) {
        // Once more from a freshly opened picker: a list that never finished loading is not an empty one.
        await p.keyboard.press("Escape").catch(() => {});
        await this.pause(600);
        if (await this.openEvaluatorPicker(index)) picked = await this.pickFirstNamedOption("evaluator", undefined, wanted);
      }
      if (!picked) {
        await p.keyboard.press("Escape").catch(() => {});
        console.log(`[create-event] no QA evaluator offered for control ${index + 1} (only real people) — none picked; a QA planner user is needed on this company`);
        index++;
        continue;
      }
      assigned++;
      await p.keyboard.press("Escape").catch(() => {});
      await this.pause(400);
      await this.dismissDistractions();

      // Some builds remove the add-button once satisfied and some keep it. If
      // it is still there, this control is done and we move on — otherwise the
      // indices have shifted and the same index is now the next control.
      const after = await buttons.count();
      if (after >= count) index++;
    }

    console.log(`[create-event] evaluator assigned to ${assigned} control(s)`);
    return assigned;
  }

  /** The "Search users" panel the evaluator button opens, identified by its input. */
  private evaluatorPanel() {
    const p = this.page;
    return p
      .locator(".ant-dropdown:visible, .ant-select-dropdown:visible, .ant-popover:visible")
      .filter({ has: p.getByPlaceholder(/search users/i) })
      .last();
  }

  /**
   * Open the evaluator picker for one control, and confirm it is open.
   *
   * Re-resolving the button on every attempt matters: applying the Vendor
   * Assessment template re-renders that whole section, so a locator captured
   * before it detaches — and the old code swallowed the resulting click error,
   * leaving a run that reported "no selectable user" when in truth nothing had
   * ever been clicked.
   */
  private async openEvaluatorPicker(index: number): Promise<boolean> {
    const p = this.page;
    for (let attempt = 0; attempt < 3; attempt++) {
      const btn = p.getByTestId("evaluator-add-button").nth(index);
      await this.dismissDistractions();
      await btn.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.SHORT }).catch(() => {});
      const clicked = await btn
        .click({ timeout: TIMEOUTS.SHORT, force: attempt >= 1 })
        .then(() => true)
        .catch((e) => {
          console.log(`[create-event] evaluator button click failed (attempt ${attempt + 1}): ${String(e).split("\n")[0].slice(0, 120)}`);
          return false;
        });
      if (!clicked) {
        await this.pause(400);
        continue;
      }
      const open = await this.evaluatorPanel()
        .waitFor({ state: "visible", timeout: 4_000 })
        .then(() => true)
        .catch(() => false);
      if (open) return true;
      await p.keyboard.press("Escape").catch(() => {});
      await this.pause(400);
    }
    return false;
  }

  /**
   * Click the first option in an open picker THAT HAS TEXT.
   *
   * antd renders the search row as an option, so an option list reads
   * `["", "Satish Kumar Kaushik"]` and `.first()` selects the blank one: the
   * click lands on nothing, the panel stays open, and the caller loops.
   */
  private async pickFirstNamedOption(label: string, panelOverride?: Locator, only?: RegExp): Promise<boolean> {
    const p = this.page;
    // Scope every candidate to the picker itself. A generic
    // `[class*='dropdown']:visible li` matched the LEFT SIDEBAR's
    // `ant-menu-submenu` items — 14 of them — so the picker looked full of
    // options while the real panel had never opened, and the run reported the
    // wrong problem entirely.
    // Which panel matters: the evaluator picker is identified by its "Search
    // users" input, and using it to read the VENDOR dropdown matched nothing —
    // so inviting by name silently fell back to the product's own audience and
    // the named vendor was never on the event.
    const panel = panelOverride ?? this.evaluatorPanel();
    const lists = [
      p.locator("[data-testid^='evaluator-option-']"),
      // The vendor list's rows are menu items under a "VENDORS" list item (26 Oct, PR quick-create): tried
      // before plain `li`, which would match that header row first.
      panel.locator("[role='menuitem'], .ant-select-dropdown-menu-item"),
      panel.locator(".ant-select-item, [role='option'], li, [class*='option'], [class*='userRow']"),
      p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item"),
      p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option']"),
    ];
    // Wait for a row to actually have TEXT before deciding there is nothing to
    // pick. The panel becomes visible before its users render, so reading
    // immediately saw two rows both reading "" and concluded the picker was
    // empty — when the only real problem was arriving 400ms early.
    // The users load after the panel opens, behind a spinner, and on UAT that can take well over
    // six seconds (A02, 23 Oct: the second line item's picker was still spinning, the step found
    // no name and moved on, and publish was refused for that line item's missing evaluator).
    await panel.locator(".ant-spin-spinning, .ant-spin-dot, [class*='spinner' i]").first().waitFor({ state: "hidden", timeout: 20_000 }).catch(() => {});
    const deadline = Date.now() + 6_000;
    while (Date.now() < deadline) {
      let anyText = false;
      for (const list of lists) {
        const n = await list.count().catch(() => 0);
        for (let i = 0; i < n && !anyText; i++) {
          if (((await list.nth(i).textContent().catch(() => "")) ?? "").trim()) anyText = true;
        }
        if (anyText) break;
      }
      if (anyText) break;
      await this.pause(300);
    }

    const seen: string[] = [];
    for (const list of lists) {
      const n = await list.count().catch(() => 0);
      if (n) seen.push(`${n} row(s) in ${await list.first().evaluate((e) => e.className?.toString().slice(0, 40)).catch(() => "?")}`);
      for (let i = 0; i < n; i++) {
        const row = list.nth(i);
        const text = ((await row.textContent().catch(() => "")) ?? "").trim();
        if (!text) continue; // the search row renders as an empty option
        // only: the one user wanted (the run's own account as evaluator), never "the first name" (29 Oct).
        if (only && !only.test(text)) continue;
        if (!(await row.isVisible().catch(() => false))) continue;
        await row.scrollIntoViewIfNeeded({ timeout: 2_000 }).catch(() => {});
        const clicked = await row
          .click({ timeout: TIMEOUTS.SHORT })
          .then(() => true)
          .catch(() => false);
        if (!clicked) {
          seen.push(`"${text.slice(0, 30)}" not clickable`);
          continue;
        }
        console.log(`[create-event] ${label} selected: ${text.slice(0, 40)}`);
        return true;
      }
    }
    // Say what was actually on screen — "no selectable user" with nothing else
    // sends the next person hunting blind.
    const anyDropdown = await p.locator(".ant-select-dropdown:visible, [class*='dropdown']:visible").count().catch(() => 0);
    console.log(
      `[create-event] ${label} picker had nothing selectable — ${anyDropdown} open dropdown(s); ${
        seen.length ? seen.join("; ") : "no option rows matched any known shape"
      }`,
    );
    return false;
  }


  /**
   * Fill the pricing sheet for EVERY line item on screen.
   *
   * `rowCount` is what the journey asked for; the grid is what actually exists.
   * When the grid has more data rows than we requested, those extra rows still
   * carry required cells, and leaving them blank gets the publish refused for a
   * row the journey never knew about — so the larger of the two wins.
   */
  async fillSheet(widgets: Record<string, WidgetConfig>, rowCount: number): Promise<void> {
    const sheet = new InlineSheet(this.page);
    const rendered = await sheet.renderedRowCount();
    const target = Math.max(rowCount, rendered ? rendered - 1 : 0); // row 0 is the header
    if (target !== rowCount) {
      console.log(`[create-event] sheet shows ${target} line-item row(s), asked for ${rowCount} — filling all ${target}`);
    }
    const rows = sheet.generateRows(widgets, target);
    await sheet.fillAndVerify(widgets, rows);

    // The template's `creator` widgets are not the whole story. This build
    // refuses to publish with "Sheet partially filled, please check again."
    // when a column the schema does not mark as creator-owned is left blank —
    // so after the schema-driven pass, sweep the rendered grid and fill
    // anything still empty and still editable. Reading the columns off the
    // sheet is what makes this work for a template nobody has seen before.
    const swept = await this.fillRemainingSheetCells(target);
    console.log(
      `[create-event] sheet filled for ${target} line item(s)` + (swept ? ` (+${swept} column(s) the schema did not list)` : ""),
    );
  }

  /**
   * Fill every cell the app still considers empty, whatever the schema said.
   *
   * Columns are discovered from the rendered grid (`data-celltype` on each
   * cell) rather than from the template response, so a template this code has
   * never seen is handled the same as a familiar one. Read-only and computed
   * columns identify themselves with `aria-disabled` and are left alone.
   */
  private async fillRemainingSheetCells(rowCount: number): Promise<number> {
    const p = this.page;
    const columns = await p.evaluate(() => {
      const out: Record<string, string> = {};
      document.querySelectorAll('[data-testid^="sheet-cell-1-"]').forEach((el) => {
        const key = (el.getAttribute("data-testid") ?? "").replace("sheet-cell-1-", "");
        if (!key || ["row_key", "delete", "total_amount"].includes(key)) return;
        if (el.getAttribute("aria-disabled") === "true") return;
        out[key] = el.getAttribute("data-celltype") || "number";
      });
      return out;
    });

    const sheet = new InlineSheet(p);
    let filled = 0;
    for (let row = 0; row < rowCount; row++) {
      for (const [key, type] of Object.entries(columns)) {
        const cell = sheet.getCell(row, key);
        if (!(await cell.count())) continue;
        if ((await cell.getAttribute("aria-disabled").catch(() => null)) === "true") continue;
        if (await sheet.cellValue(row, key)) continue; // already has a value
        // Translate the grid's column key into the kind the filler understands.
        const kind = sheet.canonicalType(type);
        const value = sheet.valueForType(kind);
        // A column this code has never seen — a tenant's own custom column ("dgfgfd_custom" on an event
        // made from a PR, 27 Oct: publish refused "Sheet partially filled") — is still editable and
        // still required: try it as text, then as a number, and keep what it takes. Computed ones are left.
        const tries: Array<[string, unknown]> =
          value !== undefined ? [[kind, value]] : kind === "formula" ? [] : [["text", sheet.valueForType("text")], ["number", sheet.valueForType("number")]];
        for (const [k, v] of tries) {
          await sheet.fillCell(row, key, { key, type: k }, v).catch(() => {});
          if (await sheet.cellValue(row, key)) {
            filled++;
            break;
          }
        }
        if (tries.length && !(await sheet.cellValue(row, key))) console.log(`[create-event] the sheet's "${key}" cell on line ${row + 1} is still empty after filling — the publish will say so`);
      }
    }
    return filled;
  }

  /**
   * The sheet's REQUIRED cells (header marked *) that the buyer can type into and are still empty,
   * by line and column name — what "Sheet partially filled, please check again." is about. Only
   * lines that hold a product count (the grid keeps an empty row at the bottom for a new line).
   */
  async emptyRequiredSheetCells(): Promise<Array<{ row: number; key: string; column: string }>> {
    return this.page.evaluate(() => {
      const heads = new Map<string, string>();
      document.querySelectorAll('[data-testid^="sheet-header-"]').forEach((h) => {
        const key = (h.getAttribute("data-testid") ?? "").replace("sheet-header-", "");
        const text = (h as HTMLElement).innerText ?? "";
        if (key && (h.querySelector('[class*="isRequired"]') || /\*\s*$/.test(text))) heads.set(key, text.replace(/\*/g, "").replace(/\s+/g, " ").trim() || key);
      });
      const out: Array<{ row: number; key: string; column: string }> = [];
      document.querySelectorAll('[data-testid^="sheet-cell-"]').forEach((c) => {
        const m = (c.getAttribute("data-testid") ?? "").match(/^sheet-cell-(\d+)-(.+)$/);
        if (!m || m[1] === "0" || !heads.has(m[2]) || c.getAttribute("aria-disabled") === "true") return;
        const product = document.querySelector(`[data-testid="sheet-cell-${m[1]}-product"]`) as HTMLElement | null;
        if (product && !(product.innerText ?? "").trim()) return;
        const input = c.querySelector("input, textarea") as HTMLInputElement | null;
        if (((c as HTMLElement).innerText ?? "").trim() || (input?.value ?? "").trim()) return;
        out.push({ row: Number(m[1]), key: m[2], column: heads.get(m[2])! });
      });
      return out;
    });
  }

  /**
   * A required cell the schema-driven pass left empty, filled by trying each kind a client's column can be — text,
   * number, a dropdown's first option, today's date — until one takes (29 Oct: a client switch must not stop a run
   * at a sheet cell). Answers the value that took, or null.
   */
  async fillRequiredCellAnyway(line: number, key: string): Promise<string | null> {
    const sheet = new InlineSheet(this.page);
    for (const type of ["text", "number", "dropdown", "date"]) {
      await sheet.fillCell(line - 1, key, { key, type } as WidgetConfig, sheet.valueForType(type)).catch(() => {});
      const v = await sheet.cellValue(line - 1, key);
      if (v) return String(v);
    }
    return null;
  }

  /** Type a value into one sheet cell (line 1 = the first line item) and say whether it took. */
  async typeIntoSheetCell(line: number, key: string, value: string): Promise<boolean> {
    const sheet = new InlineSheet(this.page);
    const type = /^\d+([.,]\d+)?$/.test(value.trim()) ? "number" : "text";
    await sheet.fillCell(line - 1, key, { key, type }, value).catch(() => {});
    return !!(await sheet.cellValue(line - 1, key));
  }

  // ── publish ──────────────────────────────────────────────────────────────────
  /** Participant chips currently on the event. */
  async participantCount(): Promise<number> {
    const region = this.participantsRegion();
    if (!(await region.count())) return 0;
    const chips = region.locator(".ant-select-selection__choice, .ant-tag, [class*='chip']");
    const texts = await chips.allInnerTexts().catch(() => [] as string[]);
    // A long list is collapsed into four names and a "+ 156.." chip: that chip
    // stands for 156 more vendors, not one. Counted as one, a run that invited
    // 160 vendors (each emailed) reported "5 invited".
    let n = 0;
    for (const t of texts) {
      const more = t.replace(/\s+/g, "").match(/^\+(\d+)/);
      n += more ? Number(more[1]) : 1;
    }
    return n;
  }

  private participantsRegion() {
    return this.page
      .locator("div")
      .filter({ hasText: /^Participants/ })
      .last();
  }

  /** The chips themselves, so a wait can be about them rather than about time. */
  private participantChips() {
    return this.participantsRegion().locator(
      ".ant-select-selection__choice, .ant-tag, [class*='chip']",
    );
  }

  /**
   * Waits until the event has at least one participant, and says how many.
   *
   * This replaced a loop that slept in 500ms steps and re-counted between them:
   * it could spend three seconds waiting for an audience that had arrived after
   * 200ms, and spent the full three on clients whose audience never arrives.
   * Waiting on the chip itself returns the moment one appears — and gives up
   * as soon as the deadline passes, rather than one step later.
   */
  private async waitForParticipants(timeout: number): Promise<number> {
    await this.participantChips()
      .first()
      .waitFor({ state: "visible", timeout })
      .catch(() => {});
    return this.participantCount();
  }

  /**
   * Waits for a vendor dropdown to have rows after a search.
   *
   * The search is a server round trip, so the old code slept two seconds and
   * hoped. Returns as soon as the first row renders.
   */
  private async waitForVendorRows(timeout: number): Promise<boolean> {
    const rows = this.page.locator(
      ".ant-select-dropdown:not(.ant-select-dropdown-hidden) li, " +
        ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item",
    );
    return rows
      .first()
      .waitFor({ state: "visible", timeout })
      .then(() => true)
      .catch(() => false);
  }

  /**
   * Make sure the event actually has vendors, and prove it.
   *
   * The old version fired `clickIfPresent` at an "Invite Vendor" button and
   * moved on. That helper returns quietly when nothing matches, so a screen
   * without that button — or with it under a notification strip — produced a
   * silent no-op, and the publish confirm modal went on to say
   * "Vendors invited: 0". An event with no participants is not a published
   * event, so this step now ends by counting chips.
   *
   * Vendors usually arrive on their own: the product's audience auto-populates
   * once line items exist (154 of them on this client). When it does not, one
   * is added deliberately through the participants combobox.
   */
  /**
   * Add one named vendor to the participants list.
   *
   * Typing the name and taking the first NAMED row: the participants combobox
   * renders its search box as an empty option, so picking row zero picks
   * nothing. Returns false when the search finds nobody, which is a real
   * outcome a test may want to assert rather than an error.
   */
  /** The create screen is gone: the event was published (from the browser, by the tester) and the page is its project. */
  leftCreateScreen(): boolean {
    return /\/project\/[^/?#]+/.test(this.page.url());
  }

  /** Add a vendor by name. "present" when it was already selected — clicking it again would take it off. */
  async addParticipantByName(name: string): Promise<boolean | "present"> {
    if (this.leftCreateScreen()) return false;
    const p = this.page;
    const region = this.participantsRegion();
    await this.dismissDistractions();
    // 14 Dec (FLOW-M3WWET): the "Schedule Event" drawer stayed open after Save Schedule and covered the Participants
    // box, so neither vendor could be searched. Close a drawer that is still open first (its schedule is saved).
    const drawer = p.locator(".ant-drawer-open, .ant-drawer.ant-drawer-open").filter({ hasText: /schedule event/i });
    if (await drawer.first().isVisible().catch(() => false)) {
      await p.keyboard.press("Escape").catch(() => {});
      if (await drawer.first().isVisible().catch(() => false)) await drawer.locator(".ant-drawer-close").first().click({ timeout: 3_000 }).catch(() => {});
      await drawer.first().waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
      console.log("[create-event] closed the Schedule Event panel that covered Participants");
    }
    // The participants select itself: its "Search vendors you want to add" hint is in the page even when vendors are
    // already in the box (then it is hidden, so a text click finds nothing — the reason the search never opened).
    const box = p.locator(".ant-select").filter({ hasText: /search vendors you want to add/i }).last();
    const boxed = (await box.count().catch(() => 0)) > 0;
    await this.clickIfPresent(
      [
        ...(boxed ? [box.locator(".ant-select-selection, .ant-select-selector").first()] : []),
        region.getByText(/search vendors you want to add/i),
        p.getByText(/search vendors you want to add/i),
        region.locator(".ant-select-selection"),
      ],
      { label: "open-participants", timeout: TIMEOUTS.SHORT },
    );
    const search = (boxed ? box : region).locator("input.ant-select-search__field:not([disabled]), input:not([disabled])").first();
    await search.waitFor({ state: "visible", timeout: TIMEOUTS.SHORT }).catch(() => {});
    if (!(await search.count())) return false;
    await search.fill(name).catch(() => {});
    // Vendor search is a server round-trip; wait for rows rather than guessing.
    // UAT's vendor search can take well over 15 s to answer (a spinner sits in the dropdown).
    await this.waitForVendorRows(TIMEOUTS.LONG);
    // Identify the vendor dropdown by its own "VENDORS" group header. Taking
    // the LAST open dropdown was wrong: filling the sheet leaves a dozen
    // non-hidden antd dropdowns behind, so `.last()` landed on a stale sheet
    // menu and the invite quietly fell back to the product's audience.
    const open = p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-dropdown:not(.ant-dropdown-hidden)");
    const byHeader = open.filter({ hasText: /vendors/i });
    const vendorPanel = (await byHeader.count()) ? byHeader.last() : open.last();
    // Already on the event (hidden in the "+N"): its option shows as selected, and a click would deselect it.
    const selected = vendorPanel
      .locator(".ant-select-dropdown-menu-item-selected, .ant-select-item-option-selected, [aria-selected='true']")
      .filter({ hasText: name })
      .first();
    if (await selected.count().catch(() => 0)) {
      await p.keyboard.press("Escape").catch(() => {});
      return "present";
    }
    const picked = await this.pickFirstNamedOption(`vendor "${name}"`, vendorPanel);
    await p.keyboard.press("Escape").catch(() => {});
    // The chip is the proof the pick landed; waiting for it is both faster and
    // stricter than sleeping and hoping.
    if (picked) await this.waitForParticipants(TIMEOUTS.SHORT);
    return picked;
  }

  /**
   * Invite specific vendors, or make sure there are at least `count` of them.
   *
   * Bid tests care WHICH vendor is invited — you cannot log into the vendor
   * portal as "whoever the audience happened to contain" — so names come first
   * and the auto-populated audience is only a fallback for tests that just need
   * somebody to bid.
   */
  /**
   * THE INVITE RULE (spine/animesh, 2026-10-21): a case that NAMES a vendor gets that vendor
   * by search; a named vendor the search cannot find falls back to the product's own "Invite
   * Vendor" (everyone the products map to), so this step never leaves the run stuck; a count
   * the audience does not reach is topped up with the client's QA test vendors.
   *
   * Kept from aanya (merge of 23 Oct):
   *  - QA-only runs (SPINE_QA_VENDORS_ONLY=1) only ever invite the client's QA test vendors —
   *    real suppliers are never invited, named or suggested;
   *  - a case that names only a COUNT gets exactly that many vendors, each one this run can
   *    bid as (Aanya, 15 Oct: "u can invite only 3 its best for u, but i want u to place the
   *    bid for them"), via inviteExactly / keepExactInvite.
   */
  async inviteVendors(opts: { names?: string[]; count?: number; exact?: boolean } = {}): Promise<string[]> {
    const asked = (opts.names ?? []).map((n) => n.trim()).filter(Boolean);
    if (!allowRealVendors()) {
      const qa = await qaVendorNames();
      const notQa = asked.filter((n) => !isQaVendorName(n, qa));
      if (notQa.length) {
        throw new Error(`asked to invite ${notQa.join(", ")}, which ${notQa.length === 1 ? "is not a QA test vendor" : "are not QA test vendors"} — real suppliers are never invited`);
      }
      if (!asked.length) {
        return await this.inviteQaVendors(opts.count);
      }
    }
    // REAL VENDORS, A FEW (Aanya, 15 Dec 2026: "real vendors must be invited, the ones mapped to the template and
    // the product, and one of them will login and place bid — no more QA vendors"; "the ones the flow names + a
    // few"). Procol's pre-fill (160–250 vendors on PROCOL DEMO, each emailed on publish) is cleared; the named
    // vendors go on, then mapped vendors this run can sign in as, up to the count asked or REAL_INVITES.
    if (allowRealVendors()) {
      // a count the case states with nobody named is exact; otherwise the named ones plus a few, at least REAL_INVITES
      const total = opts.exact && opts.count ? opts.count : Math.max(asked.length, opts.count || 0, CreateEventPage.REAL_INVITES);
      return this.inviteNamedAndMapped(asked, total);
    }
    const invited: string[] = [];
    for (const name of asked) {
      const ok = await this.addParticipantByName(name);
      if (ok) invited.push(name);
      else console.log(`[create-event] no vendor matched "${name}" in the participants search`);
    }
    if (invited.length) console.log(`[create-event] invited by name: ${invited.join(", ")}`);
    // The case names how many and nobody: exactly that many, each one this run can bid as.
    if (!asked.length && opts.exact && opts.count && allowRealVendors()) return this.inviteExactly(opts.count);
    let have = await this.participantCount();
    if (!invited.length || (opts.count && have < opts.count)) {
      // nobody named (or a name the search does not know): everyone the product suggests
      await this.inviteVendor();
      if (this.leftCreateScreen()) return invited;
      have = await this.participantCount();
    }
    if (opts.count && have < opts.count) {
      // still short: top up with the client's QA test vendors by name
      const qa = await qaVendorNames().catch(() => [] as string[]);
      for (const name of qa) {
        if (have >= opts.count) break;
        if (this.leftCreateScreen()) {
          console.log("[create-event] the page has left the create screen (published from the browser?) — stopping the invite here");
          return invited;
        }
        if ((await this.participantNames()).some((n) => isQaVendorName(n, [name]))) continue;
        if (await this.addParticipantByName(name)) have = await this.participantCount();
      }
    }
    if (this.leftCreateScreen()) return invited;
    if (opts.count && have < opts.count) {
      throw new Error(`the event has ${have} participant(s) but the test needs at least ${opts.count}: the product suggested no more and this client has no more QA test vendors`);
    }
    return invited;
  }

  /**
   * EXACTLY n VENDORS, EACH ONE THIS RUN CAN BID AS.
   *
   * Aanya, 15 Oct: "u can invite only 3, its best for u, but i want u to place
   * the bid for them". Procol pre-fills an event with its suggested vendors
   * (about 190 on PROCOL DEMO, each emailed on publish), and the run used to
   * keep them all and then add more. Now the participants box's Clear empties
   * it, and n vendors this run can sign in to the vendor portal as are added by
   * name: those whose login worked before first (learnedStore), then the
   * client's vendors with a login on file (vendorLogins), minus logins that
   * failed before. Who bids is then chosen from exactly these.
   */
  /** How many real vendors a run invites when the case names fewer and gives no count (15 Dec: "about 3"). */
  static readonly REAL_INVITES = 3;
  /** At least this many of them must be vendors the run can sign in as, so a two-bid flow has its bidders. */
  static readonly REAL_BIDDERS = 2;

  /** Empty Procol's pre-filled participants (its Clear, else chip by chip). */
  private async clearSuggested(): Promise<void> {
    await this.dismissDistractions();
    await this.waitForParticipants(3_000);
    const before = await this.participantCount();
    if (before > 0) {
      const clear = this.participantsRegion().getByRole("button", { name: /^clear$/i }).first();
      await clear.click({ timeout: 5_000 }).catch(() => clear.click({ force: true, timeout: 3_000 }).catch(() => {}));
      await this.pause(600);
      let left = await this.participantCount();
      // No Clear on this build: the chips one by one (bounded).
      if (left) await this.removeNonQaParticipants([]);
      left = await this.participantCount();
      console.log(`[create-event] cleared the ${before} vendor(s) Procol suggested${left ? ` — ${left} could not be removed` : ""}`);
    }
  }

  /** This client's vendors this run can sign in to the vendor portal as (learned logins first), minus failed ones. */
  private async signInVendors(): Promise<Array<{ name: string; email: string }>> {
    const cid = Number(process.env.COMPANY_ID) || null;
    const failed = failedVendorEmails(cid);
    return [...learnedVendorLogins(cid).map((v) => ({ name: v.name, email: v.email })), ...(await vendorLogins())].filter(
      (v, i, all) => !failed.has(v.email.toLowerCase()) && all.findIndex((x) => x.name.trim().toLowerCase() === v.name.trim().toLowerCase()) === i,
    );
  }

  /**
   * THE NAMED VENDORS, THEN MAPPED ONES THE RUN CAN BID AS (15 Dec 2026). The vendors Procol pre-fills are the ones
   * it maps to the product and template: their names are read before the list is cleared and preferred for the
   * top-up. Ends with `total` vendors on the event (more if the case named more), at least REAL_BIDDERS of whom can
   * sign in, so the bid steps have someone to bid as. Kept as the exact invite, so a late pre-fill is undone
   * before publish (keepExactInvite).
   */
  private async inviteNamedAndMapped(named: string[], total: number): Promise<string[]> {
    const mapped = (await this.participantNames().catch(() => [] as string[])).filter((n) => n && !/^\+\s*\d+/.test(n.trim()));
    await this.clearSuggested();
    const logins = await this.signInVendors();
    const canBid = (n: string) => logins.some((v) => sameVendorName(v.name, n));
    const added: string[] = [];
    for (const name of named) {
      if (this.leftCreateScreen()) return added;
      if (await this.addParticipantByName(name)) added.push(name);
      else console.log(`[create-event] no vendor matched "${name}" in the participants search`);
    }
    const isMapped = (n: string) => mapped.some((m) => sameVendorName(m, n));
    const pool = [...logins.filter((v) => isMapped(v.name)), ...logins.filter((v) => !isMapped(v.name))];
    for (const v of pool) {
      const bidders = added.filter(canBid).length;
      if (added.length >= total && bidders >= Math.min(CreateEventPage.REAL_BIDDERS, total)) break;
      if (added.some((a) => sameVendorName(a, v.name))) continue;
      if (this.leftCreateScreen()) return added;
      if (await this.addParticipantByName(v.name)) {
        added.push(v.name);
        console.log(`[create-event] invited ${v.name} — ${isMapped(v.name) ? "mapped to this product, " : ""}a vendor this run can sign in as`);
      }
    }
    if (!added.length) throw new Error("no real vendor could be put on the event: none of the named vendors was found, and none of this client's vendors with a login could be added");
    const bidders = added.filter(canBid);
    console.log(`[create-event] the event goes to ${added.length} real vendor(s): ${added.join(", ")} — ${bidders.length} can sign in to bid${mapped.length ? ` (Procol had pre-filled ${mapped.length}+ mapped vendors; cleared)` : ""}`);
    this.exactInvite = added;
    return added;
  }

  private async inviteExactly(n: number): Promise<string[]> {
    await this.clearSuggested();
    const cid = Number(process.env.COMPANY_ID) || null;
    const failed = failedVendorEmails(cid);
    const known = [...learnedVendorLogins(cid).map((v) => ({ name: v.name, email: v.email })), ...(await vendorLogins())].filter(
      (v, i, all) => !failed.has(v.email.toLowerCase()) && all.findIndex((x) => x.name.trim().toLowerCase() === v.name.trim().toLowerCase()) === i,
    );
    const added: string[] = [];
    for (const v of known) {
      if (added.length >= n) break;
      if (this.leftCreateScreen()) return added;
      const how = await this.addParticipantByName(v.name);
      if (how) {
        added.push(v.name);
        console.log(`[create-event] invited ${v.name} — a vendor this run can sign in to the vendor portal as`);
      }
    }
    if (added.length < n) {
      throw new Error(
        `invited ${added.length} of the ${n} vendors asked for — only ${added.length} of this client's vendors with a login could be added to the event`,
      );
    }
    this.exactInvite = added;
    return added;
  }

  /** The vendors inviteExactly put on the event, so a late pre-fill can be undone before publish. */
  private exactInvite: string[] | null = null;

  /**
   * Procol's suggested vendors can land after the invite step — the audience
   * is fetched in the background — and publishing would then email all of
   * them. Just before publish: if the event carries more vendors than the
   * exact invite put on it, clear them and put back exactly those.
   */
  async keepExactInvite(): Promise<void> {
    const want = this.exactInvite;
    if (!want?.length) return;
    const have = await this.participantCount();
    if (have <= want.length) return;
    const clear = this.participantsRegion().getByRole("button", { name: /^clear$/i }).first();
    await clear.click({ timeout: 5_000 }).catch(() => clear.click({ force: true, timeout: 3_000 }).catch(() => {}));
    await this.pause(600);
    if (await this.participantCount()) await this.removeNonQaParticipants([]);
    for (const name of want) await this.addParticipantByName(name);
    console.log(`[create-event] Procol added its suggested vendors after the invite (${have} on the event) — cleared them again; the event goes to ${want.join(", ")}`);
  }

  /**
   * QA-ONLY, JUST BEFORE PUBLISH (24 Nov 2026). A draft the API built and the create screen reopened carries the
   * vendors Procol suggests for its products — on PROCOL DEMO 248 of them. The plan never pressed an invite, the
   * chips showed four names and "+ 244..", and Publish e-mailed all of them (project WGNka2dr). So when the event
   * holds anyone who is not a QA test vendor — a name on a chip, or the vendors behind a "+ N" chip, whose names
   * cannot be read — the audience is cleared, the QA test vendor(s) are put back by name, and the run refuses to
   * go on while a non-QA vendor is still there. Returns what was done, in words; "" when nothing had to be.
   */
  async keepOnlyQaVendors(want = 1): Promise<string> {
    const qa = await qaVendorNames();
    await this.dismissDistractions();
    await this.waitForParticipants(3_000);
    const have = await this.participantCount();
    const shownQa = (await this.participantNames()).filter((n) => isQaVendorName(n, qa));
    if (have <= shownQa.length) return "";
    if (!qa.length) throw new NoQaVendorError(Number(process.env.COMPANY_ID) || undefined);
    const clear = this.participantsRegion().getByRole("button", { name: /^clear$/i }).first();
    await clear.click({ timeout: 5_000 }).catch(() => clear.click({ force: true, timeout: 3_000 }).catch(() => {}));
    await this.pause(600);
    if (await this.participantCount()) await this.removeNonQaParticipants(qa);
    const need = Math.max(1, Math.min(Math.max(want, shownQa.length), qa.length));
    for (const name of qa) {
      const present = (await this.participantNames()).filter((n) => isQaVendorName(n, qa));
      if (present.length >= need) break;
      if (present.some((n) => isQaVendorName(n, [name]))) continue;
      await this.addParticipantByName(name);
    }
    const after = await this.participantNames();
    const count = await this.participantCount();
    const nonQa = after.filter((n) => !isQaVendorName(n, qa)).length + Math.max(0, count - after.length);
    if (!after.length || nonQa) {
      throw new Error(
        `not done: could not leave only QA test vendors on the event (${count} participant(s), ${nonQa} not a QA vendor) — ` +
          "it was not published, so no real supplier is invited",
      );
    }
    console.log(`[create-event] QA vendors only: the event carried ${have} vendor(s) Procol suggests — cleared; it goes to ${after.join(", ")}`);
    return `the event carried ${have} vendors Procol suggests; they were taken off and it goes to ${after.join(", ")} only`;
  }

  /**
   * QA-ONLY INVITE. Inviting mails a vendor's people, so a run may only ever
   * leave the client's own QA test vendors (qa_…@example.com) on the event:
   * add one by exact name, remove anything the product pre-filled, and refuse
   * to continue if a non-QA participant is still there. The old behaviour —
   * keep the pre-filled audience, or type "a" and take the first match — is
   * the default again since 2026-10-08 (the vendors on the event, Aanya's
   * call); this QA-only invite runs only with SPINE_QA_VENDORS_ONLY=1.
   */
  private async inviteQaVendors(caseCount?: number): Promise<string[]> {
    const qa = await qaVendorNames();
    if (!qa.length) throw new NoQaVendorError(Number(process.env.COMPANY_ID) || undefined);
    await this.dismissDistractions();
    await this.waitForParticipants(3_000); // let a pre-filled audience arrive before judging it
    // 15 Dec (R5 watcher, SCH-020 / ERX-022): a case that says "type the name of Vendor A and Vendor B and click each"
    // was passed on Procol's pre-filled list ("none were added"). With a case count, the list is cleared and each QA
    // vendor is searched and clicked, so the step the case describes is the step done; the chips are read back.
    if (caseCount && caseCount > 0) {
      await this.removeNonQaParticipants([]);
      const picked: string[] = [];
      for (const name of qa) {
        if (picked.length >= Math.min(caseCount, qa.length)) break;
        if (this.leftCreateScreen()) break;
        const r = await this.addParticipantByName(name);
        if (r === true) picked.push(name);
      }
      const chips = await this.participantNames();
      const nonQa = chips.filter((n) => !isQaVendorName(n, qa));
      if (nonQa.length) await this.removeNonQaParticipants(qa);
      console.log(`[create-event] searched and clicked ${picked.length} QA vendor(s): ${picked.join(", ")} · chips: ${(await this.participantNames()).join(", ")}`);
      return picked;
    }
    await this.removeNonQaParticipants(qa);
    // As many QA vendors as the run asked for (the dashboard's "vendors";
    // UI_VENDOR_COUNT), never more than this company has.
    // 15 Dec (R5, SCH-020 / ERX-022 "Invite 2 vendors" got 1): the case's own count wins over the run default
    const asked = Math.max(caseCount ?? 0, vendorCount() ?? 1);
    const want = Math.min(asked, qa.length);
    if (asked > qa.length) {
      console.log(`[create-event] asked for ${vendorCount()} vendors; this company has ${qa.length} QA test vendor(s), inviting ${qa.length}`);
    }
    for (const name of qa) {
      const present = (await this.participantNames()).filter((n) => isQaVendorName(n, qa));
      if (present.length >= want) break;
      if (present.some((n) => isQaVendorName(n, [name]))) continue;
      await this.addParticipantByName(name);
    }
    await this.removeNonQaParticipants(qa);
    const names = await this.participantNames();
    const nonQa = names.filter((n) => !isQaVendorName(n, qa));
    if (!names.length || nonQa.length) {
      throw new Error(
        `could not leave only QA test vendors on the event (${names.length} participant(s), ${nonQa.length} not a QA vendor) — ` +
          "stopping here so no real supplier is invited",
      );
    }
    console.log(`[create-event] invited QA test vendor(s) only: ${names.join(", ")}`);
    return [];
  }

  /** Names on the participant chips. */
  async participantNames(): Promise<string[]> {
    const texts = await this.participantChips().allInnerTexts().catch(() => [] as string[]);
    return texts.map((t) => t.trim()).filter(Boolean);
  }

  /** Remove every participant chip that is not a QA test vendor (bounded). */
  async removeNonQaParticipants(qa: string[]): Promise<number> {
    let removed = 0;
    for (let round = 0; round < 40; round++) {
      const chips = this.participantChips();
      const n = await chips.count();
      let hit = false;
      for (let k = 0; k < n; k++) {
        const chip = chips.nth(k);
        const text = (await chip.innerText().catch(() => "")).trim();
        if (!text || isQaVendorName(text, qa)) continue;
        const close = chip.locator(".ant-select-selection__choice__remove, .ant-tag .anticon-close, .anticon-close, [aria-label='close'], [class*='remove']").first();
        if (await close.count()) {
          await close.click({ timeout: 5_000 }).catch(() => {});
          removed++;
          hit = true;
          break;
        }
      }
      if (!hit) break;
    }
    if (removed) console.log(`[create-event] removed ${removed} non-QA participant(s) the product had pre-filled`);
    return removed;
  }

  /** The product's own invite: "Invite Vendor" (every vendor the products map to), else the first search result. */
  async inviteVendor(): Promise<void> {
    const p = this.page;
    // Timed, because "it takes too long to select the vendor" is a claim worth
    // being able to check rather than argue about.
    const started = Date.now();
    await this.dismissDistractions();

    // The audience fetch is asynchronous. Wait on the chip itself rather than
    // sleeping in 500ms slabs — this console never goes network-idle, so every
    // pause() was running its whole budget — and return the moment one
    // appears. Capped at 3s: a tenant whose audience never arrives should not
    // cost the full TIMEOUTS.MEDIUM on every run.
    let count = await this.waitForParticipants(3_000);
    if (count > 0) {
      console.log(`[create-event] ${count} participant(s) already on the event`);
      return;
    }

    // "Invite Vendor" opens the invite flow on builds that have it.
    await this.clickIfPresent(
      [p.getByRole("button", { name: /invite vendor/i }), p.getByText(/^Invite Vendor$/i)],
      { label: "invite-vendor", timeout: TIMEOUTS.SHORT },
    );
    await this.dismissDistractions();
    count = await this.waitForParticipants(TIMEOUTS.SHORT);
    if (count === 0) {
      // Add one by hand through the participants combobox.
      const region = this.participantsRegion();
      await this.clickIfPresent(
        [
          region.getByText(/search vendors you want to add/i),
          p.getByText(/search vendors you want to add/i),
          region.locator(".ant-select-selection"),
        ],
        { label: "open-participants", timeout: TIMEOUTS.SHORT },
      );
      const search = region
        .locator("input.ant-select-search__field:not([disabled]), input:not([disabled])")
        .first();
      await search.waitFor({ state: "visible", timeout: TIMEOUTS.SHORT }).catch(() => {});
      if (await search.count()) {
        await search.fill("a").catch(() => {});
        // The vendor search is a server round-trip that can take well over 15 s on UAT.
        await this.waitForVendorRows(TIMEOUTS.LONG);
        // The VENDOR panel, found by its own "VENDORS" header, as the named invite does. Without it the
        // picker read the evaluator panel and found nothing, though the list showed AMD LTD, Demo
        // Supplier - 1, Dummy… (26 Oct, an event made from a PR: "Vendors invited: 0").
        const open = p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-dropdown:not(.ant-dropdown-hidden), [role='listbox']");
        const byHeader = open.filter({ hasText: /vendors/i });
        const vendorPanel = (await byHeader.count()) ? byHeader.last() : open.last();
        const picked = await this.pickFirstNamedOption("vendor", vendorPanel);
        if (picked) await p.keyboard.press("Escape").catch(() => {});
      }
      // The participant chip renders once the add request returns; wait for
      // it rather than for a fixed number of quarter-seconds.
      count = await this.waitForParticipants(3_000);
      // Still nobody: the client's QA test vendors by name, one after another.
      if (count === 0) {
        for (const name of await qaVendorNames().catch(() => [] as string[])) {
          if (await this.addParticipantByName(name).catch(() => false)) break;
        }
        count = await this.waitForParticipants(3_000);
      }
    }

    await this.dismissDistractions();
    if (count === 0) {
      throw new Error(
        "the event has no participants — neither the product audience nor the participants combobox " +
          'produced a vendor, and publishing would create an event nobody can bid on ("Vendors invited: 0").',
      );
    }
    console.log(
      `[create-event] ${count} participant(s) invited in ${((Date.now() - started) / 1000).toFixed(1)}s`,
    );
  }

  /**
   * Click Publish and get past the confirm modal.
   *
   * The app validates the whole project ON THE CLICK: when something is wrong
   * it shows a message toast and never opens the confirm modal. The old code
   * wrapped the confirm click in `.catch(() => {})` "because some builds
   * publish without a confirm modal", which meant a REJECTED publish looked
   * exactly like a successful one — the flow sailed on and only died 60s later
   * on a URL timeout with no reason attached. So: wait for either outcome, and
   * report the app's own words when it refuses.
   */
  async publish(projectTitle: string): Promise<void> {
    const p = this.page;
    await this.dismissDistractions();
    await this.click(
      [
        p.getByRole("button", { name: /^publish( event)?$/i }),
        p.getByText(/^publish( event)?$/i),
      ],
      { label: "publish", timeout: TIMEOUTS.MEDIUM },
    );

    const modal = p
      .locator(".ant-modal-content, [role='dialog']")
      .filter({ has: p.getByRole("button", { name: /^publish|confirm|yes/i }) })
      .first();

    let refusal: string | null = null;
    let confirmable = false;
    const deadline = Date.now() + TIMEOUTS.MEDIUM;
    while (Date.now() < deadline) {
      if (await modal.isVisible().catch(() => false)) {
        confirmable = true;
        break;
      }
      const toast = await this.errorToastText(300);
      if (toast) {
        refusal = toast;
        break;
      }
      if (this.projectId()) return; // published with no confirm step
      await this.pause(200);
    }
    if (refusal) throw new Error(`the app refused to publish: ${refusal}`);

    if (confirmable) {
      // A new version's confirm asks for "Addendum Remarks" (required; Publish stays disabled
      // until it is filled — projectCreation.jsx:3552 remarksCopy); other confirms may ask
      // for "Remarks". Fill an empty one, as a person would.
      const remarks = modal.locator("textarea").first();
      if ((await remarks.isVisible().catch(() => false)) && !((await remarks.inputValue().catch(() => "")) ?? "").trim()) {
        await remarks.fill("Published by the spine.ai QA run", { timeout: TIMEOUTS.SHORT }).catch(() => {});
        console.log("[create-event] filled the publish dialog's remarks (required for a new version)");
      }
      const modalTitle = projectTitle.slice(0, 45);
      await this.click(
        [
          p.getByLabel(modalTitle).getByRole("button", { name: /^publish/i }),
          modal.getByRole("button", { name: /^publish|confirm|yes/i }),
        ],
        { label: "publish-confirm", timeout: TIMEOUTS.MEDIUM },
      );
    }
  }

  /**
   * Publish, then wait for EITHER the redirect to the published project OR the
   * app's own validation toast — whichever comes first.
   *
   * Waiting only on the URL turned every rejected publish into a bare
   * "waitForURL: Timeout 60000ms exceeded" reported 60 seconds later, long
   * after the toast that said exactly what was wrong had faded. The toast is
   * the app telling us why it refused; it belongs in the failure message.
   */
  async publishAndAwaitOutcome(projectTitle: string): Promise<void> {
    await this.publish(projectTitle);
    const deadline = Date.now() + TIMEOUTS.XLONG;
    const seen: string[] = [];
    while (Date.now() < deadline) {
      if (this.projectId()) return;
      const toast = await this.errorToastText(400);
      if (toast && !seen.includes(toast)) seen.push(toast);
      await this.pause(250);
    }
    if (this.projectId()) return;
    throw new Error(
      seen.length
        ? `publish was rejected by the app: ${seen.join(" | ")}`
        : `publish did not reach a project page within ${TIMEOUTS.XLONG}ms and the app showed no error ` +
          `toast (still on ${this.page.url()})`,
    );
  }

  /**
   * Open the Schedule drawer and commit it.
   *
   * This is not cosmetic — it is the step that gives the stage a bidding-time
   * `TradeSchedule`, and without one the publish dies server-side. On activation
   * the backend runs, per stage:
   *
   *   trade_schedule = trade_request.trade_schedules.for_bidding_time.last
   *   TradeSchedule.change_auction_time(trade_schedule)   # start_time on nil
   *
   * with no nil guard (trade_controller_helper.rb `publish_auction` →
   * trade_schedule.rb `change_auction_time`), so an unsaved schedule turns every
   * eRFX publish into a bare 500 with no message. The footer chip shows a
   * default ("Now - 02:33 am, 9th Sep (30 Mins)") which reads as already set,
   * which is exactly why this was easy to miss: the default is displayed but
   * never persisted until Save Schedule is pressed.
   */
  /** The duration preset actually chosen (minutes), when the schedule was edited. */
  scheduleMinutesChosen: number | null = null;
  /** Each stage block's end, as the Schedule drawer reads it just before Save ("2. RFQ" → "08 October 2026 05:13 PM"). */
  scheduleWindows: Array<{ stage: string; endsAt: string }> = [];

  async saveSchedule(): Promise<void> {
    const p = this.page;
    this.scheduleMinutesChosen = null;
    this.scheduleWindows = [];
    await this.dismissDistractions();
    const opened = await this.clickIfPresent(
      [
        // the chip is labelled by its own value, e.g. "Now - 02:33 am, 9th Sep (30 Mins)"
        p.getByRole("button", { name: /\(\s*\d+\s*mins?\s*\)/i }),
        p.getByRole("button", { name: /^\s*Now\s*-/i }),
        p.getByRole("button", { name: /schedule/i }),
      ],
      { label: "open-schedule", timeout: TIMEOUTS.MEDIUM },
    );
    if (!opened) {
      console.log("[create-event] no schedule control on this screen — skipping");
      return;
    }
    const panel = p
      .locator(".ant-drawer-content, .ant-modal-content, .ant-popover")
      .filter({ hasText: /schedule event/i })
      .last();
    const visible = await panel
      .waitFor({ state: "visible", timeout: TIMEOUTS.MEDIUM })
      .then(() => true)
      .catch(() => false);
    if (!visible) {
      throw new Error("the Schedule Event panel did not open, so the stage schedule cannot be committed");
    }
    if (process.env.UI_DUMP_SCHEDULE) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(process.env.UI_DUMP_SCHEDULE, (await panel.innerText().catch(() => "")) + "\n----HTML----\n" + ((await panel.innerHTML().catch(() => "")) || "").replace(/<svg[\s\S]*?<\/svg>/g, "").slice(0, 20000));
    }
    // Editing the window is a parameter, not a hard-coded step: the duration
    // field is the one the AI is most likely to be asked to change ("run it for
    // 2 hours"), so it is driven from UI_SCHEDULE_MINUTES rather than baked in.
    const minutes = scheduleMinutes();
    if (minutes) {
      // A 3-minute request produced a 30-minute window (UI-AWD-001, 11 Sep):
      // the first input in the panel is evidently not the duration. Record the
      // panel's tree before touching it, then fill the field that is LABELLED
      // as the duration, falling back to the first number input only if no
      // label matches — and read the chip afterwards to see what was kept.
      // Captured 2026-09-11: "End time" is a mode combobox ("Duration") followed
      // by a PRESET select whose display reads "30 Mins"; there is no number
      // input. Open the first select that shows a duration, list its options,
      // and pick the smallest that covers the request — the app has no
      // 3-minute preset, so 3 becomes 15 and the plan is told so.
      // Captured markup (2026-09-11): the End time block is a
      // `_timeInputWrapper` holding two `_inputCol`s — a mode select reading
      // "Duration" and a sibling whose whole text is the value ("30 Mins").
      // Drive that sibling: click it; if a dropdown opens, pick the smallest
      // preset covering the request; if it exposes an input, type the minutes.
      // A multi-stage event shows ONE block per stage in this drawer ("1. Technical Stage",
      // "2. RFQ", captured 2026-10-08). Only the first used to be edited, so a short window
      // landed on the technical stage alone and publish was refused with "RFP duration
      // exceeds RFQ end time" (the app requires the latest technical end <= the earliest
      // RFQ end, projectCreation.jsx:1609-1622). Every block gets the same window; all
      // start "now", so their ends match.
      const endBlocks = panel.locator("[class*='timeInputWrapper']").filter({ hasText: /end time/i });
      const blockCount = Math.max(1, await endBlocks.count());
      const chosenPerBlock: Array<number | null> = [];
      for (let bi = 0; bi < blockCount; bi++) {
      const endBlock = endBlocks.nth(bi);
      // The second stage's block sits below the fold of the drawer, where its mode select
      // does not open on a click (captured 2026-10-08: "mode options: (none read)"). Close
      // any picker the previous block left open, then bring this block into view.
      if (bi > 0) {
        await panel.getByText(/schedule event/i).first().click({ timeout: 1_500 }).catch(() => {});
        await this.pause(300);
      }
      await endBlock.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await this.pause(300);
      const scope = (await endBlock.count()) ? endBlock : panel;
      // A new version's copied stage can open on "Fixed time" (the end the server stored). On a
      // multi-stage event every block must be on Duration (BUG-85), and a Fixed-time block has
      // neither the Duration select nor an "Event will end at" line — so it was skipped and the
      // publish refused (2026-10-09). Switch it to Duration first.
      const onFixed = scope.locator("[class*='inputCol'] .ant-select").filter({ hasText: /fixed time/i }).first();
      if (blockCount > 1 && (await onFixed.count().catch(() => 0))) {
        await onFixed.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
        await this.page
          .locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option'], .ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-dropdown-menu-item")
          .filter({ hasText: /duration/i })
          .first()
          .click({ timeout: TIMEOUTS.SHORT })
          .catch(() => {});
        await this.pause(500);
        console.log(`[create-event] stage block ${bi + 1} was on Fixed time (a copied stage keeps its stored end) — switched it to Duration`);
      }
      const valueCol = scope.locator("[class*='inputCol']").filter({ hasText: /^\s*\d+\s*(Mins?|Minutes?|Hours?)\s*$/i }).first();
      const inner = (await valueCol.evaluate((e) => e.outerHTML.replace(/\s+/g, " ").slice(0, 600)).catch(() => "")) || "";
      console.log(`[create-event] duration value control: ${inner || "not found"}`);
      // Evidence for a shorter road: what does the End time MODE select offer
      // besides "Duration"? (A fixed end time would allow a 3-minute window.)
      const modeSel = scope.locator("[class*='inputCol'] .ant-select").filter({ hasText: /duration/i }).first();
      if (await modeSel.count()) {
        await modeSel.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
        const modeOpts = this.page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option'], .ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-dropdown-menu-item");
        await modeOpts.first().waitFor({ state: "visible", timeout: 3_000 }).catch(() => {});
        const modes = (await modeOpts.allTextContents()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
        console.log(`[create-event] end-time mode options: ${modes.join(" | ") || "(none read)"}`);
        await this.page.keyboard.press("Escape").catch(() => {});
      }
      let chosen: number | null = null;
      // The mode select offers "Duration | Fixed time" (captured 2026-09-11).
      // Below the smallest preset (30 min), switch to Fixed time and set an
      // explicit end a few minutes out; capture the panel in that mode so the
      // next iteration is built on evidence if the pickers differ.
      // On a multi-stage event every stage stays on DURATION: the app's publish check compares
      // the stages' raw eventEndTime values, which hold a length for "Duration" but a clock
      // timestamp for "Fixed time", so a fixed technical end beside a duration RFQ is always
      // refused ("RFP duration exceeds RFQ end time") — BUG-85. Equal durations compare equal.
      // Tried 29 Oct: Fixed time on every stage. Switching the first stage to Fixed time left the drawer showing
      // one stage block, the RFQ kept 30 min, and the step failed outright. So a multi-stage event stays on
      // Duration, and a short window there still needs the drawer worked out from screenshots.
      if (blockCount > 1 && minutes < 30 && bi === 0) {
        console.log(`[create-event] asked ${minutes} min on a ${blockCount}-stage event — keeping every stage on Duration (a fixed end beside a duration is refused by the app's own check, BUG-85)`);
      }
      if (minutes < 30 && blockCount === 1 && (await modeSel.count())) {
        await modeSel.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
        const fixed = this.page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option'], .ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-dropdown-menu-item").filter({ hasText: /fixed/i }).first();
        if (await fixed.count()) {
          await fixed.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
          await this.pause(500);
          const end = new Date(Date.now() + (minutes + 1) * 60_000);
          const hh = end.getHours() % 12 || 12;
          const mm = String(end.getMinutes()).padStart(2, "0");
          const ampm = end.getHours() >= 12 ? "PM" : "AM";
          const timeText = `${String(hh).padStart(2, "0")}:${mm} ${ampm}`;
          // THE END DATE TOO (16 Dec, FLOW-SA0141 at 11:38 PM): Fixed time opens on start + 30 min, which after 11:30 PM
          // is TOMORROW's date; only the time was set, so a 10-minute window was saved as "1 Days 10 Mins". The end's own
          // date is picked from the calendar (antd v3 cells are titled "December 16, 2026") when the box shows another.
          const endDate = scope.getByRole("textbox", { name: /select date/i }).last();
          const wantDate = end.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
          const hasDate = ((await endDate.inputValue().catch(() => "")) || "").trim();
          if (hasDate && hasDate !== wantDate) {
            await endDate.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
            const cellTitle = end.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
            const cell = this.page.locator(`.ant-calendar-picker-container td[title="${cellTitle}"]`).first();
            if (await cell.waitFor({ state: "visible", timeout: 3_000 }).then(() => true).catch(() => false)) await cell.click({ timeout: 2_000 }).catch(() => {});
            else await this.page.keyboard.press("Escape").catch(() => {});
            await this.pause(300);
            const nowDate = ((await endDate.inputValue().catch(() => "")) || "").trim();
            console.log(`[create-event] fixed end date: the box showed ${hasDate}, the end is ${wantDate} — ${nowDate === wantDate ? "picked" : `still ${nowDate}`}`);
          }
          // Fixed time (captured 2026-09-11): the End block gains textbox
          // "Select date" and textbox "Select time" (defaulting to start+30).
          // Typing into the antd v3 TimePicker input did not commit; drive its
          // panel columns — hour, minute, AM/PM — then verify the textbox.
          const endTime = scope.getByRole("textbox", { name: /select time/i }).last();
          if (await endTime.count()) {
            await endTime.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.SHORT }).catch(() => {});
            await endTime.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
            const panelSel = this.page.locator(".ant-time-picker-panel:not(.ant-time-picker-panel-hidden), .ant-time-picker-panel");
            const opened = await panelSel.first().waitFor({ state: "visible", timeout: 4_000 }).then(() => true).catch(() => false);
            if (opened) {
              const cols = panelSel.first().locator(".ant-time-picker-panel-select");
              const pickIn = async (col: number, text: string) => {
                const li = cols.nth(col).locator("li").filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) }).first();
                if (await li.count()) {
                  await li.scrollIntoViewIfNeeded({ timeout: 2_000 }).catch(() => {});
                  await li.click({ timeout: 2_000 }).catch(() => {});
                }
              };
              const n = await cols.count();
              await pickIn(0, String(hh).padStart(2, "0"));
              await pickIn(1, mm);
              if (n >= 3) await pickIn(2, ampm);
              const okBtn = panelSel.first().getByRole("button", { name: /^ok$/i });
              if (await okBtn.count()) await okBtn.click({ timeout: 2_000 }).catch(() => {});
              else await this.page.keyboard.press("Escape").catch(() => {});
            } else {
              await endTime.fill(timeText).catch(() => {});
              await this.page.keyboard.press("Enter").catch(() => {});
            }
            await this.pause(400);
            const now = ((await endTime.inputValue().catch(() => "")) || "").trim();
            if (now === timeText) {
              chosen = minutes;
              console.log(`[create-event] schedule fixed end time set to ${timeText} (${minutes} min from now)`);
            } else {
              console.log(`[create-event] Fixed time: asked ${timeText}, the picker kept "${now}" — falling back to the duration preset`);
              await modeSel.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
              await this.page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option'], .ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-dropdown-menu-item").filter({ hasText: /duration/i }).first().click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
            }
          } else {
            console.log("[create-event] Fixed time mode chosen but no end 'Select time' textbox found — falling back to the duration preset");
            await modeSel.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
            await this.page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option'], .ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-dropdown-menu-item").filter({ hasText: /duration/i }).first().click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
          }
        } else {
          await this.page.keyboard.press("Escape").catch(() => {});
        }
      }
      if (chosen === null && (await valueCol.count())) {
        const input = valueCol.locator("input").first();
        const clickTarget = (await valueCol.locator(".ant-select, .ant-select-selection, [role='combobox']").count())
          ? valueCol.locator(".ant-select, .ant-select-selection, [role='combobox']").first()
          : valueCol;
        await clickTarget.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.SHORT }).catch(() => {});
        await clickTarget.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
        const options = this.page.locator(
          ".ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option'], .ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-dropdown-menu-item, .ant-dropdown:not(.ant-dropdown-hidden) .ant-dropdown-menu-item, [role='listbox'] [role='option']",
        );
        const opened = await options.first().waitFor({ state: "visible", timeout: 4_000 }).then(() => true).catch(() => false);
        const toMinutes = (t: string) => {
          const m = t.match(/(\d+)\s*(mins?|minutes?|hours?|hrs?|days?)/i);
          if (!m) return NaN;
          const n = Number(m[1]);
          return /hour|hr/i.test(m[2]) ? n * 60 : /day/i.test(m[2]) ? n * 1440 : n;
        };
        if (opened) {
          const texts = (await options.allTextContents()).map((t) => t.replace(/\s+/g, " ").trim());
          const ranked = texts.map((t, i) => ({ t, i, m: toMinutes(t) })).filter((o) => Number.isFinite(o.m)).sort((a, b) => a.m - b.m);
          const pick = ranked.find((o) => o.m >= minutes) ?? ranked[ranked.length - 1];
          if (pick) {
            await options.nth(pick.i).click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
            chosen = pick.m;
            console.log(`[create-event] schedule duration: asked ${minutes} min, chose preset "${pick.t}" (options: ${ranked.map((o) => o.t).join(", ")})`);
          } else {
            await this.page.keyboard.press("Escape").catch(() => {});
            console.log(`[create-event] the duration dropdown had no readable presets: ${texts.join(", ")}`);
          }
        } else if (await input.count()) {
          await input.fill("").catch(() => {});
          await input.fill(String(minutes)).catch(() => {});
          await this.page.keyboard.press("Tab").catch(() => {});
          chosen = minutes;
          console.log(`[create-event] schedule duration typed: ${minutes} min`);
        } else {
          console.log("[create-event] the duration value control opened nothing and has no input — keeping the default window");
        }
      } else {
        console.log("[create-event] no duration value column in the Schedule panel — keeping the default window");
      }
      // Single-stage "Schedule Event" drawer (seen 13 Dec 2026): the end time is a Duration CHIP ("30 Mins") that opens
      // the presets 30 Mins / 1 Hrs / 4 Hrs / 1 Days / Custom duration — no value column, no ant-select.
      if (chosen === null) {
        const chipRe = /^\s*\d+\s*(mins?|minutes?|hrs?|hours?|days?)\s*$/i;
        const chip = panel.locator("button, [role='button'], .ant-tag, span, div").filter({ hasText: chipRe }).last();
        if (await chip.count().catch(() => 0)) {
          const toMin = (t: string) => {
            const m = t.match(/(\d+)\s*(mins?|minutes?|hours?|hrs?|days?)/i);
            return m ? (/hour|hr/i.test(m[2]) ? Number(m[1]) * 60 : /day/i.test(m[2]) ? Number(m[1]) * 1440 : Number(m[1])) : NaN;
          };
          await chip.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.SHORT }).catch(() => {});
          await chip.click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
          const menu = this.page.locator(
            ".ant-dropdown:not(.ant-dropdown-hidden) li, .ant-dropdown:not(.ant-dropdown-hidden) [role='menuitem'], .ant-popover:not(.ant-popover-hidden) li, .ant-popover:not(.ant-popover-hidden) button, .ant-select-dropdown:not(.ant-select-dropdown-hidden) [role='option'], [role='listbox'] [role='option'], [role='menu'] [role='menuitem']",
          );
          const opened = await menu.first().waitFor({ state: "visible", timeout: 4_000 }).then(() => true).catch(() => false);
          if (opened) {
            const texts = (await menu.allTextContents()).map((t) => t.replace(/\s+/g, " ").trim());
            const ranked = texts.map((t, i) => ({ t, i, m: toMin(t) })).filter((o) => Number.isFinite(o.m)).sort((a, b) => a.m - b.m);
            const pick = ranked.find((o) => o.m >= minutes) ?? ranked[ranked.length - 1];
            if (pick) {
              await menu.nth(pick.i).click({ timeout: TIMEOUTS.SHORT }).catch(() => {});
              chosen = pick.m;
              console.log(`[create-event] schedule duration (chip): asked ${minutes} min, chose preset "${pick.t}" (options: ${ranked.map((o) => o.t).join(", ")})`);
            } else {
              await this.page.keyboard.press("Escape").catch(() => {});
              console.log(`[create-event] the duration chip opened no readable presets: ${texts.join(", ")}`);
            }
          } else {
            console.log("[create-event] the duration chip opened nothing — keeping the default window");
          }
        }
      }
      chosenPerBlock.push(chosen);
      }
      const kept = chosenPerBlock.filter((c): c is number => typeof c === "number");
      this.scheduleMinutesChosen = kept.length === chosenPerBlock.length && kept.length ? Math.max(...kept) : kept[0] ?? null;
    }

    // What each stage block will save — its own "Event will end at …" line — read back before
    // saving, so the step reports what the app holds rather than what was typed.
    {
      const text = (await panel.innerText().catch(() => "")) || "";
      if (process.env.UI_DUMP_SCHEDULE) {
        const { writeFileSync } = await import("node:fs");
        writeFileSync(process.env.UI_DUMP_SCHEDULE + ".after", text);
      }
      const parts = text.split(/\n(?=\d+\.\s)/);
      for (const part of parts) {
        const name = /^(\d+\.\s*[^\n]+)/.exec(part)?.[1]?.trim();
        const end = /Event will end at\s+([^\n]+)/i.exec(part)?.[1]?.trim();
        if (end) this.scheduleWindows.push({ stage: name ?? "event", endsAt: end });
      }
      if (this.scheduleWindows.length) console.log(`[create-event] schedule windows: ${this.scheduleWindows.map((w) => `${w.stage} ends ${w.endsAt}`).join(" · ")}`);
    }

    // Fixed time adds rows and pushes Save below the fold, and a forced click
    // on an off-screen element fails with "outside of the viewport". So: close
    // any picker panel still open (it swallows scrolls), scroll Save into view
    // through the DOM, click normally, and only then retry forced.
    const openPicker = this.page.locator(".ant-time-picker-panel:not(.ant-time-picker-panel-hidden), .ant-calendar-picker-container:not([style*='display: none'])");
    if (await openPicker.count()) {
      await this.page.keyboard.press("Escape").catch(() => {});
      await panel.getByText(/schedule event/i).first().click({ timeout: 400 }).catch(() => {});
    }
    const saveBtn = panel.getByRole("button", { name: /save schedule/i }).first();
    await saveBtn.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" })).catch(() => {});
    await this.page.waitForTimeout(300);
    const box = await saveBtn.boundingBox().catch(() => null);
    console.log(`[create-event] Save Schedule at ${box ? `y=${Math.round(box.y)} h=${Math.round(box.height)}` : "no box"} (viewport ${this.page.viewportSize()?.height ?? "?"}px)`);
    // Ask first whether a pointer click would land (a trial click checks, it
    // does not click). On UAT the drawer clips it every time, and a real click
    // then spent 5 s timing out before the dispatch below — measured in the
    // RFQ journey's trace, every run.
    const lands = await saveBtn.click({ trial: true, timeout: 700 }).then(() => true).catch(() => false);
    let clicked = lands ? await saveBtn.click({ timeout: TIMEOUTS.SHORT }).then(() => true).catch(() => false) : false;
    if (!clicked && lands) {
      await saveBtn.evaluate((el) => el.scrollIntoView({ block: "end" })).catch(() => {});
      clicked = await saveBtn.click({ timeout: 1_500, force: true }).then(() => true).catch(() => false);
    }
    if (!clicked) {
      // The drawer's scroller clips the click point even when the box is on
      // screen. A dispatched click reaches the React handler without
      // hit-testing — the last resort, and logged as such.
      await saveBtn.dispatchEvent("click").catch(() => {});
      console.log("[create-event] Save Schedule: pointer clicks were clipped by the drawer — dispatched the click directly");
    }
    await this.waitForSpinnerHidden();
    // The drawer closes fast on a good save; do not block when it lingers (it
    // lingered past 5 s on every traced run, and the chip below is the proof).
    await panel.waitFor({ state: "hidden", timeout: 1_500 }).catch(() => {});
    await this.dismissDistractions();
    // What did the app keep? The chip is labelled by its own value —
    // "Now - 03:27 pm, 11th Sep (30 Mins)" — so it is the ground truth.
    const chip = this.page.locator("button:has(.anticon-clock-circle)").first();
    const chipText = (await chip.textContent().catch(() => null))?.replace(/\s+/g, " ").trim();
    console.log(`[create-event] schedule saved${chipText ? ` — chip reads: ${chipText}` : ""}`);
    const expect = this.scheduleMinutesChosen ?? minutes;
    if (expect && chipText && expect >= 30 && !new RegExp(`\\(\\s*${expect}\\s*Mins?\\)|\\(\\s*${expect / 60}\\s*Hours?\\)`, "i").test(chipText)) {
      console.log(`[create-event] WARNING: chose ${expect} min but the chip does not show it — the selection did not take`);
    }
    // A SHORT WINDOW IS READ BACK IN FULL (16 Dec): the step said "10 min" while the chip read "(1 Days 10 Mins)" and the
    // event ran a day. The chip's whole length — days, hours and minutes — must be the window chosen (±2 min for the
    // fixed end's extra minute); otherwise the step fails here, as an automation error, before anything is published.
    const len = chipText ? /\(([^)]*)\)\s*$/.exec(chipText)?.[1] ?? "" : "";
    if (expect && expect < 30 && len) {
      let got = 0;
      for (const m of len.matchAll(/(\d+)\s*(days?|hrs?|hours?|mins?|minutes?)/gi)) got += Number(m[1]) * (/day/i.test(m[2]) ? 1440 : /h/i.test(m[2]) ? 60 : 1);
      if (got && Math.abs(got - expect) > 2) throw new Error(`the schedule saved a ${got}-minute window, not the ${expect} minutes chosen — the chip reads “${chipText}” (not evidence about the product)`);
    }
  }

  /** Save the event as a draft instead of publishing (allow_draft_project_creation). */
  async saveAsDraft(): Promise<void> {
    await this.dismissDistractions();
    // The button exists on every create screen but the app DISABLES it until
    // the event has enough to be worth keeping. A run that only set a title
    // spent 10s failing to click it and reported a locator problem; the stuck
    // report's tree read `button "Save as draft" [disabled]`. Read the state
    // first and say what the screen says, so the report is about the product.
    const draft = this.page.getByRole("button", { name: /save as draft/i }).first();
    if (await draft.isVisible({ timeout: TIMEOUTS.SHORT }).catch(() => false)) {
      const disabled = (await draft.isDisabled().catch(() => false)) || (await draft.getAttribute("aria-disabled")) === "true";
      if (disabled) {
        // The button's accessible name is "icon: unordered-list Items 0" — no anchor.
        const items = (await this.page.getByRole("button", { name: /items\s*\d+/i }).first().textContent().catch(() => null))?.replace(/\s+/g, " ").trim();
        const picker = await this.templatePickerPresent();
        throw new Error(
          `Save as draft is DISABLED on this screen — the app will not keep a draft in this state` +
            ` (${picker ? "no template selected" : "template selected"}${items ? `, ${items}` : ""}).` +
            ` Add what the case expects a draft to hold before saving.`,
        );
      }
    }
    await this.click(
      [
        this.page.getByRole("button", { name: /save as draft/i }),
        this.page.getByText(/save as draft/i),
      ],
      { label: "save-as-draft", timeout: TIMEOUTS.MEDIUM },
    );
    // Some builds confirm in a modal.
    await this.clickIfPresent(
      [this.page.getByRole("dialog").getByRole("button", { name: /save|confirm|yes|draft/i })],
      { label: "save-draft-confirm", timeout: TIMEOUTS.SHORT },
    );
  }

}
