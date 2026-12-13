/**
 * README screenshots (desktop 1440x900 and phone 390x844): home with example chips, the CBUCKS check, the wallet Exit Gap.
 *   BASE_URL=https://egress-exit.vercel.app OUT=./shots node scripts/readme-shots.mjs
 */
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = (process.env.BASE_URL || "https://egress-exit.vercel.app").replace(/\/$/, "");
const OUT = process.env.OUT || "./shots";
const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const browser = await chromium.launch();
for (const [name, viewport] of Object.entries(sizes)) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: name === "phone" ? 2 : 1 });
  const page = await ctx.newPage();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.screenshot({ path: OUT + "/home-" + name + ".png" });
  await page.goto(BASE + "/check/demo?amount=1000", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForSelector(".pb-line", { timeout: 60000 });
  await page.screenshot({ path: OUT + "/check-cbucks-" + name + ".png" });
  const vs = await page.$(".pb-stats");
  if (vs) { await vs.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -260)); await page.screenshot({ path: OUT + "/check-cbucks-exit-" + name + ".png" }); }
  await page.goto(BASE + "/?demo=1", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(4000);
  const gap = await page.$(".reveal, .exit-gap, #results");
  if (gap) await gap.scrollIntoViewIfNeeded();
  await page.screenshot({ path: OUT + "/wallet-exit-gap-" + name + ".png" });
  await ctx.close();
}
await browser.close();
console.log("saved to " + OUT);
