/**
 * End-to-end smoke test in a real browser (Playwright, Chromium).
 *   npm i --no-save playwright && npx playwright install chromium
 *   BASE_URL=http://localhost:3000 npm run test:e2e      (default: the live app)
 * Checks: check before you buy (home form, share link, demo token, unknown token), demo reveal, Why? panel, 390 px phone width with no sideways scroll, and the Blink endpoints.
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

{ // check before you buy: home form -> /check/<token>?amount=
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + "/");
  ok("home leads with check before you buy", /Thinking of buying\?/.test(await page.locator("h1").innerText()));
  await page.fill("#buy-token", "JUP");
  await page.fill("#buy-usd", "2000");
  await page.getByRole("button", { name: "Check the exit" }).click();
  const res = page.locator("#results, .status.err").first();
  await res.waitFor({ timeout: 30000 });
  const t = await res.innerText();
  ok("pre-buy answers with a round trip and a light", /Put in \$2,000, and if you sold today you'd get back about \$[\d,.]+/.test(t) && /(Green|Amber|Red|Grey) · /.test(t), t.slice(0, 120));
  ok("pre-buy URL is a share link", /\/check\/JUP\?amount=2000/.test(page.url()));
  ok("pre-buy: no sideways scroll at 390 px", (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
  ok("pre-buy: no page errors", errors.length === 0, errors.join(" | ").slice(0, 200));
  await page.close();
}

{ // demo token share link always answers; unknown token is a message, not a crash
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(BASE + "/check/demo?amount=2000");
  const t = await page.locator("#results").innerText();
  ok("demo token answers", /CBUCKS/.test(t) && /Put in \$2,000/.test(t));
  ok("share link has OG image", /\/api\/card\?buy=/.test(await page.locator('meta[property="og:image"]').getAttribute("content")));
  await page.goto(BASE + "/check/zzqqnotatoken?amount=500");
  ok("unknown token shows a message", /Couldn't find a Solana token/.test(await page.locator(".status.err").innerText()));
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
  ok("Action GET offers Check before you buy first", a.links.actions[0].label === "Check before you buy");
  const bp = await fetch(BASE + "/api/actions/exit-check?buy=demo&usd=2000", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: "9rSGNdVZTyHMJNRccbJqQrJedpdhTbaTf2j7dQ8FzAwF" }) });
  const bj = await bp.json();
  ok("Before-you-buy POST answers with text, never a transaction", bp.ok && bj.type === "post" && !("transaction" in bj) && /Put in \$2,000/.test(bj.message || ""), (bj.message || "").slice(0, 100));
}

await browser.close();
console.log(failed ? failed + " check(s) failed" : "All smoke checks passed");
process.exit(failed ? 1 : 0);
