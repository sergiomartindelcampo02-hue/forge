/* End-to-end test: drives the real app in Chromium with Playwright.
 *
 *   node tests/e2e.cjs [path/to/logo.png]
 *
 * Starts the server on a throwaway data folder, walks through the whole flow
 * (business setup, logo, clients, invoices, live preview, PDF download,
 * statuses, outstanding total, persistence) and writes screenshots + PDFs to
 * tests/test-output/.
 */
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(__dirname, "test-output");
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
const LOGO = process.argv[2];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "folio-e2e-"));

let passed = 0;
const failures = [];
function check(name, cond, detail = "") {
  if (cond) { passed++; console.log("  ✓", name); }
  else { failures.push(name); console.log("  ✗", name, detail); }
}
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysFromNow = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const YEAR = new Date().getFullYear();
const moneyText = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + "/api/state"); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
}

(async () => {
  const server = spawn("python3", ["server.py", "--port", String(PORT), "--data", dataDir], {
    cwd: ROOT, env: { ...process.env, FOLIO_QUIET: "1" }, stdio: ["ignore", "inherit", "inherit"],
  });
  const browser = await chromium.launch();
  const errors = [];
  try {
    await waitForServer();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    // 400s are expected from the deliberate validation check below
    page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("400")) errors.push(m.text()); });
    page.on("dialog", (d) => d.accept());

    /* ---------------------------------------------------- business setup */
    console.log("Business details");
    await page.goto(BASE + "/");
    await page.waitForSelector("[data-testid=b-name]");
    check("first run lands on Business setup", page.url().endsWith("#/business"));
    check("currency defaults to MXN", (await page.inputValue("[data-testid=b-cur]")) === "MXN");
    check("default tax rate is 16", (await page.inputValue("[data-testid=b-rate]")) === "16");
    check("Silverback logo is pre-loaded", (await page.locator("[data-testid=logo-img]").count()) === 1);
    check("Silverback gold is the default invoice colour", (await page.locator(".swatch.on").getAttribute("data-c")) === "#fcc005");
    check("sidebar shows the Silverback mark", await page.locator(".rail .wordmark img.mark").isVisible());
    check("tab title is branded", (await page.title()).startsWith("Silverback"));
    await page.fill("[data-testid=b-name]", "Estudio Sol Diseño");
    await page.fill("[data-testid=b-tax]", "ESD210315AB1");
    await page.fill("[data-testid=b-addr]", "Av. Álvaro Obregón 120\nRoma Norte, CDMX 06700");
    await page.fill("[data-testid=b-email]", "hola@estudiosol.mx");
    await page.fill("#b-phone", "+52 55 1234 5678");
    await page.fill("#b-web", "estudiosol.mx");
    await page.fill("[data-testid=b-pay]", "BBVA México\nCLABE 012 180 00123456789 0\nEstudio Sol Diseño S.A. de C.V.");
    await page.click("[data-testid=b-save]");
    await page.waitForSelector(".toast:has-text('Business details saved')");
    if (LOGO) {
      await page.setInputFiles("[data-testid=logo-input]", LOGO);
      const before = await page.getAttribute("[data-testid=logo-img]", "src");
      await page.waitForFunction((b) => document.querySelector("[data-testid=logo-img]")?.getAttribute("src") !== b, before);
      check("custom logo upload replaces the default", true);
    }
    await page.screenshot({ path: path.join(OUT, "1-business.png"), fullPage: true });

    /* ------------------------------------------------------------ clients */
    console.log("Clients");
    await page.click("[data-testid=nav-clients]");
    const addClient = async (name, email, rfc, addr) => {
      await page.fill("[data-testid=c-name]", name);
      await page.fill("[data-testid=c-email]", email);
      await page.fill("[data-testid=c-tax]", rfc);
      await page.fill("[data-testid=c-addr]", addr);
      await page.click("[data-testid=c-save]");
      await page.waitForSelector(`.client-card:has-text("${name}")`);
    };
    await addClient("Café Tacuba S.A.", "pagos@cafetacuba.mx", "CTA990101XY2", "Tacuba 28, Centro\nCDMX 06000");
    await addClient("Hotel Marea", "finanzas@hotelmarea.com", "HMA150505QW3", "Blvd. Kukulcán km 9\nCancún, Q. Roo");
    check("two clients saved", (await page.locator("[data-testid=client-card]").count()) === 2);
    await page.click("[data-testid=c-save]"); // empty name now -> error
    await page.waitForSelector(".toast.err");
    check("empty client name is rejected", true);

    /* ---------------------------------------------------------- invoice 1 */
    console.log("Invoice 1: live preview, totals, PDF");
    await page.click("[data-testid=nav-new]");
    await page.waitForSelector("[data-testid=preview]");
    check("next number previewed as INV-YYYY-001", (await page.inputValue("[data-testid=number]")) === `INV-${YEAR}-001`);
    check("tax field pre-filled with 16", (await page.inputValue("[data-testid=tax]")) === "16");
    await page.selectOption("[data-testid=client-select]", { label: "Café Tacuba S.A." });
    check("preview shows client immediately", (await page.textContent("[data-testid=preview-client]")) === "Café Tacuba S.A.");

    await page.fill("[data-testid=item-desc-0]", "Brand identity — logo, palette & type system");
    await page.fill("[data-testid=item-qty-0]", "1");
    await page.fill("[data-testid=item-rate-0]", "18500");
    check("preview total updates while typing", (await page.textContent("[data-testid=preview-total]")) === moneyText(21460));
    await page.click("[data-testid=add-item]");
    await page.fill("[data-testid=item-desc-1]", "Menu design (pages)");
    await page.fill("[data-testid=item-qty-1]", "6");
    await page.fill("[data-testid=item-rate-1]", "1250.50");
    await page.click("[data-testid=add-item]");
    await page.fill("[data-testid=item-desc-2]", "Print-ready files & revisions (hours)");
    await page.fill("[data-testid=item-qty-2]", "3.5");
    await page.fill("[data-testid=item-rate-2]", "850");
    await page.fill("[data-testid=discount]", "10");
    // subtotal = 18500 + 7503 + 2975 = 28978 ; disc 2897.80 ; taxable 26080.20 ; IVA 4172.83 ; total 30253.03
    const exp1 = { subtotal: 28978, discount: 2897.8, tax: 4172.83, total: 30253.03 };
    check("subtotal", (await page.textContent("[data-testid=sum-subtotal]")) === moneyText(exp1.subtotal));
    check("10% discount", (await page.textContent("[data-testid=sum-discount]")) === "−" + moneyText(exp1.discount));
    check("IVA 16% on discounted amount", (await page.textContent("[data-testid=sum-tax]")) === moneyText(exp1.tax));
    check("total", (await page.textContent("[data-testid=sum-total]")) === moneyText(exp1.total));
    check("preview total matches form", (await page.textContent("[data-testid=preview-total]")) === moneyText(exp1.total));
    await page.fill("[data-testid=notes]", "Gracias por su preferencia. 50% anticipo recibido por separado.");
    await page.screenshot({ path: path.join(OUT, "2-editor.png"), fullPage: false });

    const [dl1] = await Promise.all([page.waitForEvent("download"), page.click("[data-testid=download]")]);
    const pdf1 = path.join(OUT, `INV-${YEAR}-001.pdf`);
    await dl1.saveAs(pdf1);
    check("PDF downloaded with invoice number as filename", dl1.suggestedFilename() === `INV-${YEAR}-001.pdf`, dl1.suggestedFilename());
    check("PDF is a real PDF", fs.readFileSync(pdf1).subarray(0, 5).toString() === "%PDF-");
    check("URL now points at saved invoice", /#\/invoice\/\w+/.test(page.url()));

    const state = await (await fetch(BASE + "/api/state")).json();
    check("server totals agree with browser totals", state.invoices[0].totals.total === exp1.total, JSON.stringify(state.invoices[0].totals));

    /* ------------------------------------------- invoice 2: overdue, quick client */
    console.log("Invoice 2: quick-add client, overdue");
    await page.click("[data-testid=nav-new]");
    await page.waitForSelector("[data-testid=preview]");
    await page.waitForFunction((n) => document.querySelector("[data-testid=number]")?.value === n, `INV-${YEAR}-002`, { timeout: 3000 }).catch(() => {});
    check("number auto-increments to 002", (await page.inputValue("[data-testid=number]")) === `INV-${YEAR}-002`);
    await page.click("[data-testid=quick-client]");
    await page.fill("[data-testid=qc-name]", "Galería Norte");
    await page.click("[data-testid=qc-save]");
    await page.waitForSelector(".toast:has-text('Galería Norte added')");
    await page.fill("[data-testid=issue]", daysFromNow(-45));
    await page.fill("[data-testid=due]", daysFromNow(-15));
    await page.fill("[data-testid=item-desc-0]", "Exhibition catalogue layout");
    await page.fill("[data-testid=item-rate-0]", "12000");
    await page.selectOption("[data-testid=discount-type]", "amount");
    await page.fill("[data-testid=discount]", "500");
    check("fixed discount applies", (await page.textContent("[data-testid=sum-total]")) === moneyText(13340));
    await page.click("[data-testid=save]");
    await page.waitForSelector(".toast:has-text('created')");

    /* ---------------------------------------------------------- invoice 3 */
    await page.click("[data-testid=nav-new]");
    await page.waitForSelector("[data-testid=preview]");
    await page.waitForFunction((n) => document.querySelector("[data-testid=number]")?.value === n, `INV-${YEAR}-003`, { timeout: 3000 }).catch(() => {});
    check("number auto-increments to 003", (await page.inputValue("[data-testid=number]")) === `INV-${YEAR}-003`);
    await page.selectOption("[data-testid=client-select]", { label: "Hotel Marea" });
    await page.fill("[data-testid=item-desc-0]", "Signage system — 24 pieces");
    await page.fill("[data-testid=item-qty-0]", "24");
    await page.fill("[data-testid=item-rate-0]", "975");
    await page.click("[data-testid=save]");
    await page.waitForSelector(".toast:has-text('created')");

    /* -------------------------------------------------- list & statuses */
    console.log("Invoice list, statuses, amount owed");
    await page.click("[data-testid=nav-invoices]");
    await page.waitForSelector("[data-testid=invoice-table]");
    const inv3 = 24 * 975 * 1.16; // 27144
    check("3 rows listed", (await page.locator("[data-testid=invoice-table] tbody tr").count()) === 3);
    check("INV-002 shows Overdue", (await page.textContent(`[data-testid=status-INV-${YEAR}-002]`)).trim() === "Overdue");
    check("INV-001 shows Pending", (await page.textContent(`[data-testid=status-INV-${YEAR}-001]`)).trim() === "Pending");
    check("owed = all three", (await page.textContent("[data-testid=kpi-owed]")) === moneyText(exp1.total + 13340 + inv3),
      await page.textContent("[data-testid=kpi-owed]"));
    check("overdue KPI", (await page.textContent("[data-testid=kpi-overdue]")) === moneyText(13340));

    await page.click(`[data-testid=status-INV-${YEAR}-003]`);
    await page.click("[data-testid=mark-paid]");
    await page.waitForSelector(`[data-testid=status-INV-${YEAR}-003].paid`);
    check("marking paid updates status", true);
    const owed = moneyText(r2(exp1.total + 13340));
    check("owed drops after payment", (await page.textContent("[data-testid=kpi-owed]")) === owed);
    check("sidebar owed matches", (await page.textContent("[data-testid=rail-owed]")) === owed);
    check("paid KPI", (await page.textContent("[data-testid=kpi-paid]")) === moneyText(inv3));

    await page.click("[data-testid=filter-overdue]");
    check("overdue filter", (await page.locator("[data-testid=invoice-table] tbody tr").count()) === 1);
    await page.click("[data-testid=filter-all]");
    await page.fill("[data-testid=search]", "marea");
    check("search by client", (await page.locator("[data-testid=invoice-table] tbody tr").count()) === 1);
    await page.fill("[data-testid=search]", "");
    await page.screenshot({ path: path.join(OUT, "3-invoices.png"), fullPage: true });

    const [dl3] = await Promise.all([page.waitForEvent("download"), page.click(`[data-testid=pdf-INV-${YEAR}-003]`)]);
    await dl3.saveAs(path.join(OUT, `INV-${YEAR}-003.pdf`));
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.click(`[data-testid=pdf-INV-${YEAR}-002]`)]);
    await dl2.saveAs(path.join(OUT, `INV-${YEAR}-002.pdf`));
    check("PDF download from list", true);

    /* ------------------------------------- edit keeps number; delete no reuse */
    console.log("Editing, deleting, persistence");
    await page.click(`[data-testid=row-INV-${YEAR}-001] .inv-no`);
    await page.waitForSelector("[data-testid=preview]");
    await page.fill("[data-testid=item-qty-1]", "8");
    await page.click("[data-testid=save]");
    await page.waitForSelector(".toast:has-text('saved')");
    const st2 = await (await fetch(BASE + "/api/state")).json();
    const e1 = st2.invoices.find((i) => i.number === `INV-${YEAR}-001`);
    check("edit keeps number and recalculates", e1 && e1.items[1].qty === 8 && e1.totals.subtotal === 31479, JSON.stringify(e1?.totals));

    await page.click("[data-testid=nav-invoices]");
    await page.click(`[data-testid=row-INV-${YEAR}-003] [data-del]`);
    await page.click("[data-testid=confirm-ok]");
    await page.waitForSelector(`[data-testid=row-INV-${YEAR}-003]`, { state: "detached" });
    const nn = await (await fetch(`${BASE}/api/invoices/next-number?date=${iso(new Date())}`)).json();
    check("deleted number is not reused", nn.number === `INV-${YEAR}-004`, nn.number);

    await page.reload();
    await page.waitForSelector("[data-testid=invoice-table]");
    check("data persists after reload", (await page.locator("[data-testid=invoice-table] tbody tr").count()) === 2);
    check("business persisted", (await page.textContent(".eyebrow")).includes("Estudio Sol Diseño"));

    /* ------------------------------------------------------- mobile pass */
    const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
    m.on("pageerror", (e) => errors.push(String(e)));
    await m.goto(BASE + "/#/invoices");
    await m.waitForSelector("[data-testid=invoice-table]");
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check("no horizontal overflow on phone", overflow <= 1, `overflow ${overflow}px`);
    await m.screenshot({ path: path.join(OUT, "4-mobile.png"), fullPage: true });
    await m.goto(BASE + "/#/invoice/new");
    await m.waitForSelector("[data-testid=preview]");
    const overflow2 = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check("editor fits on phone", overflow2 <= 1, `overflow ${overflow2}px`);

    check("no browser console errors", errors.length === 0, errors.join("\n"));
  } catch (e) {
    failures.push("crashed: " + e.message);
    console.error(e);
  } finally {
    await browser.close();
    server.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log("Failed:", failures); process.exit(1); }
})();

function r2(x) { return Math.round(x * 100) / 100; }
