/**
 * End-to-end smoke test in a real browser (Playwright, Chromium).
 *   npm i --no-save playwright && npx playwright install chromium
 *   BASE_URL=http://localhost:3000 npm run test:e2e      (default: the live app)
 * Checks: demo reveal, Why? panel, token check, 390 px phone width with no sideways scroll, and the Blink endpoints.
 */
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = (process.env.BASE_URL || "https://egress-exit.vercel.app").replace(/\/$/, "");
const launch = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
const browser = await chromium.launch({ headless: true, ...launch });
let failed = 0;
const ok = (name, cond, extra = "") => { console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " · " + extra : "")); if (!cond) failed++; };

async function demoRun(width, height, label) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + "/");
  await page.getByRole("button", { name: "See a trapped token" }).click();
  const reveal = page.locator(".reveal");
  await reveal.waitFor({ timeout: 15000 });
  const text = await reveal.innerText();
  ok(label + ": reveal shows looks-like and you'd-get", /Looks like \$[\d,.]+/.test(text) && /You'd get about \$[\d,.]+/.test(text));
  ok(label + ": reveal is labelled with its source", /Live quote|Estimate|Sample/.test(text));
  ok(label + ": door cards rendered", (await page.locator("article").count()) > 0);
  await page.locator("article .why").first().click();
  const detail = page.locator(".detail").first();
  await detail.waitFor({ timeout: 10000 });
  const dt = await detail.innerText();
  ok(label + ": Why? opens with plain words", /If you sold it all now/.test(dt) && !/Private Party|Empty Room|Packed/.test(dt));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(label + ": no sideways scroll", overflow <= 1, "overflow " + overflow + " px");
  ok(label + ": no page errors", errors.length === 0, errors.join(" | ").slice(0, 200));
  await page.close();
}

await demoRun(1280, 900, "desktop");
await demoRun(390, 844, "390 px");

{ // token check
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(BASE + "/");
  await page.getByText("Check a token instead").click();
  await page.fill("#tc-mint", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN");
  await page.fill("#tc-usd", "2000");
  await page.getByRole("button", { name: "Check this token" }).click();
  const res = page.locator(".tc-result, .tcheck .status.err").first();
  await res.waitFor({ timeout: 20000 });
  ok("token check answers with a door", /If you bought \$2,000 of JUP/.test(await res.innerText()));
  await page.close();
}

{ // Blink endpoints (Solana Actions spec)
  const g = await fetch(BASE + "/api/actions/exit-check");
  const a = await g.json();
  ok("Action GET has CORS and spec fields", g.headers.get("access-control-allow-origin") === "*" && a.type === "action" && a.links?.actions?.length > 0);
  ok("Action buttons are read-only", a.links.actions.every((l) => l.type === "post" || l.type === "external-link"));
  const j = await (await fetch(BASE + "/actions.json")).json();
  ok("actions.json maps /check", j.rules?.some((r) => r.pathPattern === "/check"));
  const p = await fetch(BASE + "/api/actions/exit-check?wallet=demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: "9rSGNdVZTyHMJNRccbJqQrJedpdhTbaTf2j7dQ8FzAwF" }) });
  const pj = await p.json();
  ok("Action POST answers with text, never a transaction", p.ok && pj.type === "post" && !("transaction" in pj) && /Looks like \$/.test(pj.message || ""));
}

await browser.close();
console.log(failed ? failed + " check(s) failed" : "All smoke checks passed");
process.exit(failed ? 1 : 0);
