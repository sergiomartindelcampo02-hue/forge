# Silverback invoices — local invoice generator

A small web app that runs on your own computer. Your data never leaves it.

- **Business details & logo** saved once and used on every invoice
- **Reusable client list**, with quick-add straight from the invoice form
- **Line items** with quantity × rate, % or fixed **discount**, **tax** (IVA 16% by default), totals calculated live
- **Automatic numbering**: `INV-2026-001`, `INV-2026-002`, … The sequence restarts each year, and deleted numbers are never reused
- **Live preview** next to the form, matching the PDF layout
- **Branded PDF download**: your logo, brand colour, and payment details (CLABE)
- **Invoice list** with **Paid / Pending / Overdue** status and the **total you're still owed**

## Run it

You need **Python 3.9 or newer** ([python.org/downloads](https://www.python.org/downloads/); on Windows, tick *"Add python.exe to PATH"* during install).

- **Mac:** double-click **`Start Silverback.command`**. If macOS blocks it the first time, right-click it, choose **Open**, then **Open** again.
- **Windows:** double-click **`Start Silverback.bat`**.
- **Linux / terminal:** `./start.sh`

The first launch takes about a minute while it installs ReportLab and Pillow into a private `.venv` folder. After that, the app opens in your browser straight away (http://localhost:8765, or the next free port). Keep the launcher window open while you use the app, and close it to stop.

Prefer to do it by hand?

```bash
cd invoice-app
pip install -r requirements.txt     # reportlab + Pillow
python3 server.py --open
```

Options: `--port 9000`, `--data /path/to/folder` (default: `invoice-app/data/`).

## Online version

There's also an online copy of the app that runs as a page on claude.ai. It's the same interface with the Python server replaced by `web/host.js`. Each signed-in person's invoices are saved privately in the page's database, and PDFs are drawn in the browser with jsPDF to the same design. Build it with `python3 web/build.py` (output in `web/dist/`) and test it with `node tests/web-e2e.cjs`.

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

## Branding

The app and the PDFs use the Silverback identity: black, gorilla gold (`#FCC005`), **Archivo Black** for headlines, Archivo for text and IBM Plex Mono for figures. The brand files are in `static/brand/`: `mark.png`, `wordmark.png`, `logo-horizontal.png` and `favicon.png`. On first run the Silverback logo is pre-loaded as the invoice logo. You can replace it, or change the invoice colour, under **Business**.

Fonts are bundled in `static/fonts/` (SIL Open Font License), so the app and PDFs work offline.
