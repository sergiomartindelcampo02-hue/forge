Add an **Invoices** module to this CRM. It should work like the Silverback invoice generator I already have, but be part of this app: use the CRM's own stack, login, database, permissions and existing customer records.

**Reference implementation** (read it, don't copy blindly; port it to this codebase's language and patterns):
https://github.com/sergiomartindelcampo02-hue/forge/tree/claude/charming-heisenberg-n8h0z8/invoice-app
- `core.py`: money math, invoice numbering, status rules (the source of truth for the rules below)
- `pdfgen.py`: the branded PDF layout
- `static/app.js`, `static/app.css`: the screens, live preview and styling
- `static/brand/`: Silverback logo files (`logo-horizontal.png`, `mark.png`, `wordmark.png`, `favicon.png`)
- `static/fonts/`: Archivo Black, Archivo, IBM Plex Mono (open licence, bundle them)
- `tests/test_core.py`: expected values to reproduce

**Start by exploring this CRM**: its stack, how modules, routes, database migrations, auth/roles and multi-tenancy work, and where customers/contacts live. Then tell me your plan (tables, routes, screens, PDF approach) before writing code.

## What to build

1. **Business settings** (one per company/account): name, RFC/tax ID, address, email, phone, website, payment details (bank/CLABE), default notes, currency (default MXN), tax name (default "IVA"), default tax rate (default 16%), payment terms in days (default 30), invoice colour (default Silverback gold `#FCC005`), logo upload (PNG/JPG/WebP; default to the Silverback horizontal logo).
2. **Clients**: use the CRM's existing customers. Don't create a separate client list. On each invoice, store a snapshot of the client's name, contact, email, RFC and address, so later edits to the customer never change issued invoices. Let me create a customer from the invoice form if the CRM allows it.
3. **Invoices**: line items (description, qty, rate, amount), discount (% or fixed amount), tax rate (prefilled from settings, editable per invoice), notes, issue date, due date (quick buttons: on receipt, 15/30/45/60 days), status.
4. **Editor with a live preview** next to the form that matches the PDF exactly and updates as I type. Below ~1180px wide, put the preview under the form.
5. **Invoice list / dashboard**: KPI cards for *Total still owed* (pending + overdue), *Overdue* and *Paid this year*, filters (All / Pending / Overdue / Paid), search by number or client. Each row has a status pill I can click to mark paid/unpaid, plus edit, download PDF and delete (with confirmation). Also show each customer's invoices and amount owed on their CRM customer page.
6. **PDF download**: filename `INV-2026-001.pdf`, Letter size, generated server-side if the stack allows, otherwise client-side.

## Rules (must match exactly)

- Line amount = qty × rate, rounded **half-up** to cents. Subtotal = sum of line amounts.
- Discount comes off the subtotal **before** tax. A % discount is capped at 100%; a fixed discount is capped at the subtotal. Tax = (subtotal − discount) × rate, rounded half-up. Total = subtotal − discount + tax. Use decimal or integer-cents math, never floats. The server recalculates every total, and the list and PDF use the server's figures.
- Numbers: `INV-{year}-{seq}`, seq zero-padded to 3 digits (001…999, then 1000), restarting each year by the **issue date's** year. Assign the number **server-side when the invoice is first saved**, inside a transaction or row lock on a per-company, per-year counter, so two users can never get the same number. Never reuse a number, even after a delete. Editing keeps the number. The form shows the next number as a preview before saving.
- Status: store `pending` or `paid` (+ `paid_date`, set to today when marked paid, cleared when unpaid). **Overdue is derived**: pending and due date earlier than today, in my local date. Don't store it.
- Money format: `$1,234.56`, with the currency code shown on the total ("Total MXN"). Dates show as `15 Dec 2026`. RFC is printed as `RFC XXX` when the currency is MXN.
- Everything is scoped to my company/account and respects the CRM's roles (e.g. only users who can edit billing can create, edit or delete invoices).

## Silverback brand

- Black `#0B0B0B` and gold `#FCC005` (hover `#E5AC00`, soft `#FFF3C4`); status colours: paid green `#1F6B45` on `#DFF0E5`, pending `#7A5B00` on `#FFF1BF`, overdue `#B4231A` on `#FBE1DE`.
- Type: **Archivo Black** for headlines and big figures (uppercase headlines), **Archivo** for text, **IBM Plex Mono** for amounts and invoice numbers.
- In the CRM screens, follow the CRM's existing layout and components, using the gold for primary buttons and accents. The "Total still owed" card is black with the figure in gold.
- **Invoice document (PDF + preview)**:
  - top edge: an 8pt black band with a 3pt band in the invoice colour under it
  - logo top-left (max 2.6in × 0.8in)
  - top-right: "INVOICE" in Archivo Black ~29pt, with the number in Plex Mono on a tag filled with the invoice colour (black text on light colours, white on dark), plus "PAID · date" in green when paid
  - a thin rule, then three columns: FROM (business) · BILL TO (client snapshot) · ISSUED / DUE / AMOUNT DUE (Archivo Black; $0.00 when paid)
  - items table: DESCRIPTION / QTY / RATE / AMOUNT headers over a 2.2pt rule in the invoice colour, hairline row dividers, figures right-aligned in mono, descriptions wrapping, the header repeated on new pages
  - totals block on the right: Subtotal, Discount (x%) shown only when there is one, IVA (16%), then a **black Total bar** with a 5pt bar in the invoice colour on its left edge and the amount in gold
  - NOTES and PAYMENT DETAILS side by side
  - footer on every page: business name · email · website on the left, `INV-… · Page n` on the right

## Done means

- Migrations, model/API, screens, PDF and permissions are implemented in this CRM's conventions, and existing tests still pass.
- New tests reproduce these exact results:
  - Lines 1 × 18,500 + 6 × 1,250.50 + 3.5 × 850, 10% discount, 16% IVA → subtotal 28,978.00, discount 2,897.80, IVA 4,172.83, **total 30,253.03**
  - 1 × 12,000 with a fixed 500 discount and 16% IVA → **13,340.00**
  - 2 × 1,500 + 1 × 999.99 at 16% → total **4,639.99**
  - A fixed discount larger than the subtotal → total 0.00
  - Numbering: 001, 002; delete 002 → the next one is 003; a new year starts at 001; two concurrent creates get different numbers
  - Pending with due date yesterday → Overdue; due today → Pending; paid stays Paid
- I can try it end to end in the browser: set up the business, create an invoice for an existing customer, see the live preview, download the PDF, mark it paid and see the "still owed" total update.
- Finish by summarising the files changed, the migrations to run, and anything I need to configure.
