#!/usr/bin/env python3
"""Assemble the online (claude.ai artifact) build of the app into web/dist/.

It reuses static/ unchanged and adds web/host.js, which replaces the Python
server with in-browser logic, private per-person storage and jsPDF PDFs.
"""
import os
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(HERE, "..", "static")
DIST = os.path.join(HERE, "dist")
JSPDF = "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js"

SEARCH = ("An invoice generator for the Silverback brand: save business details and a logo once, keep a "
          "client list, add line items with quantity, rate, discount and IVA, and download branded PDF "
          "invoices. Black and gold dashboard with a live invoice preview, automatic INV numbers and "
          "Paid, Pending and Overdue tracking of what is still owed.")


def main():
    shutil.rmtree(DIST, ignore_errors=True)
    os.makedirs(DIST)
    for name in ("app.css", "app.js"):
        shutil.copy(os.path.join(STATIC, name), DIST)
    for folder in ("fonts", "brand"):
        shutil.copytree(os.path.join(STATIC, folder), os.path.join(DIST, folder))
    shutil.copy(os.path.join(HERE, "host.js"), DIST)

    with open(os.path.join(STATIC, "index.html"), encoding="utf-8") as f:
        html = f.read()

    def swap(old, new):
        nonlocal html
        assert old in html, old
        html = html.replace(old, new, 1)

    swap("</title>", f'</title>\n<meta name="claude:search" content="{SEARCH}">')
    swap('<div class="rail-owed">', '<claude-share class="rail-share"></claude-share>\n    <div class="rail-owed">')
    swap('<main id="view" tabindex="-1"></main>',
         '<main><div id="host-note" class="host-note" hidden></div><div id="view" tabindex="-1"></div></main>')
    swap('<script src="app.js"></script>', f'''<script src="{JSPDF}"></script>
<script src="host.js"></script>
<script src="app.js"></script>
<script>
{{
  window.addEventListener("invoice-host-error", (e) => toast(e.detail, true));
}}
</script>''')
    with open(os.path.join(DIST, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    print("built", DIST)


if __name__ == "__main__":
    main()
