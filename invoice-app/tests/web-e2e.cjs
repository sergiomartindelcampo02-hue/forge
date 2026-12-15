/* Tests the online build (web/dist) in Chromium with a stand-in for the
 * claude.ai page runtime: an in-browser db that survives reloads (via
 * localStorage), a user id and a downloads.save that captures the PDF.
 *
 *   python3 web/build.py && node tests/web-e2e.cjs [path/to/jspdf.umd.min.js]
 */
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "web", "dist");
const OUT = path.join(__dirname, "test-output", "web");
const PORT = 8797;
const BASE = `http://127.0.0.1:${PORT}`;
const JSPDF_LOCAL = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });

let passed = 0; const failures = [];
const check = (name, cond, detail = "") => { if (cond) { passed++; console.log("  ✓", name); } else { failures.push(name); console.log("  ✗", name, detail); } };
const YEAR = new Date().getFullYear();

const FAKE_RUNTIME = `
(() => {
  const KEY = "fake-db";
  const load = () => JSON.parse(localStorage.getItem(KEY) || "{}");
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const snap = (p, s) => ({ id: p.split("/").pop(), exists: p in s, data: () => s[p], metadata: { fromCache: false, hasPendingWrites: false } });
  const docRef = (p) => ({
    id: p.split("/").pop(), path: p,
    get: async () => snap(p, load()),
    set: async (d) => { const s = load(); s[p] = JSON.parse(JSON.stringify(d)); save(s); window.__writes = (window.__writes || 0) + 1; },
    delete: async () => { const s = load(); delete s[p]; save(s); },
    collection: (n) => colRef(p + "/" + n),
  });
  const colRef = (p) => ({
    path: p, doc: (id) => docRef(p + "/" + id),
    get: async () => { const s = load(); const n = p.split("/").length + 1;
      const docs = Object.keys(s).filter((k) => k.startsWith(p + "/") && k.split("/").length === n).sort().map((k) => snap(k, s));
      return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } }; },
  });
  const db = { doc: docRef, collection: colRef };
  const downloads = { save: async ({ filename, data }) => {
    const u = new Uint8Array(data); let b = ""; for (let i = 0; i < u.length; i++) b += String.fromCharCode(u[i]);
    window.__saved = { filename, b64: btoa(b) }; return { status: "saved" }; } };
  window.claude = { use: async (n) => ({ db, user: { id: async () => "user-123" }, downloads }[n] || null) };
})();`;

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: DIST, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    await ctx.addInitScript(FAKE_RUNTIME);
    if (JSPDF_LOCAL) await ctx.route(/cdn\.jsdelivr\.net\/npm\/jspdf/, (r) => r.fulfill({ path: JSPDF_LOCAL, contentType: "application/javascript" }));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

    console.log("Online build");
    await page.goto(BASE + "/index.html");
    await page.waitForSelector("[data-testid=b-name]");
    check("starts on Business setup", true);
    check("Silverback logo pre-loaded", (await page.locator("[data-testid=logo-img]").count()) === 1);
    check("nothing written before the user acts", (await page.evaluate(() => window.__writes || 0)) === 0);
    check("no storage warning when signed in", await page.locator("#host-note").isHidden());

    await page.fill("[data-testid=b-name]", "Silverback Studio");
    await page.fill("[data-testid=b-tax]", "SIL200101AB1");
    await page.fill("[data-testid=b-addr]", "Av. Reforma 222\nCDMX 06600");
    await page.fill("[data-testid=b-email]", "hola@silverback.mx");
    await page.fill("[data-testid=b-pay]", "BBVA · CLABE 012 180 00123456789 0");
    await page.click("[data-testid=b-save]");
    await page.waitForSelector(".toast:has-text('Business details saved')");

    await page.click("[data-testid=nav-clients]");
    await page.fill("[data-testid=c-name]", "Café Tacuba S.A.");
    await page.fill("[data-testid=c-email]", "pagos@cafetacuba.mx");
    await page.click("[data-testid=c-save]");
    await page.waitForSelector(".client-card");

    await page.click("[data-testid=nav-new]");
    await page.waitForFunction((n) => document.querySelector("[data-testid=number]")?.value === n, `INV-${YEAR}-001`);
    check("first number INV-YYYY-001", true);
    await page.selectOption("[data-testid=client-select]", { label: "Café Tacuba S.A." });
    await page.fill("[data-testid=item-desc-0]", "Brand identity — logo & type system");
    await page.fill("[data-testid=item-rate-0]", "18500");
    await page.click("[data-testid=add-item]");
    await page.fill("[data-testid=item-desc-1]", "Menu design (pages)");
    await page.fill("[data-testid=item-qty-1]", "6");
    await page.fill("[data-testid=item-rate-1]", "1250.50");
    await page.fill("[data-testid=discount]", "10");
    const total = await page.textContent("[data-testid=sum-total]");
    check("totals computed", total === "$27,147.13", total); // (18500+7503) -10% +16% IVA
    await page.click("[data-testid=download]");
    await page.waitForFunction(() => window.__saved, null, { timeout: 15000 });
    const saved = await page.evaluate(() => window.__saved);
    const pdfPath = path.join(OUT, saved.filename);
    fs.writeFileSync(pdfPath, Buffer.from(saved.b64, "base64"));
    check("PDF offered with invoice-number filename", saved.filename === `INV-${YEAR}-001.pdf`, saved.filename);
    check("PDF is a real PDF", fs.readFileSync(pdfPath).subarray(0, 5).toString() === "%PDF-");
    await page.screenshot({ path: path.join(OUT, "editor.png") });

    await page.click("[data-testid=nav-new]");
    await page.waitForFunction((n) => document.querySelector("[data-testid=number]")?.value === n, `INV-${YEAR}-002`);
    await page.selectOption("[data-testid=client-select]", { label: "Café Tacuba S.A." });
    await page.fill("[data-testid=issue]", `${YEAR - 1}-10-01`);
    await page.fill("[data-testid=due]", `${YEAR - 1}-10-31`);
    await page.fill("[data-testid=item-desc-0]", "Catalogue layout");
    await page.fill("[data-testid=item-rate-0]", "12000");
    await page.click("[data-testid=save]");
    await page.waitForSelector(".toast:has-text('created')");
    check("numbering follows the issue year", (await page.inputValue("[data-testid=number]")) === `INV-${YEAR - 1}-001`,
      await page.inputValue("[data-testid=number]"));

    /* persistence across a reload */
    await page.reload();
    await page.waitForSelector("[data-testid=invoice-table]");
    check("invoices persist after reload", (await page.locator("[data-testid=invoice-table] tbody tr").count()) === 2);
    check("overdue shows after reload", (await page.textContent(`[data-testid=status-INV-${YEAR - 1}-001]`)).trim() === "Overdue");
    check("owed total", (await page.textContent("[data-testid=kpi-owed]")) === "$41,067.13", await page.textContent("[data-testid=kpi-owed]"));
    await page.click(`[data-testid=status-INV-${YEAR}-001]`);
    await page.click("[data-testid=mark-paid]");
    await page.waitForSelector(`[data-testid=status-INV-${YEAR}-001].paid`);
    await page.click("[data-testid=nav-new]");
    await page.waitForFunction((n) => document.querySelector("[data-testid=number]")?.value === n, `INV-${YEAR}-002`);
    check("counter continues after reload", true);
    await page.click("[data-testid=nav-invoices]");
    await page.screenshot({ path: path.join(OUT, "invoices.png") });

    const [, pdfBtn] = [null, `[data-testid=pdf-INV-${YEAR}-001]`];
    await page.evaluate(() => { window.__saved = null; });
    await page.click(pdfBtn);
    await page.waitForFunction(() => window.__saved, null, { timeout: 15000 });
    const s2 = await page.evaluate(() => window.__saved);
    fs.writeFileSync(path.join(OUT, "paid-" + s2.filename), Buffer.from(s2.b64, "base64"));
    check("PDF from the list", true);

    const stored = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("fake-db"))));
    check("data kept in the viewer's private area", stored.length > 0 && stored.every((k) => k.startsWith("data/users/user-123/")), stored.join(", "));

    /* signed-out view: works, warns that nothing is saved */
    const anon = await browser.newPage();
    if (JSPDF_LOCAL) await anon.route(/cdn\.jsdelivr\.net\/npm\/jspdf/, (r) => r.fulfill({ path: JSPDF_LOCAL, contentType: "application/javascript" }));
    await anon.goto(BASE + "/index.html");
    await anon.waitForSelector("[data-testid=b-name]");
    await anon.waitForSelector("#host-note:not([hidden])");
    check("without the runtime it still works and says it won't save", (await anon.textContent("#host-note")).includes("close this page"));
    await anon.close();

    check("no console errors", errors.length === 0, errors.join("\n"));
  } catch (e) { failures.push("crashed: " + e.message); console.error(e); }
  finally { await browser.close(); server.kill(); }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
})();
