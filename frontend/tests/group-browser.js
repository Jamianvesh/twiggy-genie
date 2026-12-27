import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const host = await browser.newPage();
  const guest = await browser.newPage();
  await host.goto(base);
  await host.waitForSelector(".empty");
  await host.locator(".suggestions button").first().click();
  await host.waitForSelector(".choices");
  await host.click("#share");
  await host.getByText("Create invite link").click();
  const link = await host.locator("dialog input").inputValue();
  await host.click("dialog [aria-label=Close]");
  await guest.goto(link);
  await guest.locator("dialog #content button").first().click();
  await host.waitForFunction(
    () => document.querySelector("#count").textContent === "2",
  );
  assert.equal(await host.locator(".choices").count(), 0);
  assert.equal(await guest.locator("#count").innerText(), "0");
  console.log(
    "A second browser added a dish and the previous approval was invalidated.",
  );
} finally {
  await browser.close();
}
