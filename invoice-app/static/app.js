/* Silverback invoices — local invoice generator (vanilla JS, no build step). */
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $("#view");
const S = { business: {}, clients: [], invoices: [] };

const ICON = {
  edit: '<svg viewBox="0 0 16 16"><path d="M11 2.5l2.5 2.5L6 12.5H3.5V10z"/></svg>',
  pdf: '<svg viewBox="0 0 16 16"><path d="M8 2v8m0 0l-3-3m3 3l3-3M3 13h10"/></svg>',
  trash: '<svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>',
  x: '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  plus: '<svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg>',
  search: '<svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>',
};

/* ------------------------------------------------------------ utilities */
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
/* round half-up to cents; toPrecision strips binary noise like 100.49999999 */
const r2 = (x) => Math.round(Number((x * 100).toPrecision(12))) / 100;
const SYMBOLS = { MXN: "$", USD: "$", CAD: "$", EUR: "€", GBP: "£" };
const money = (v, cur = S.business.currency || "MXN") => {
  const n = r2(num(v));
  return (n < 0 ? "-" : "") + (SYMBOLS[cur] ?? "") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const pad = (n) => String(n).padStart(2, "0");
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoDate(new Date());
const addDays = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return isoDate(new Date(y, m - 1, d + Number(n || 0))); };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (iso) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "—"; const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const fmtQty = (v) => String(+num(v).toFixed(4));

function computeTotals(inv) {
  const lines = (inv.items || []).map((it) => r2(num(it.qty) * num(it.rate)));
  const subtotal = r2(lines.reduce((a, b) => a + b, 0));
  const dv = Math.max(num(inv.discountValue), 0);
  const discount = inv.discountType === "amount"
    ? (subtotal > 0 ? r2(Math.min(dv, subtotal)) : 0)
    : r2(subtotal * Math.min(dv, 100) / 100);
  const taxable = r2(subtotal - discount);
  const tax = r2(taxable * Math.max(num(inv.taxRate), 0) / 100);
  return { lines, subtotal, discount, taxable, tax, total: r2(taxable + tax) };
}
const statusOf = (inv) => inv.status === "paid" ? "paid" : (inv.dueDate && inv.dueDate < todayISO() ? "overdue" : "pending");
const STATUS_LABEL = { paid: "Paid", pending: "Pending", overdue: "Overdue" };
const totalOf = (inv) => computeTotals(inv).total;

/* HOST: everything that depends on where the app runs. The default talks to
   the local Python server; the online build (web/host.js) sets
   window.INVOICE_HOST with the same shape before this script loads. */
const HOST = window.INVOICE_HOST || {
  async request(method, path, body) {
    const res = await fetch("/api" + path, {
      method, headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
  logoUrl: (b) => `/api/logo?v=${b.logoVersion}`,
  async downloadPdf(inv) {
    const a = document.createElement("a");
    a.href = `/api/invoices/${inv.id}/pdf`; a.download = `${inv.number}.pdf`;
    document.body.append(a); a.click(); a.remove();
  },
  getRoute: () => location.hash,
  setRoute: (h) => { location.hash = h; },        // fires hashchange -> onNavigate
  replaceRoute: (h) => history.replaceState(null, "", h),
  listen: (fn) => window.addEventListener("hashchange", fn),
};
const api = (method, path, body) => HOST.request(method, path, body);
const go = (h) => HOST.setRoute(h);

function toast(msg, err = false) {
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "");
  t.textContent = msg;
  $("#toasts").append(t);
  while ($("#toasts").children.length > 3) $("#toasts").firstChild.remove();
  setTimeout(() => t.remove(), 2800);
}

function confirmDialog(title, body, okLabel = "Delete") {
  const dlg = $("#confirm");
  $("#confirm-title").textContent = title;
  $("#confirm-body").textContent = body;
  $("[value=ok]", dlg).textContent = okLabel;
  dlg.returnValue = "";
  dlg.showModal();
  return new Promise((res) => dlg.addEventListener("close", () => res(dlg.returnValue === "ok"), { once: true }));
}

/* The business colour drives the invoice preview (as in the PDF); text on it
   switches between black and white so it stays readable for any colour. */
const isLight = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return true;
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
};
function setBrandVars(color) {
  const c = color || "#fcc005", root = document.documentElement.style;
  root.setProperty("--accent", c);
  root.setProperty("--brand-text", isLight(c) ? "#0b0b0b" : "#ffffff");
  root.setProperty("--brand-on-dark", isLight(c) ? c : "#ffffff");
}
function applyBrand() { setBrandVars(S.business.accentColor); }

function owedSummary() {
  let owed = 0, overdue = 0, nOpen = 0, nOver = 0, paidYear = 0, nPaid = 0;
  const year = String(new Date().getFullYear());
  for (const inv of S.invoices) {
    const st = statusOf(inv), t = totalOf(inv);
    if (st === "paid") { if ((inv.paidDate || inv.issueDate || "").startsWith(year)) { paidYear += t; nPaid++; } }
    else { owed += t; nOpen++; if (st === "overdue") { overdue += t; nOver++; } }
  }
  return { owed: r2(owed), overdue: r2(overdue), nOpen, nOver, paidYear: r2(paidYear), nPaid };
}
function refreshRail() {
  $("#rail-owed").textContent = money(owedSummary().owed);
}

/* --------------------------------------------------------------- router */
let dirty = false;
let currentRoute = "";
HOST.listen(async () => {
  if (dirty) {
    const target = HOST.getRoute();
    HOST.replaceRoute(currentRoute);
    if (!(await confirmDialog("Leave without saving?", "You have unsaved changes on this invoice.", "Leave"))) return;
    dirty = false;
    HOST.replaceRoute(target);
  }
  dirty = false;
  route();
});
// In-app links ("#/clients" etc.) go through the host so routing works anywhere.
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  if (a.getAttribute("href") !== HOST.getRoute()) go(a.getAttribute("href"));
});
window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

function route() {
  const h = HOST.getRoute() || "#/invoices";
  currentRoute = h;
  const [, page, id] = h.split("/");
  $$(".rail nav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === page || (page === "invoice" && a.dataset.nav === "invoices")));
  view.classList.remove("view-enter"); void view.offsetWidth; view.classList.add("view-enter");
  if (page === "invoice") return renderEditor(id);
  if (page === "clients") return renderClients(id);
  if (page === "business") return renderBusiness();
  return renderInvoices();
}

/* ============================================================ INVOICES */
const listState = { filter: "all", q: "" };

function renderInvoices() {
  const k = owedSummary();
  const setup = !S.business.name;
  view.innerHTML = `
    ${setup ? `<div class="banner" data-testid="setup-banner"><div><b>Set up your business first</b><p>Add your name, logo and payment details once — every invoice uses them.</p></div>
      <a class="btn btn-accent" href="#/business">Add business details</a></div>` : ""}
    <div class="page-head">
      <div><p class="eyebrow">${esc(S.business.name || "Your business")} · ${esc(S.business.currency || "MXN")}</p><h1>Invoices</h1></div>
      <a class="btn btn-ink" href="#/invoice/new">${ICON.plus}New invoice</a>
    </div>
    <section class="kpis">
      <div class="kpi"><label>Total still owed</label><div class="big num" data-testid="kpi-owed">${money(k.owed)}</div>
        <p>${k.nOpen} open invoice${k.nOpen === 1 ? "" : "s"} · pending + overdue</p></div>
      <div class="kpi overdue"><label>Overdue</label><div class="mid num" data-testid="kpi-overdue">${money(k.overdue)}</div>
        <p>${k.nOver} past due date</p></div>
      <div class="kpi paid"><label>Paid in ${new Date().getFullYear()}</label><div class="mid num" data-testid="kpi-paid">${money(k.paidYear)}</div>
        <p>${k.nPaid} invoice${k.nPaid === 1 ? "" : "s"} settled</p></div>
    </section>
    <div class="toolbar">
      <div class="seg" role="tablist" id="filters"></div>
      <label class="search">${ICON.search}<input id="q" placeholder="Search number or client" value="${esc(listState.q)}" data-testid="search"></label>
    </div>
    <div id="list"></div>`;
  $("#q").addEventListener("input", (e) => { listState.q = e.target.value; drawList(); });
  drawList();
}

function drawList() {
  const counts = { all: S.invoices.length, pending: 0, overdue: 0, paid: 0 };
  S.invoices.forEach((i) => counts[statusOf(i)]++);
  $("#filters").innerHTML = ["all", "pending", "overdue", "paid"].map((f) =>
    `<button class="${listState.filter === f ? "on" : ""}" data-f="${f}" data-testid="filter-${f}">${f === "all" ? "All" : STATUS_LABEL[f]}<span class="c">${counts[f]}</span></button>`).join("");
  $$("#filters button").forEach((b) => b.onclick = () => { listState.filter = b.dataset.f; drawList(); });

  const q = listState.q.trim().toLowerCase();
  const rows = S.invoices
    .filter((i) => listState.filter === "all" || statusOf(i) === listState.filter)
    .filter((i) => !q || i.number.toLowerCase().includes(q) || (i.client?.name || "").toLowerCase().includes(q))
    .sort((a, b) => (b.issueDate || "").localeCompare(a.issueDate || "") || b.number.localeCompare(a.number));

  const list = $("#list");
  if (!S.invoices.length) {
    list.innerHTML = `<div class="empty"><h3>No invoices yet</h3><p>Your first one is a minute away. Numbers start at INV-${new Date().getFullYear()}-001.</p>
      <a class="btn btn-accent" href="#/invoice/new">${ICON.plus}Create invoice</a></div>`;
    return;
  }
  if (!rows.length) { list.innerHTML = `<div class="empty"><h3>Nothing here</h3><p>No invoices match this filter.</p></div>`; return; }

  list.innerHTML = `<table class="table" data-testid="invoice-table"><thead><tr>
      <th>Number</th><th>Client</th><th class="hide-sm">Issued</th><th class="hide-sm">Due</th><th>Status</th><th class="r">Amount</th><th></th></tr></thead>
    <tbody>${rows.map((i) => {
      const st = statusOf(i);
      return `<tr data-id="${i.id}" data-testid="row-${esc(i.number)}">
        <td><a class="inv-no" href="#/invoice/${i.id}">${esc(i.number)}</a></td>
        <td><div class="client">${esc(i.client?.name || "—")}</div><div class="sub">${(i.items || []).length} item${(i.items || []).length === 1 ? "" : "s"}</div></td>
        <td class="hide-sm sub">${fmtDate(i.issueDate)}</td>
        <td class="hide-sm sub">${fmtDate(i.dueDate)}</td>
        <td><span class="status-wrap"><button class="pill ${st}" data-status="${i.id}" data-testid="status-${esc(i.number)}">${STATUS_LABEL[st]}</button></span></td>
        <td class="amount">${money(totalOf(i))}</td>
        <td><div class="actions">
          <a class="icon-btn" title="Edit" href="#/invoice/${i.id}">${ICON.edit}</a>
          <button class="icon-btn" title="Download PDF" data-pdf="${i.id}" data-testid="pdf-${esc(i.number)}">${ICON.pdf}</button>
          <button class="icon-btn" title="Delete" data-del="${i.id}">${ICON.trash}</button>
        </div></td></tr>`;
    }).join("")}</tbody></table>`;

  $$("[data-pdf]", list).forEach((b) => b.onclick = () => {
    const inv = S.invoices.find((i) => i.id === b.dataset.pdf);
    HOST.downloadPdf(inv).catch((e) => toast(e.message, true));
  });
  $$("[data-status]", list).forEach((b) => b.onclick = (e) => { e.stopPropagation(); statusMenu(b); });
  $$("[data-del]", list).forEach((b) => b.onclick = async () => {
    const inv = S.invoices.find((i) => i.id === b.dataset.del);
    if (!(await confirmDialog(`Delete ${inv.number}?`, "This removes the invoice permanently. Its number won't be reused."))) return;
    await api("DELETE", `/invoices/${inv.id}`);
    S.invoices = S.invoices.filter((i) => i !== inv);
    toast(`${inv.number} deleted`); refreshRail(); renderInvoices();
  });
}

function statusMenu(btn) {
  $$(".menu").forEach((m) => m.remove());
  const inv = S.invoices.find((i) => i.id === btn.dataset.status);
  const m = document.createElement("div");
  m.className = "menu";
  m.innerHTML = inv.status === "paid"
    ? `<button data-to="pending" data-testid="mark-pending">Mark as unpaid</button>`
    : `<button data-to="paid" data-testid="mark-paid">Mark as paid · today</button>`;
  btn.parentElement.append(m);
  $$("button", m).forEach((b) => b.onclick = async () => {
    const upd = await api("PATCH", `/invoices/${inv.id}`, { status: b.dataset.to, paidDate: b.dataset.to === "paid" ? todayISO() : null });
    Object.assign(inv, upd);
    toast(`${inv.number} marked ${STATUS_LABEL[statusOf(inv)].toLowerCase()}`);
    refreshRail(); renderInvoices();
  });
  setTimeout(() => document.addEventListener("click", () => m.remove(), { once: true }));
}

/* ============================================================== EDITOR */
let ed = null;     // draft invoice being edited
let edNumber = ""; // number shown in preview

async function renderEditor(id) {
  const b = S.business;
  if (id && id !== "new") {
    const inv = S.invoices.find((i) => i.id === id);
    if (!inv) { view.innerHTML = `<div class="empty"><h3>Invoice not found</h3><a class="btn" href="#/invoices">Back to invoices</a></div>`; return; }
    ed = JSON.parse(JSON.stringify(inv));
    edNumber = inv.number;
  } else {
    const issue = todayISO();
    ed = {
      clientId: "", client: null, issueDate: issue, dueDate: addDays(issue, b.paymentTermsDays ?? 30),
      items: [{ description: "", qty: 1, rate: "" }], taxRate: b.defaultTaxRate ?? 16,
      discountType: "percent", discountValue: 0, notes: b.defaultNotes || "", status: "pending",
    };
    edNumber = (await api("GET", `/invoices/next-number?date=${issue}`)).number;
  }
  const isNew = !ed.id;
  const clientOpts = S.clients.map((c) => `<option value="${c.id}" ${c.id === ed.clientId ? "selected" : ""}>${esc(c.name)}</option>`).join("");

  view.innerHTML = `
    <div class="page-head">
      <div><p class="eyebrow"><a href="#/invoices" style="text-decoration:none">← Invoices</a></p>
        <h1>${isNew ? "New <em>invoice</em>" : `<span class="num" style="font-size:32px">${esc(ed.number)}</span>`}</h1></div>
    </div>
    <div class="editor">
      <div class="editor-form">
        <section class="card stack">
          <h2>Bill to</h2>
          <div class="inline">
            <select id="client" style="width:auto;flex:1" data-testid="client-select">
              <option value="">${S.clients.length ? "Choose a saved client…" : "No saved clients yet"}</option>${clientOpts}
              ${ed.client && !S.clients.some((c) => c.id === ed.clientId) ? `<option value="__snap" selected>${esc(ed.client.name)} (archived)</option>` : ""}
            </select>
            <button class="btn" id="add-client" type="button" data-testid="quick-client">${ICON.plus}New</button>
          </div>
          <div id="quick" hidden class="stack" style="background:var(--paper);padding:14px;border-radius:8px">
            <div class="grid2">
              <label class="field"><span>Client name *</span><input id="qc-name" data-testid="qc-name"></label>
              <label class="field"><span>Email</span><input id="qc-email" type="email"></label>
              <label class="field"><span>RFC / Tax ID</span><input id="qc-tax"></label>
              <label class="field"><span>Contact person</span><input id="qc-contact"></label>
            </div>
            <label class="field"><span>Address</span><textarea id="qc-addr" rows="2"></textarea></label>
            <div class="row-end"><button class="btn btn-ghost btn-sm" type="button" id="qc-cancel">Cancel</button>
              <button class="btn btn-ink btn-sm" type="button" id="qc-save" data-testid="qc-save">Save client</button></div>
          </div>
        </section>

        <section class="card stack">
          <h2>Details</h2>
          <div class="grid3">
            <label class="field"><span>Invoice no.</span><input class="num" value="${esc(edNumber)}" readonly data-testid="number"></label>
            <label class="field"><span>Issue date</span><input type="date" id="issue" value="${esc(ed.issueDate)}" data-testid="issue"></label>
            <label class="field"><span>Due date</span><input type="date" id="due" value="${esc(ed.dueDate)}" data-testid="due"></label>
          </div>
          <div class="chips"><small style="color:var(--muted);margin-right:4px;align-self:center">Due in</small>
            ${[0, 15, 30, 45, 60].map((d) => `<button type="button" class="chip" data-terms="${d}">${d ? d + " days" : "On receipt"}</button>`).join("")}</div>
          ${isNew ? `<small style="color:var(--muted)">The number is assigned automatically when you save.</small>` : ""}
        </section>

        <section class="card">
          <h2>Line items</h2>
          <div class="items-head"><span>Qty</span><span>Rate</span><span class="r">Amount</span><span></span></div>
          <div id="items"></div>
          <button class="btn btn-sm" type="button" id="add-item" style="margin-top:8px" data-testid="add-item">${ICON.plus}Add line</button>
          <div class="grid2" style="margin-top:18px">
            <label class="field"><span>Discount</span>
              <div class="inline"><select id="dtype" data-testid="discount-type"><option value="percent">%</option><option value="amount">${esc(SYMBOLS[b.currency] || "")}</option></select>
              <input id="dval" type="number" min="0" step="any" class="num" value="${esc(ed.discountValue)}" data-testid="discount"></div></label>
            <label class="field"><span>${esc(b.taxLabel || "Tax")} rate (%)</span>
              <input id="tax" type="number" min="0" step="any" class="num" value="${esc(ed.taxRate)}" data-testid="tax"></label>
          </div>
          <div class="sum" id="sum"></div>
        </section>

        <section class="card stack">
          <h2>Notes &amp; status</h2>
          <label class="field"><span>Notes shown on the invoice</span><textarea id="notes" rows="3" data-testid="notes">${esc(ed.notes)}</textarea></label>
          <label class="field"><span>Status</span>
            <select id="status" data-testid="status-select"><option value="pending">Pending</option><option value="paid">Paid</option></select>
            <small id="status-hint"></small></label>
        </section>

        <div class="savebar">
          ${!isNew ? `<button class="btn btn-ghost" id="del" type="button">${ICON.trash}Delete</button>` : ""}
          <button class="btn" id="save" type="button" data-testid="save">${isNew ? "Save invoice" : "Save changes"}</button>
          <button class="btn btn-accent" id="dl" type="button" data-testid="download">${ICON.pdf}Download PDF</button>
        </div>
      </div>

      <div class="preview-wrap">
        <div class="preview-label"><h2 style="margin:0">Live preview</h2><small style="color:var(--muted)">Letter · matches the PDF</small></div>
        <div class="preview-stage" id="stage"><div class="paper-scale" id="scale"><div class="paper" id="paper" data-testid="preview"></div></div></div>
      </div>
    </div>`;

  $("#dtype").value = ed.discountType || "percent";
  $("#status").value = ed.status === "paid" ? "paid" : "pending";

  const touch = () => { dirty = true; updateEditor(); };
  $("#client").onchange = (e) => {
    const c = S.clients.find((x) => x.id === e.target.value);
    if (e.target.value === "__snap") return;
    ed.clientId = c ? c.id : ""; ed.client = c ? snapshot(c) : null; touch();
  };
  $("#issue").oninput = async (e) => {
    const old = ed.issueDate; ed.issueDate = e.target.value;
    if (ed.dueDate && old) { const days = (new Date(ed.dueDate) - new Date(old)) / 864e5; ed.dueDate = addDays(ed.issueDate, days); $("#due").value = ed.dueDate; }
    if (isNew && /^\d{4}/.test(ed.issueDate) && ed.issueDate.slice(0, 4) !== old?.slice(0, 4)) {
      edNumber = (await api("GET", `/invoices/next-number?date=${ed.issueDate}`)).number; $("[data-testid=number]").value = edNumber;
    }
    touch();
  };
  $("#due").oninput = (e) => { ed.dueDate = e.target.value; touch(); };
  $$("[data-terms]").forEach((c) => c.onclick = () => { ed.dueDate = addDays(ed.issueDate, c.dataset.terms); $("#due").value = ed.dueDate; touch(); });
  $("#dtype").onchange = (e) => { ed.discountType = e.target.value; touch(); };
  $("#dval").oninput = (e) => { ed.discountValue = e.target.value; touch(); };
  $("#tax").oninput = (e) => { ed.taxRate = e.target.value; touch(); };
  $("#notes").oninput = (e) => { ed.notes = e.target.value; touch(); };
  $("#status").onchange = (e) => { ed.status = e.target.value; ed.paidDate = ed.status === "paid" ? (ed.paidDate || todayISO()) : null; touch(); };
  $("#add-item").onclick = () => { ed.items.push({ description: "", qty: 1, rate: "" }); drawItems(); touch(); $$("#items .item").at(-1).querySelector("input").focus(); };

  // quick add client
  const quick = $("#quick");
  $("#add-client").onclick = () => { quick.hidden = !quick.hidden; if (!quick.hidden) $("#qc-name").focus(); };
  $("#qc-cancel").onclick = () => { quick.hidden = true; };
  $("#qc-save").onclick = async () => {
    try {
      const c = await api("POST", "/clients", { name: $("#qc-name").value, email: $("#qc-email").value, taxId: $("#qc-tax").value, contact: $("#qc-contact").value, address: $("#qc-addr").value });
      S.clients.push(c);
      const sel = $("#client");
      sel.insertAdjacentHTML("beforeend", `<option value="${c.id}">${esc(c.name)}</option>`);
      sel.value = c.id; ed.clientId = c.id; ed.client = snapshot(c);
      quick.hidden = true; $$("input,textarea", quick).forEach((i) => i.value = "");
      toast(`${c.name} added to clients`); touch();
    } catch (err) { toast(err.message, true); }
  };

  $("#save").onclick = () => saveInvoice().catch((e) => toast(e.message, true));
  $("#dl").onclick = async () => {
    try {
      const inv = (dirty || !ed.id) ? await saveInvoice() : ed;
      await HOST.downloadPdf(inv);
    } catch (e) { toast(e.message, true); }
  };
  $("#del")?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Delete ${ed.number}?`, "This removes the invoice permanently."))) return;
    await api("DELETE", `/invoices/${ed.id}`);
    S.invoices = S.invoices.filter((i) => i.id !== ed.id);
    dirty = false; refreshRail(); toast("Invoice deleted"); go("#/invoices");
  });

  drawItems();
  updateEditor();
  fitPaper();
}

const snapshot = (c) => ({ name: c.name, contact: c.contact, email: c.email, taxId: c.taxId, address: c.address });

function drawItems() {
  const tb = $("#items");
  tb.innerHTML = ed.items.map((it, i) => `<div class="item" data-i="${i}">
      <div class="desc"><span class="n">${pad(i + 1)}</span><input data-k="description" value="${esc(it.description)}" placeholder="What did you deliver?" data-testid="item-desc-${i}" aria-label="Description">
        <button class="icon-btn" type="button" title="Remove line" data-rm="${i}">${ICON.x}</button></div>
      <div class="q"><input data-k="qty" type="number" step="any" min="0" value="${esc(it.qty)}" data-testid="item-qty-${i}" aria-label="Quantity"></div>
      <div class="rt"><input data-k="rate" type="number" step="any" min="0" value="${esc(it.rate)}" placeholder="0.00" data-testid="item-rate-${i}" aria-label="Rate"></div>
      <div class="amt" data-amt></div><div></div></div>`).join("");
  $$("input", tb).forEach((inp) => inp.oninput = () => {
    ed.items[inp.closest(".item").dataset.i][inp.dataset.k] = inp.value; dirty = true; updateEditor();
  });
  $$("[data-rm]", tb).forEach((b) => b.onclick = () => {
    ed.items.splice(+b.dataset.rm, 1);
    if (!ed.items.length) ed.items.push({ description: "", qty: 1, rate: "" });
    drawItems(); dirty = true; updateEditor();
  });
}

function updateEditor() {
  const t = computeTotals(ed);
  $$("#items .item").forEach((row, i) => { $("[data-amt]", row).textContent = money(t.lines[i]); });
  const b = S.business;
  $("#sum").innerHTML = `
    <div>Subtotal <b data-testid="sum-subtotal">${money(t.subtotal)}</b></div>
    ${t.discount ? `<div>Discount <b data-testid="sum-discount">−${money(t.discount)}</b></div>` : ""}
    <div>${esc(b.taxLabel || "Tax")} ${fmtQty(ed.taxRate)}% <b data-testid="sum-tax">${money(t.tax)}</b></div>
    <div class="total">Total ${esc(b.currency || "")}<b data-testid="sum-total">${money(t.total)}</b></div>`;
  const st = statusOf(ed);
  $("#status-hint").innerHTML = st === "overdue" ? `<span style="color:var(--overdue)">Past the due date — shows as <b>Overdue</b> in your list.</span>`
    : st === "paid" ? `Paid on ${fmtDate(ed.paidDate)}` : "Turns Overdue automatically after the due date.";
  $("#save").innerHTML = (dirty ? '<span class="dirty-dot"></span>' : "") + (ed.id ? "Save changes" : "Save invoice");
  $("#paper").innerHTML = paperHTML(ed, edNumber, t);
}

function paperHTML(inv, number, t) {
  const b = S.business, c = inv.client || {}, cur = b.currency || "MXN";
  const rfc = (v) => v ? (cur === "MXN" ? `RFC ${v}` : v) : "";
  const lines = (...xs) => xs.filter(Boolean).map(esc).join("\n");
  const paid = statusOf(inv) === "paid";
  const ph = (v, p) => v ? esc(v) : `<span class="placeholder">${p}</span>`;
  const items = inv.items.filter((it) => it.description || num(it.rate));
  return `<div class="band"></div>
    <div class="p-head">
      <div class="p-logo">${b.logoVersion ? `<img src="${esc(HOST.logoUrl(b))}" alt="">` : `<div class="p-bizname">${ph(b.name, "Your business")}</div>`}</div>
      <div class="p-title"><h2>Invoice</h2><div class="no" data-testid="preview-number">${esc(number)}</div>
        ${paid ? `<div class="paidmark">PAID${inv.paidDate ? " · " + fmtDate(inv.paidDate) : ""}</div>` : ""}</div>
    </div>
    <div class="p-parties">
      <div><div class="lbl">FROM</div><div class="strong">${ph(b.name, "Your business")}</div>
        <div class="body">${lines(b.address, rfc(b.taxId), b.email, b.phone, b.website)}</div></div>
      <div><div class="lbl">BILL TO</div><div class="strong" data-testid="preview-client">${ph(c.name, "Choose a client")}</div>
        <div class="body">${lines(c.contact, c.address, rfc(c.taxId), c.email)}</div></div>
      <div class="p-dates"><div class="lbl">ISSUED</div><div class="body">${fmtDate(inv.issueDate)}</div>
        <div class="lbl">DUE</div><div class="body">${fmtDate(inv.dueDate)}</div>
        <div class="lbl">AMOUNT DUE</div><div class="p-due num" data-testid="preview-due">${money(paid ? 0 : t.total)}</div></div>
    </div>
    <table><thead><tr><th style="width:52%">DESCRIPTION</th><th class="r" style="width:10%">QTY</th><th class="r" style="width:19%">RATE</th><th class="r" style="width:19%">AMOUNT</th></tr></thead>
      <tbody>${items.length ? items.map((it) => `<tr><td>${esc(it.description)}</td><td class="r">${fmtQty(it.qty)}</td><td class="r">${money(it.rate)}</td>
        <td class="r">${money(r2(num(it.qty) * num(it.rate)))}</td></tr>`).join("") : `<tr><td class="placeholder" colspan="4">Add line items to see them here</td></tr>`}</tbody></table>
    <div class="p-totals">
      <div>Subtotal<b>${money(t.subtotal)}</b></div>
      ${t.discount ? `<div>Discount${inv.discountType !== "amount" ? ` (${fmtQty(inv.discountValue)}%)` : ""}<b>−${money(t.discount)}</b></div>` : ""}
      <div>${esc(b.taxLabel || "Tax")} (${fmtQty(inv.taxRate)}%)<b>${money(t.tax)}</b></div>
      <div class="t">Total ${esc(cur)}<b data-testid="preview-total">${money(t.total)}</b></div>
    </div>
    ${inv.notes || b.paymentDetails ? `<div class="p-info">
      ${inv.notes ? `<div><div class="lbl">NOTES</div><div class="body">${esc(inv.notes)}</div></div>` : ""}
      ${b.paymentDetails ? `<div><div class="lbl">PAYMENT DETAILS</div><div class="body">${esc(b.paymentDetails)}</div></div>` : ""}</div>` : ""}
    <div class="p-foot"><span>${esc([b.name, b.email, b.website].filter(Boolean).join(" · "))}</span><span>${esc(number)} · Page 1</span></div>`;
}

function fitPaper() {
  const stage = $("#stage"), scale = $("#scale"), paper = $("#paper");
  if (!stage) return;
  const fit = () => {
    const w = stage.clientWidth - 44;
    const k = Math.min(1, w / 816);
    scale.style.transform = `scale(${k})`;
    scale.style.height = paper.offsetHeight * k + "px";
    scale.style.width = 816 * k + "px";
  };
  new ResizeObserver(fit).observe(stage);
  new ResizeObserver(fit).observe(paper);
  fit();
}

async function saveInvoice() {
  if (!ed.client?.name) throw new Error("Choose or add a client first");
  const items = ed.items.filter((it) => it.description || num(it.rate));
  if (!items.length) throw new Error("Add at least one line item");
  const payload = {
    clientId: ed.clientId, client: ed.client, issueDate: ed.issueDate, dueDate: ed.dueDate,
    items: items.map((it) => ({ description: it.description, qty: num(it.qty), rate: num(it.rate) })),
    taxRate: num(ed.taxRate), discountType: ed.discountType, discountValue: num(ed.discountValue),
    notes: ed.notes, status: ed.status, paidDate: ed.paidDate || null,
  };
  let saved;
  if (ed.id) {
    saved = await api("PUT", `/invoices/${ed.id}`, payload);
    S.invoices[S.invoices.findIndex((i) => i.id === saved.id)] = saved;
    toast(`${saved.number} saved`);
  } else {
    saved = await api("POST", "/invoices", payload);
    S.invoices.push(saved);
    toast(`${saved.number} created`);
  }
  dirty = false; refreshRail();
  const target = `#/invoice/${saved.id}`;
  if (HOST.getRoute() !== target) { currentRoute = target; HOST.replaceRoute(target); }
  ed = JSON.parse(JSON.stringify(saved)); edNumber = saved.number;
  $("h1").innerHTML = `<span class="num" style="font-size:32px">${esc(saved.number)}</span>`;
  $("[data-testid=number]").value = saved.number;
  updateEditor();
  return saved;
}

/* ============================================================= CLIENTS */
function renderClients(selId) {
  const sel = S.clients.find((c) => c.id === selId) || null;
  const statsFor = (c) => {
    const invs = S.invoices.filter((i) => i.clientId === c.id);
    const owed = invs.filter((i) => statusOf(i) !== "paid").reduce((a, i) => a + totalOf(i), 0);
    return { n: invs.length, owed };
  };
  view.innerHTML = `
    <div class="page-head"><div><p class="eyebrow">${S.clients.length} saved</p><h1>Clients</h1></div>
      <a class="btn btn-ink" href="#/clients/new">${ICON.plus}New client</a></div>
    <div class="split">
      <div>${S.clients.length ? `<div class="client-list">${S.clients.map((c) => {
        const st = statsFor(c);
        return `<div class="client-card ${sel?.id === c.id ? "on" : ""}" data-id="${c.id}" data-testid="client-card">
          <h3>${esc(c.name)}</h3><p>${esc(c.email || c.contact || "No email")}</p>
          <div class="stats"><span><b>${st.n}</b>invoices</span><span><b>${money(st.owed)}</b>owed</span></div></div>`;
      }).join("")}</div>` : `<div class="empty"><h3>No clients yet</h3><p>Save a client once and pick them on every invoice.</p></div>`}</div>
      <aside class="card stack sticky">
        <h2>${sel ? "Edit client" : "Add a client"}</h2>
        <label class="field"><span>Name / company *</span><input id="c-name" value="${esc(sel?.name)}" data-testid="c-name"></label>
        <label class="field"><span>Contact person</span><input id="c-contact" value="${esc(sel?.contact)}"></label>
        <label class="field"><span>Email</span><input id="c-email" type="email" value="${esc(sel?.email)}" data-testid="c-email"></label>
        <label class="field"><span>RFC / Tax ID</span><input id="c-tax" value="${esc(sel?.taxId)}" data-testid="c-tax"></label>
        <label class="field"><span>Address</span><textarea id="c-addr" rows="3" data-testid="c-addr">${esc(sel?.address)}</textarea></label>
        <div class="row-end">
          ${sel ? `<button class="btn btn-ghost" id="c-del">${ICON.trash}Delete</button>` : ""}
          <button class="btn btn-ink" id="c-save" data-testid="c-save">${sel ? "Save changes" : "Add client"}</button></div>
        ${sel ? `<small style="color:var(--muted)">Existing invoices keep the details they were issued with.</small>` : ""}
      </aside>
    </div>`;
  $$(".client-card").forEach((el) => el.onclick = () => go(`#/clients/${el.dataset.id}`));
  $("#c-save").onclick = async () => {
    const body = { name: $("#c-name").value, contact: $("#c-contact").value, email: $("#c-email").value, taxId: $("#c-tax").value, address: $("#c-addr").value };
    try {
      if (sel) { Object.assign(sel, await api("PUT", `/clients/${sel.id}`, body)); toast("Client updated"); renderClients(sel.id); }
      else { const c = await api("POST", "/clients", body); S.clients.push(c); toast(`${c.name} added`); renderClients(); }
    } catch (e) { toast(e.message, true); }
  };
  $("#c-del")?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Delete ${sel.name}?`, "Past invoices keep their copy of this client's details."))) return;
    await api("DELETE", `/clients/${sel.id}`);
    S.clients = S.clients.filter((c) => c !== sel);
    toast("Client deleted"); go("#/clients");
  });
}

/* ============================================================ BUSINESS */
const ACCENTS = ["#fcc005", "#0b0b0b", "#e5ac00", "#b4231a", "#1f4d3a", "#23395d"];

function renderBusiness() {
  const b = S.business;
  const f = (id, label, val, extra = "") => `<label class="field"><span>${label}</span><input id="${id}" value="${esc(val)}" ${extra}></label>`;
  view.innerHTML = `
    <div class="page-head"><div><p class="eyebrow">Saved once · used on every invoice</p><h1>Your <em>business</em></h1></div></div>
    <div class="biz">
      <div>
        <section class="card stack">
          <h2>Identity</h2>
          <div class="grid2">${f("b-name", "Business name *", b.name, 'data-testid="b-name"')}${f("b-tax", "RFC / Tax ID", b.taxId, 'data-testid="b-tax"')}</div>
          <label class="field"><span>Address</span><textarea id="b-addr" rows="3" data-testid="b-addr">${esc(b.address)}</textarea></label>
          <div class="grid3">${f("b-email", "Email", b.email, 'type="email" data-testid="b-email"')}${f("b-phone", "Phone", b.phone)}${f("b-web", "Website", b.website)}</div>
        </section>
        <section class="card stack">
          <h2>Invoice defaults</h2>
          <div class="grid2">
            <label class="field"><span>Currency</span><select id="b-cur" data-testid="b-cur">${["MXN", "USD", "EUR", "GBP", "CAD"].map((c) => `<option ${c === b.currency ? "selected" : ""}>${c}</option>`).join("")}</select></label>
            ${f("b-taxlabel", "Tax name", b.taxLabel, 'placeholder="IVA"')}
            ${f("b-rate", "Default tax rate (%)", b.defaultTaxRate, 'type="number" step="any" min="0" data-testid="b-rate"')}
            ${f("b-terms", "Payment terms (days)", b.paymentTermsDays, 'type="number" min="0"')}
          </div>
          <label class="field"><span>Payment details</span><textarea id="b-pay" rows="3" placeholder="Bank · CLABE · account holder" data-testid="b-pay">${esc(b.paymentDetails)}</textarea>
            <small>Printed at the bottom of every invoice.</small></label>
          <label class="field"><span>Default notes</span><textarea id="b-notes" rows="2">${esc(b.defaultNotes)}</textarea></label>
        </section>
        <div class="savebar"><button class="btn btn-accent" id="b-save" data-testid="b-save">Save business details</button></div>
      </div>
      <aside class="stack sticky">
        <section class="card stack">
          <h2>Logo</h2>
          <label class="logo-drop" id="drop">
            ${b.logoVersion ? `<div><img src="${esc(HOST.logoUrl(b))}" alt="Logo" data-testid="logo-img"><p>Click or drop to replace</p></div>`
              : `<div><strong style="font:400 20px var(--serif)">Drop your logo</strong><p>PNG, JPG or WebP · transparent PNG looks best</p></div>`}
            <input type="file" id="logo" accept="image/png,image/jpeg,image/webp" hidden data-testid="logo-input">
          </label>
          ${b.logoVersion ? `<button class="btn btn-ghost btn-sm" id="logo-rm" style="align-self:flex-start">${ICON.trash}Remove logo</button>` : ""}
        </section>
        <section class="card stack">
          <h2>Invoice colour</h2>
          <div class="swatches">${ACCENTS.map((c) => `<button class="swatch ${c === b.accentColor ? "on" : ""}" style="background:${c}" data-c="${c}" title="${c}"></button>`).join("")}
            <input type="color" id="b-color" value="${esc(b.accentColor || "#fcc005")}" title="Custom colour"></div>
          <small style="color:var(--muted)">Silverback gold by default. Used for the header stripe, table rule, invoice number and total on your PDFs.</small>
        </section>
      </aside>
    </div>`;

  let accent = b.accentColor;
  const pick = (c) => { accent = c; $("#b-color").value = c; $$(".swatch").forEach((s) => s.classList.toggle("on", s.dataset.c === c)); setBrandVars(c); };
  $$(".swatch").forEach((s) => s.onclick = () => pick(s.dataset.c));
  $("#b-color").oninput = (e) => pick(e.target.value);

  $("#b-save").onclick = async () => {
    const body = {
      name: $("#b-name").value.trim(), taxId: $("#b-tax").value.trim(), address: $("#b-addr").value, email: $("#b-email").value.trim(),
      phone: $("#b-phone").value.trim(), website: $("#b-web").value.trim(), currency: $("#b-cur").value, taxLabel: $("#b-taxlabel").value.trim() || "Tax",
      defaultTaxRate: num($("#b-rate").value), paymentTermsDays: Math.max(0, parseInt($("#b-terms").value || "0", 10)),
      paymentDetails: $("#b-pay").value, defaultNotes: $("#b-notes").value, accentColor: accent,
    };
    if (!body.name) return toast("Business name is required", true);
    try { S.business = await api("PUT", "/business", body); applyBrand(); toast("Business details saved"); }
    catch (e) { toast(e.message, true); }
  };

  const upload = (file) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return toast("Logo is too large (max 8 MB)", true);
    const rd = new FileReader();
    rd.onload = async () => {
      try { S.business = await api("PUT", "/logo", { dataUrl: rd.result }); toast("Logo updated"); renderBusiness(); }
      catch (e) { toast(e.message, true); }
    };
    rd.readAsDataURL(file);
  };
  $("#logo").onchange = (e) => upload(e.target.files[0]);
  const drop = $("#drop");
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); upload(e.dataTransfer.files[0]); };
  $("#logo-rm")?.addEventListener("click", async () => { S.business = await api("DELETE", "/logo"); toast("Logo removed"); renderBusiness(); });
}

/* ---------------------------------------------------------------- boot */
(async function boot() {
  try {
    Object.assign(S, await api("GET", "/state"));
  } catch (e) {
    view.innerHTML = `<div class="empty"><h3>Can't reach the invoice server</h3><p>${esc(e.message)}</p></div>`;
    return;
  }
  applyBrand(); refreshRail();
  if (!HOST.getRoute()) HOST.replaceRoute(S.business.name ? "#/invoices" : "#/business");
  route();
})();
