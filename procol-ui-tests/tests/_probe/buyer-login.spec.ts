// one-off probe (14 Dec): the buyer's on-screen sign-in, with the screen captured where it stops
import { test } from "@playwright/test";
import { LoginPage } from "../../src/pages/LoginPage.js";
import { loginOnScreen } from "../../src/db/dbLogin.js";
test("buyer login probe", async ({ page }) => {
  test.setTimeout(300_000);
  const out = process.env.PROBE_OUT!;
  try {
    const who = await loginOnScreen(page, 198678);
    console.log("signed in:", JSON.stringify({ how: who.how, fellBack: who.fellBackBecause ?? null }));
  } catch (e) {
    console.log("FAILED:", String((e as Error).message).split("\n").slice(0, 3).join(" | ").replace(/\d{6,}/g, "#"));
  }
  console.log("url:", page.url());
  const msgs = await page.locator(".ant-message, .ant-notification, [role=alert], .ant-form-item-explain").allInnerTexts().catch(() => []);
  console.log("messages:", JSON.stringify(msgs).replace(/\d{6,}/g, "#"));
  await page.screenshot({ path: `${out}/login.png` });
});
