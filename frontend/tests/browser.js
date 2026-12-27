import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1350, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(process.argv[2] || "http://localhost:3000");
  await page.waitForSelector(".empty");
  await page.locator(".suggestions button").first().click();
  await page.waitForSelector(".choices");
  assert.match(await page.locator("#messages").innerText(), /Reply yes/);
  await page.click(".choices button:first-child");
  await page.waitForSelector("#tracking:not(:empty)");
  console.log("Checkout:", await page.locator("#tracking").innerText());
  await page.waitForFunction(() =>
    document.querySelector("#messages").innerText.includes("Accepted"),
  );
  console.log("Pushed update:", await page.locator("#tracking").innerText());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click("#fresh");
  await page.waitForSelector("#welcome");
  assert(
    await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
  );
  assert.deepEqual(errors, []);
  console.log("Mobile layout and reset OK");
} finally {
  await browser.close();
}
