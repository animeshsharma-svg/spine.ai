import { Page } from "@playwright/test";
import { BasePage } from "./BasePage.js";
import { CONFIG, STORAGE_KEYS, TIMEOUTS, NAV } from "../config.js";
import { cacheProcolAssets } from "../support/assetCache.js";

/**
 * Buyer console login. Verified live on cpanel.ag-ri.in:
 *   phone textbox -> "Send OTP" -> OTP password field -> "Login" submit -> /home
 *
 * Selectors are resilient: role-based first, css/placeholder fallbacks after.
 */
export class LoginPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  private phoneCandidates() {
    const p = this.page;
    return [
      p.getByRole("textbox", { name: /phone/i }),
      p.getByPlaceholder(/phone/i),
      p.locator('input[type="text"]').first(),
    ];
  }

  private sendOtpCandidates() {
    const p = this.page;
    return [
      p.getByRole("button", { name: /send otp|send verification code/i }),
      // exact words: "Continue with Email" / "Continue with Google" on the email-first page are not send-OTP
      p.getByRole("button", { name: /^\s*(get otp|continue|next)\s*$/i }),
      // On this build the send-OTP control is an unlabeled submit next to phone.
      p.locator('form button[type="submit"]'),
      p.locator("form button").first(),
    ];
  }

  private otpCandidates() {
    const p = this.page;
    return [
      p.getByRole("textbox", { name: /password|otp/i }),
      p.getByPlaceholder(/otp/i),
      p.locator('input[type="password"]'),
    ];
  }

  private loginCandidates() {
    const p = this.page;
    return [
      p.getByRole("button", { name: /^log ?in$/i }),
      p.locator('button[type="submit"]'),
    ];
  }

  async goto(): Promise<void> {
    // Ensure the app talks to the intended backend before the SPA boots.
    await this.page.addInitScript(
      ({ apiUrl, key }: { apiUrl: string; key: string }) => {
        try {
          localStorage.setItem(key, apiUrl);
        } catch {
          /* ignore */
        }
      },
      { apiUrl: CONFIG.apiUrl, key: STORAGE_KEYS.selectedApi },
    );
    // Retry the first navigation. Everything downstream depends on this one
    // request, and a single slow response here fails the whole suite at setup
    // with a bare "page.goto: Timeout" — the least informative failure we can
    // produce, and the one most likely to be transient.
    // Open the console's root, not /login: a direct load of /login never reaches DOMContentLoaded on the UAT
    // console (13 Dec: 30 s+ timeouts, while / loads in ~4 s), and a signed-out console sends the root to
    // its login screen by itself. /login stays the last try.
    const base = CONFIG.appUrl.replace(/\/$/, "");
    const urls = [`${base}/`, `${base}/`, `${base}/login`];
    let url = urls[0];
    let lastErr: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      url = urls[attempt - 1];
      try {
        // the UAT console's first paint can take 25–90 s when it is busy (13 Dec): give the sign-in page room
        await cacheProcolAssets(this.page.context()); // Procol's 4 MB bundle from disk after the first run (13 Dec)
        await this.page.goto(url, { ...NAV, timeout: Math.max(NAV.timeout, 120_000) });
        // the console routes itself to its login screen; wait for that before looking for the fields
        await this.page.waitForURL(/\/login/, { timeout: 20_000 }).catch(() => {});
        lastErr = undefined;
        break;
      } catch (err) {
        lastErr = err;
        console.log(`[login] navigation to ${url} failed (attempt ${attempt}/3) — retrying`);
        await this.page.waitForTimeout(3_000);
      }
    }
    if (lastErr) throw lastErr;
    await this.dismissDistractions();
    console.log("[login] opened the sign-in page");
  }

  /**
   * Full phone-OTP login. Validates each step and surfaces inline/toast errors
   * as thrown errors so failures are legible.
   */
  /**
   * Narrated as it goes, one `[login]` line per thing a person would see
   * happen, so the sign-in shows up in the run's trail and report as steps
   * ("typed the phone number", "the code field appeared", "signed in") rather
   * than as a silent gap before the first real screen. Only the last four
   * digits of the phone are ever printed; the code never is.
   */
  async login(
    phone = CONFIG.buyerPhone,
    otp = CONFIG.otp,
  ): Promise<void> {
    const ending = phone.slice(-4);
    // Newer builds (p2p-v4 preview, 10 Dec) open on an Email box: switch to the phone sign-in first.
    const toMobile = this.page.getByRole("button", { name: /continue with mobile number/i });
    if (await toMobile.waitFor({ state: "visible", timeout: 8_000 }).then(() => true).catch(() => false)) {
      await toMobile.click();
      console.log("[login] the page opened on email — chose Continue with Mobile Number");
    }
    await this.fill(this.phoneCandidates(), phone, { label: "phone", timeout: TIMEOUTS.MEDIUM });
    await this.click(this.sendOtpCandidates(), { label: "send-otp" });
    console.log(`[login] typed the phone number ending ${ending} and asked for a one-time code`);

    // The OTP field appearing is proof send-OTP succeeded.
    const otpField = await this.expect(this.otpCandidates(), {
      label: "otp-field",
      timeout: TIMEOUTS.LONG,
    });
    console.log("[login] the one-time code field appeared");
    // Six one-digit boxes ("OTP 1" … "OTP 6", p2p-v4 preview): one digit per box; else the single field.
    const boxes = this.page.getByRole("textbox", { name: /^OTP \d+$/ });
    const n = await boxes.count();
    if (n > 1 && otp.length <= n) {
      for (let i = 0; i < otp.length; i++) await boxes.nth(i).fill(otp[i], { timeout: TIMEOUTS.MEDIUM });
    } else {
      await otpField.fill(otp, { timeout: TIMEOUTS.MEDIUM });
    }

    await this.click(this.loginCandidates(), { label: "login-submit" });
    console.log("[login] typed the code and pressed Login");

    // Success = we leave /login. Race it against an error toast for a fast, clear failure.
    const left = await this.page
      .waitForURL((url) => !url.pathname.includes("/login"), { timeout: TIMEOUTS.LONG })
      .then(() => true)
      .catch(() => false);

    if (!left) {
      const err =
        (await this.errorToastText(1_000)) ||
        (await this.page.locator('p[role="alert"]').first().textContent().catch(() => null));
      console.log(`[login] the login screen did not let us in${err ? ` — the app said: ${err}` : ""}`);
      throw new Error(`Login did not complete (still on /login). ${err ? `Reason: ${err}` : "No error surfaced."}`);
    }
    console.log(`[login] signed in — the app opened ${new URL(this.page.url()).pathname}`);
  }

  /** True once an access token is present in localStorage. */
  async isLoggedIn(): Promise<boolean> {
    return this.page.evaluate((key) => !!localStorage.getItem(key), STORAGE_KEYS.accessToken);
  }
}
