# Folio — local invoice generator

A small web app that runs on your own computer. Your data never leaves it.

- **Business details & logo** saved once and used on every invoice
- **Reusable client list**, with quick-add straight from the invoice form
- **Line items** with quantity × rate, % or fixed **discount**, **tax** (IVA 16% by default), totals calculated live
- **Automatic numbering**: `INV-2026-001`, `INV-2026-002`, … The sequence restarts each year, and deleted numbers are never reused
- **Live preview** next to the form, matching the PDF layout
- **Branded PDF download**: your logo, brand colour, and payment details (CLABE)
- **Invoice list** with **Paid / Pending / Overdue** status and the **total you're still owed**

## Run it

Requires Python 3.9+.

```bash
cd invoice-app
pip install -r requirements.txt     # reportlab + Pillow
python3 server.py                   # → http://localhost:8765
```

Options: `--port 9000`, `--data /path/to/folder` (default: `invoice-app/data/`).

## How it works

| Thing | Where |
| --- | --- |
| All data (business, clients, invoices, counters) | `data/db.json` — back this file up |
| Logo | `data/logo.png` (PNG/JPG/WebP accepted, converted to PNG) |
| Money math, numbering, status rules | `core.py` |
| PDF rendering (ReportLab) | `pdfgen.py` |
| HTTP server + JSON API (standard library) | `server.py` |
| UI (vanilla HTML/CSS/JS, no build step) | `static/` |

**Totals:** each line is rounded to cents, the discount comes off the subtotal, and tax is charged on the discounted amount. All rounding is half-up to cents. The server recalculates every total, so the list and the PDF use the server's figures.

**Status:** an invoice is *Pending* or *Paid*. A pending invoice whose due date has passed shows as **Overdue** automatically. Mark invoices paid from the list (click the status pill) or in the editor.

**Snapshots:** when you save an invoice, it keeps a copy of the client's details. Editing or deleting a client later never changes invoices you've already issued.

## Tests

```bash
python3 -m unittest tests/test_core.py        # money math, numbering, status
node tests/e2e.cjs path/to/logo.png           # full browser flow (needs Playwright + Chromium)
```

The end-to-end test starts its own server on a temporary data folder. It writes screenshots and the downloaded PDFs to `tests/test-output/`.

Fonts: Fraunces, IBM Plex Sans and IBM Plex Mono (SIL Open Font License), bundled in `static/fonts/` so the app and PDFs work offline.
