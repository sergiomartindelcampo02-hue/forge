/* Online host for the Silverback invoice app.
 *
 * Loaded before app.js in the published page. It provides window.INVOICE_HOST,
 * which replaces the local Python server:
 *   - the same JSON "API" (state, business, logo, clients, invoices, numbering),
 *     implemented in the browser and saved to the page's private database
 *     (each signed-in person's own data/users/<id>/ area);
 *   - branded PDFs drawn with jsPDF to match pdfgen.py, offered through the
 *     platform's downloads capability;
 *   - in-memory routing (the page runs in a frame where #/paths don't persist).
 * Shared helpers (computeTotals, money, fmtDate, fmtQty, r2, num, statusOf)
 * come from app.js, which is loaded after this file.
 */
"use strict";
(() => {
  const BRAND_LOGO = "brand/logo-horizontal.png";
  const DEFAULT_BUSINESS = {
    name: "", taxId: "", address: "", email: "", phone: "", website: "",
    paymentDetails: "", defaultNotes: "Thank you for your business.",
    currency: "MXN", taxLabel: "IVA", defaultTaxRate: 16, paymentTermsDays: 30,
    accentColor: "#fcc005", logoVersion: 1, logoRemoved: false,
  };
  const BUSINESS_FIELDS = Object.keys(DEFAULT_BUSINESS).filter((k) => !["logoVersion", "logoRemoved"].includes(k));
  const CLIENT_FIELDS = ["name", "contact", "email", "taxId", "address"];
  const INVOICE_FIELDS = ["clientId", "client", "issueDate", "dueDate", "items", "taxRate",
    "discountType", "discountValue", "notes", "status", "paidDate"];

  const M = { business: { ...DEFAULT_BUSINESS }, clients: [], invoices: [], counters: {}, logo: null };
  let db = null, root = null, mode = "memory", saveNote = "";
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const fail = (msg) => { throw new Error(msg); };

  /* ------------------------------------------------------------ storage */
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

  const ready = (async () => {
    if (!window.claude || typeof window.claude.use !== "function") {
      saveNote = "Preview mode: changes last until you close this page."; return;
    }
    try {
      await withTimeout((async () => {
        const [d, user] = await Promise.all([claude.use("db"), claude.use("user")]);
        const id = user ? await user.id() : null;
        if (!d || !id) { saveNote = "Sign in to claude.ai to keep your invoices. Changes in this visit aren't saved."; return; }
        const base = `data/users/${id}`;
        const prof = d.doc(`${base}/profile`);
        const [b, c, lg, cl, inv] = await Promise.all([
          d.doc(`${base}/business`).get(), d.doc(`${base}/counters`).get(), d.doc(`${base}/logo`).get(),
          prof.collection("clients").get(), prof.collection("invoices").get(),
        ]);
        if (b.exists) M.business = { ...DEFAULT_BUSINESS, ...b.data() };
        if (c.exists) M.counters = { ...c.data() };
        if (lg.exists && lg.data().dataUrl) M.logo = lg.data().dataUrl;
        M.clients = cl.docs.map((x) => ({ ...clone(x.data()), id: x.id }));
        M.invoices = inv.docs.map((x) => ({ ...clone(x.data()), id: x.id }));
        db = d; root = base; mode = "db";
      })(), 12000);
    } catch (e) {
      db = null; mode = "memory";
      saveNote = "Couldn't reach saved data right now. Changes in this visit aren't saved; reload to try again.";
    }
  })();

  // one write at a time per document
  const queues = new Map();
  function persist(path, data) {
    if (!db) return Promise.resolve();
    const prev = queues.get(path) || Promise.resolve();
    const next = prev.catch(() => {}).then(() => (data === null ? db.doc(path).delete() : db.doc(path).set(data)))
      .catch((e) => {
        const msg = e && e.code === "quota_exceeded" ? "Storage is full: delete some old invoices." : "Couldn't save that change. Check your connection.";
        window.dispatchEvent(new CustomEvent("invoice-host-error", { detail: msg }));
        throw e;
      });
    queues.set(path, next);
    return next;
  }
  const P = {
    business: () => `${root}/business`, counters: () => `${root}/counters`, logo: () => `${root}/logo`,
    client: (id) => `${root}/profile/clients/${id}`, invoice: (id) => `${root}/profile/invoices/${id}`,
  };
  const strip = (o) => { const c = clone(o); delete c.id; return c; };

  /* -------------------------------------------------------- business logic */
  const yearOf = (d) => (/^\d{4}/.test(d || "") ? +d.slice(0, 4) : new Date().getFullYear());
  function nextNumber(year) {
    let seq = +(M.counters[String(year)] || 0);
    for (const inv of M.invoices) {
      const m = /^INV-(\d{4})-(\d+)$/.exec(inv.number || "");
      if (m && +m[1] === year) seq = Math.max(seq, +m[2]);
    }
    return `INV-${year}-${String(seq + 1).padStart(3, "0")}`;
  }
  function cleanItems(items) {
    return (items || []).filter((it) => it && (String(it.description || "").trim() || it.qty || it.rate))
      .map((it) => ({ description: String(it.description || "").trim(), qty: it.qty, rate: it.rate }));
  }
  function applyInvoice(inv, data) {
    for (const k of INVOICE_FIELDS) if (k in data) inv[k] = clone(data[k]);
    if ("items" in data) inv.items = cleanItems(data.items);
    if ("clientId" in data && !("client" in data)) {
      const c = M.clients.find((x) => x.id === data.clientId);
      if (c) inv.client = Object.fromEntries(CLIENT_FIELDS.map((k) => [k, c[k] || ""]));
    }
    if (!["paid", "pending"].includes(inv.status)) inv.status = "pending";
    if (inv.status === "paid" && !inv.paidDate) inv.paidDate = todayISO();
    if (inv.status === "pending") inv.paidDate = null;
    inv.items = inv.items || [];
    inv.totals = computeTotals(inv);
    return inv;
  }

  async function shrinkLogo(dataUrl) {
    if (!/^data:image\/(png|jpe?g|webp);base64,/i.test(dataUrl || "")) {
      fail(/svg/i.test(dataUrl || "") ? "SVG logos aren't supported: export it as PNG" : "Logo must be a PNG, JPG or WebP image");
    }
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Couldn't read that image file")); i.src = dataUrl; });
    for (const maxW of [1100, 800, 560, 400]) {
      const k = Math.min(1, maxW / img.naturalWidth, (maxW * 0.4) / img.naturalHeight);
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      const out = cv.toDataURL("image/png");
      if (out.length < 230000) return out;
    }
    fail("That logo is too detailed to store: try a smaller PNG");
  }

  /* ---------------------------------------------------------------- "API" */
  async function request(method, path, body = {}) {
    await ready;
    const [route, query] = path.split("?");
    const parts = route.split("/").filter(Boolean);
    const B = M.business;

    if (method === "GET" && route === "/state") {
      const note = document.getElementById("host-note");
      if (saveNote && note) { note.textContent = saveNote; note.hidden = false; }
      return clone({ business: B, clients: M.clients, invoices: M.invoices });
    }
    if (method === "PUT" && route === "/business") {
      for (const k of BUSINESS_FIELDS) if (k in body) B[k] = body[k];
      await persist(P.business(), clone(B));
      return clone(B);
    }
    if (route === "/logo") {
      if (method === "PUT") {
        M.logo = await shrinkLogo(body.dataUrl);
        B.logoVersion = (+B.logoVersion || 0) + 1; B.logoRemoved = false;
        await persist(P.logo(), { dataUrl: M.logo });
      } else if (method === "DELETE") {
        M.logo = null; B.logoVersion = 0; B.logoRemoved = true;
        await persist(P.logo(), null);
      }
      await persist(P.business(), clone(B));
      return clone(B);
    }
    if (parts[0] === "clients") {
      if (parts.length === 1 && method === "POST") {
        if (!String(body.name || "").trim()) fail("Client name is required");
        const c = { id: uid(), ...Object.fromEntries(CLIENT_FIELDS.map((k) => [k, String(body[k] || "").trim()])) };
        M.clients.push(c);
        await persist(P.client(c.id), strip(c));
        return clone(c);
      }
      const c = M.clients.find((x) => x.id === parts[1]) || fail("Client not found");
      if (method === "PUT") {
        if ("name" in body && !String(body.name).trim()) fail("Client name is required");
        for (const k of CLIENT_FIELDS) if (k in body) c[k] = String(body[k]).trim();
        await persist(P.client(c.id), strip(c));
        return clone(c);
      }
      if (method === "DELETE") {
        M.clients = M.clients.filter((x) => x !== c);
        await persist(P.client(c.id), null);
        return { ok: true };
      }
    }
    if (method === "GET" && route === "/invoices/next-number") {
      const m = /date=(\d{4}-\d{2}-\d{2})/.exec(query || "");
      return { number: nextNumber(yearOf(m && m[1])) };
    }
    if (parts[0] === "invoices") {
      if (parts.length === 1 && method === "POST") {
        const inv = applyInvoice({ id: uid(), status: "pending", createdAt: new Date().toISOString() }, body);
        const year = yearOf(inv.issueDate);
        inv.number = nextNumber(year);
        M.counters[String(year)] = +inv.number.split("-")[2];
        M.invoices.push(inv);
        await persist(P.invoice(inv.id), strip(inv));
        await persist(P.counters(), clone(M.counters));
        return clone(inv);
      }
      const inv = M.invoices.find((x) => x.id === parts[1]) || fail("Invoice not found");
      if (method === "PUT" || method === "PATCH") {
        applyInvoice(inv, body);
        await persist(P.invoice(inv.id), strip(inv));
        return clone(inv);
      }
      if (method === "DELETE") {
        M.invoices = M.invoices.filter((x) => x !== inv);
        await persist(P.invoice(inv.id), null);
        return { ok: true };
      }
    }
    fail(`No route for ${method} ${route}`);
  }

  /* ------------------------------------------------------------------ PDF */
  const fontCache = {};
  const FONT_FILES = {
    Display: "ArchivoBlack-Regular.ttf", Sans: "Archivo-Regular.ttf", SansBold: "Archivo-Bold.ttf",
    Mono: "PlexMono-Regular.ttf", MonoMed: "PlexMono-Medium.ttf",
  };
  const toB64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  async function fontsB64() {
    await Promise.all(Object.entries(FONT_FILES).map(async ([name, file]) => {
      if (!fontCache[name]) fontCache[name] = toB64(await (await fetch(`fonts/${file}`)).arrayBuffer());
    }));
    return fontCache;
  }
  let brandLogoData = null;
  async function logoData() {
    if (M.logo) return M.logo;
    if (M.business.logoRemoved || !M.business.logoVersion) return null;
    if (!brandLogoData) {
      const blob = await (await fetch(BRAND_LOGO)).blob();
      brandLogoData = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
    }
    return brandLogoData;
  }
  const imgSize = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res([1, 1]); i.src = src; });
  const rgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || "") || [0, "fcc005"]; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const light = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.6;

  async function renderPdf(inv) {
    if (!window.jspdf) fail("The PDF tool is still loading. Try again in a moment.");
    const B = M.business, cur = B.currency || "MXN";
    const t = computeTotals(inv), c = inv.client || {};
    const INK = [11, 11, 11], MUTED = [107, 105, 98], RULE = [224, 222, 215], WHITE = [255, 255, 255];
    const ACC = rgb(B.accentColor), onAcc = light(ACC) ? INK : WHITE, accOnDark = light(ACC) ? ACC : WHITE;
    const m$ = (v) => money(v, cur);

    const doc = new jspdf.jsPDF({ unit: "pt", format: "letter" });
    const F = await fontsB64();
    for (const [name, b64] of Object.entries(F)) { doc.addFileToVFS(`${name}.ttf`, b64); doc.addFont(`${name}.ttf`, name, "normal"); }
    doc.setProperties({ title: `Invoice ${inv.number || ""}`, author: B.name || "", subject: `Invoice for ${c.name || ""}`, creator: "Silverback invoices" });

    const W = 612, H = 792, ML = 50.4, FW = W - 2 * ML, TOP = 54, BOTTOM = H - 57.6;
    const font = (f, size, col = INK) => { doc.setFont(f, "normal"); doc.setFontSize(size); doc.setTextColor(...col); };
    const wrap = (text, f, size, width) => { font(f, size); return text ? doc.splitTextToSize(String(text), width) : []; };
    const lines = (arr, x, y, f, size, lead, col, opts) => { font(f, size, col); arr.forEach((ln, i) => doc.text(ln, x, y + i * lead, { baseline: "top", ...opts })); return arr.length * lead; };
    const rect = (x, y, w, h, col) => { doc.setFillColor(...col); doc.rect(x, y, w, h, "F"); };
    const hline = (x1, x2, y, w, col) => { doc.setDrawColor(...col); doc.setLineWidth(w); doc.line(x1, y, x2, y); };
    let y = TOP;

    /* header: logo | INVOICE + number tag */
    const logo = await logoData();
    let leftH = 0;
    if (logo) {
      const [iw, ih] = await imgSize(logo);
      const k = Math.min(187.2 / iw, 57.6 / ih);
      doc.addImage(logo, "PNG", ML, y, iw * k, ih * k, undefined, "FAST");
      leftH = ih * k;
    } else {
      leftH = lines(wrap(B.name || "Your business", "Display", 17, FW * 0.55), ML, y, "Display", 17, 20, INK);
    }
    font("Display", 29); doc.text("INVOICE", ML + FW, y - 2, { align: "right", baseline: "top" });
    const num = inv.number || "DRAFT";
    font("MonoMed", 10); const tw = doc.getTextWidth(num) + 12;
    rect(ML + FW - tw, y + 34, tw, 16, ACC);
    font("MonoMed", 10, onAcc); doc.text(num, ML + FW - 6, y + 37.5, { align: "right", baseline: "top" });
    let rightH = 50;
    if (statusOf(inv) === "paid") {
      font("SansBold", 8, [31, 107, 69]);
      doc.text(`PAID${inv.paidDate ? " · " + fmtDate(inv.paidDate) : ""}`, ML + FW, y + 56, { align: "right", baseline: "top" });
      rightH = 66;
    }
    y += Math.max(leftH, rightH) + 26;

    /* parties & dates */
    hline(ML, ML + FW, y, 0.6, RULE); y += 12;
    const taxId = (v) => (v ? (cur === "MXN" ? `RFC ${v}` : v) : "");
    const colW = [FW * 0.37, FW * 0.37, FW * 0.26], colX = [ML, ML + colW[0], ML + colW[0] + colW[1]];
    const party = (x, w, label, name, rows) => {
      let h = lines([label], x, y, "SansBold", 7, 10, MUTED) + 3;
      h += lines(wrap(name, "SansBold", 10, w), x, y + h, "SansBold", 10, 14, INK);
      const body = rows.filter(Boolean).flatMap((r) => wrap(r, "Sans", 9, w));
      return h + lines(body, x, y + h, "Sans", 9, 13, INK);
    };
    const h1 = party(colX[0], colW[0] - 14, "FROM", B.name || "", [B.address, taxId(B.taxId), B.email, B.phone, B.website].flatMap((r) => String(r || "").split("\n")));
    const h2 = party(colX[1], colW[1] - 14, "BILL TO", c.name || "—", [c.contact, c.address, taxId(c.taxId), c.email].flatMap((r) => String(r || "").split("\n")));
    let h3 = 0; const dx = colX[2];
    for (const [lab, val] of [["ISSUED", fmtDate(inv.issueDate)], ["DUE", fmtDate(inv.dueDate)]]) {
      h3 += lines([lab], dx, y + h3, "SansBold", 7, 10, MUTED) + 3;
      h3 += lines([val], dx, y + h3, "Sans", 9, 13, INK) + 8;
    }
    h3 += lines(["AMOUNT DUE"], dx, y + h3, "SansBold", 7, 10, MUTED) + 3;
    h3 += lines([m$(statusOf(inv) === "paid" ? 0 : t.total)], dx, y + h3, "Display", 16.5, 20, INK);
    y += Math.max(h1, h2, h3) + 28;

    /* items table */
    const cw = [FW * 0.52, FW * 0.10, FW * 0.19, FW * 0.19];
    const cx = [ML, ML + cw[0], ML + cw[0] + cw[1], ML + cw[0] + cw[1] + cw[2]];
    const tableHead = () => {
      font("SansBold", 7, INK);
      doc.text("DESCRIPTION", cx[0], y, { baseline: "top" });
      ["QTY", "RATE", "AMOUNT"].forEach((h, i) => doc.text(h, cx[i + 1] + cw[i + 1], y, { align: "right", baseline: "top" }));
      y += 16; hline(ML, ML + FW, y, 2.2, ACC); y += 8;
    };
    const newPage = () => { doc.addPage(); y = TOP; };
    tableHead();
    const items = inv.items || [];
    if (!items.length) { y += lines(["No line items"], ML, y, "Sans", 8, 11.5, MUTED) + 8; }
    items.forEach((it, i) => {
      const desc = String(it.description || "").split("\n").flatMap((p) => wrap(p, "Sans", 9.5, cw[0] - 4));
      const rowH = Math.max(desc.length, 1) * 13 + 16;
      if (y + rowH > BOTTOM) { newPage(); tableHead(); }
      lines(desc, cx[0], y, "Sans", 9.5, 13, INK);
      font("Mono", 9, INK);
      [fmtQty(it.qty), m$(it.rate || 0), m$(t.lines[i])].forEach((v, j) => doc.text(v, cx[j + 1] + cw[j + 1], y + 1, { align: "right", baseline: "top" }));
      y += rowH - 8; hline(ML, ML + FW, y, 0.5, RULE); y += 8;
    });
    y += 6;

    /* totals */
    const rows = [["Subtotal", m$(t.subtotal)]];
    if (t.discount > 0) rows.push([`Discount${inv.discountType !== "amount" ? ` (${fmtQty(inv.discountValue)}%)` : ""}`, "−" + m$(t.discount)]);
    rows.push([`${B.taxLabel || "Tax"} (${fmtQty(inv.taxRate || 0)}%)`, m$(t.tax)]);
    const TW = FW * 0.42, TX = ML + FW - TW, blockH = rows.length * 21 + 32;
    if (y + blockH > BOTTOM) newPage();
    rows.forEach(([l, v]) => {
      font("Sans", 9, MUTED); doc.text(l, TX + 10, y + 4, { baseline: "top" });
      font("Mono", 9, INK); doc.text(v, TX + TW - 10, y + 4, { align: "right", baseline: "top" });
      y += 21;
    });
    rect(TX, y, TW, 32, INK); rect(TX, y, 5, 32, ACC);
    font("SansBold", 10, WHITE); doc.text(`Total ${cur}`, TX + 12, y + 16, { baseline: "middle" });
    font("MonoMed", 12, accOnDark); doc.text(m$(t.total), TX + TW - 10, y + 16, { align: "right", baseline: "middle" });
    y += 32 + 30;

    /* notes & payment details */
    const blocks = [["NOTES", inv.notes], ["PAYMENT DETAILS", B.paymentDetails]].filter(([, v]) => v);
    if (blocks.length) {
      const bw = FW * 0.5 - 16;
      const bodies = blocks.map(([, v]) => String(v).split("\n").flatMap((p) => wrap(p, "Sans", 8, bw)));
      const bh = 12 + 13 + Math.max(...bodies.map((b) => b.length)) * 11.5;
      if (y + bh > BOTTOM) newPage();
      hline(ML, ML + FW, y, 0.6, RULE); y += 12;
      blocks.forEach(([label], i) => {
        const x = ML + i * FW * 0.5;
        lines([label], x, y, "SansBold", 7, 10, MUTED);
        lines(bodies[i], x, y + 13, "Sans", 8, 11.5, MUTED);
      });
    }

    /* band + footer on every page */
    const foot = [B.name, B.email, B.website].filter(Boolean).join(" · ");
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      rect(0, 0, W, 8, INK); rect(0, 8, W, 3, ACC);
      font("Sans", 7.5, MUTED);
      doc.text(foot, ML, H - 32.4, { baseline: "bottom" });
      doc.text(`${num} · Page ${p}`, ML + FW, H - 32.4, { align: "right", baseline: "bottom" });
    }
    return doc.output("arraybuffer");
  }

  async function downloadPdf(inv) {
    const data = await renderPdf(inv);
    const filename = `${inv.number || "invoice"}.pdf`;
    const dl = window.claude && typeof claude.use === "function" ? await claude.use("downloads") : null;
    if (!dl) {
      if (window.__invoiceTestSave) return window.__invoiceTestSave(filename, data); // local tests only
      fail("Downloads aren't available in this view. Open the page on claude.ai while signed in.");
    }
    try { await dl.save({ filename, data }); }
    catch (e) {
      if (e && e.code === "declined") return;
      if (e && e.code === "host_unavailable") fail("This app can't save files. Open the page in a browser to download the PDF.");
      fail("The PDF couldn't be saved. Please try again.");
    }
  }

  /* -------------------------------------------------------------- routing */
  let current = "";
  const listeners = [];
  window.INVOICE_HOST = {
    request,
    logoUrl: (b) => M.logo || (b.logoRemoved ? "" : BRAND_LOGO),
    downloadPdf,
    getRoute: () => current,
    setRoute: (h) => { current = h; listeners.forEach((fn) => fn()); },
    replaceRoute: (h) => { current = h; },
    listen: (fn) => listeners.push(fn),
    get mode() { return mode; },
  };
})();
