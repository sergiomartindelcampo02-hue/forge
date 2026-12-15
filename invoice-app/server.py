#!/usr/bin/env python3
"""Silverback invoices — a local invoice generator.

Run:  python3 server.py            (then open http://localhost:8765)
      python3 server.py --port 9000 --data ./my-data

Everything is stored on disk in the data folder (db.json + logo.png).
Only the Python standard library plus reportlab and Pillow are needed.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import io
import json
import os
import re
import shutil
import tempfile
import threading
import uuid
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from core import claim_number, compute_totals, next_number, year_of
from pdfgen import render_invoice_pdf

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(HERE, "static")

DEFAULT_DB = {
    "business": {
        "name": "", "taxId": "", "address": "", "email": "", "phone": "", "website": "",
        "paymentDetails": "", "defaultNotes": "Thank you for your business.",
        "currency": "MXN", "taxLabel": "IVA", "defaultTaxRate": 16, "paymentTermsDays": 30,
        "accentColor": "#fcc005", "logoVersion": 0, "logoRemoved": False,
    },
    "clients": [],
    "invoices": [],
    "counters": {},
}

BUSINESS_FIELDS = set(DEFAULT_DB["business"]) - {"logoVersion", "logoRemoved"}
BRAND_LOGO = os.path.join(STATIC, "brand", "logo-horizontal.png")
CLIENT_FIELDS = {"name", "contact", "email", "taxId", "address"}
INVOICE_FIELDS = {"clientId", "client", "issueDate", "dueDate", "items", "taxRate",
                  "discountType", "discountValue", "notes", "status", "paidDate"}


class Store:
    """Tiny JSON-file database with a lock and atomic writes."""

    def __init__(self, data_dir: str):
        self.dir = data_dir
        os.makedirs(data_dir, exist_ok=True)
        self.path = os.path.join(data_dir, "db.json")
        self.logo_path = os.path.join(data_dir, "logo.png")
        self.lock = threading.RLock()
        if os.path.exists(self.path):
            with open(self.path, encoding="utf-8") as f:
                self.db = json.load(f)
        else:
            self.db = json.loads(json.dumps(DEFAULT_DB))
        for key, val in DEFAULT_DB.items():  # forward-compatible defaults
            self.db.setdefault(key, json.loads(json.dumps(val)))
        for key, val in DEFAULT_DB["business"].items():
            self.db["business"].setdefault(key, val)
        biz = self.db["business"]
        if biz.get("accentColor") == "#b4441c":  # old default colour -> Silverback gold
            biz["accentColor"] = DEFAULT_DB["business"]["accentColor"]
        # Start with the Silverback logo, unless the user removed it on purpose.
        if not os.path.exists(self.logo_path) and not biz.get("logoRemoved") and os.path.exists(BRAND_LOGO):
            shutil.copyfile(BRAND_LOGO, self.logo_path)
            biz["logoVersion"] = int(biz.get("logoVersion") or 0) + 1
            self.save()

    def save(self):
        fd, tmp = tempfile.mkstemp(dir=self.dir, suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(self.db, f, ensure_ascii=False, indent=2)
        os.replace(tmp, self.path)


def clean_items(items) -> list:
    out = []
    for it in items or []:
        if not isinstance(it, dict):
            continue
        desc = str(it.get("description", "")).strip()
        qty, rate = it.get("qty", 0), it.get("rate", 0)
        if not desc and not qty and not rate:
            continue
        out.append({"description": desc, "qty": qty, "rate": rate})
    return out


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status, self.message = status, message


class Handler(SimpleHTTPRequestHandler):
    store: Store  # set in main()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC, **kwargs)

    def log_message(self, fmt, *args):  # quieter console
        if os.environ.get("FOLIO_QUIET"):
            return
        super().log_message(fmt, *args)

    # ----------------------------------------------------------- helpers
    def send_json(self, payload, status=HTTPStatus.OK):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length > 15 * 1024 * 1024:
            raise ApiError(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Request too large")
        raw = self.rfile.read(length) if length else b"{}"
        try:
            data = json.loads(raw or b"{}")
        except json.JSONDecodeError as exc:
            raise ApiError(HTTPStatus.BAD_REQUEST, "Invalid JSON") from exc
        if not isinstance(data, dict):
            raise ApiError(HTTPStatus.BAD_REQUEST, "Expected a JSON object")
        return data

    def route(self, method):
        path = urlparse(self.path).path.rstrip("/")
        if not path.startswith("/api"):
            return False
        try:
            self.dispatch(method, path)
        except ApiError as e:
            self.send_json({"error": e.message}, e.status)
        except Exception as e:  # noqa: BLE001
            self.send_json({"error": f"Server error: {e}"}, HTTPStatus.INTERNAL_SERVER_ERROR)
        return True

    def do_GET(self):
        if not self.route("GET"):
            super().do_GET()

    def do_POST(self):
        self.route("POST")

    def do_PUT(self):
        self.route("PUT")

    def do_PATCH(self):
        self.route("PATCH")

    def do_DELETE(self):
        self.route("DELETE")

    def end_headers(self):
        if not self.path.startswith("/api"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # ----------------------------------------------------------- routing
    def dispatch(self, method, path):
        s = self.store
        db = s.db
        parts = path.split("/")[2:]  # after /api

        with s.lock:
            if parts == ["state"] and method == "GET":
                return self.send_json({k: db[k] for k in ("business", "clients", "invoices")})

            # -- business -------------------------------------------------
            if parts == ["business"] and method == "PUT":
                data = self.read_json()
                for k in BUSINESS_FIELDS & data.keys():
                    db["business"][k] = data[k]
                s.save()
                return self.send_json(db["business"])

            if parts == ["logo"]:
                if method == "GET":
                    if not os.path.exists(s.logo_path):
                        raise ApiError(HTTPStatus.NOT_FOUND, "No logo")
                    with open(s.logo_path, "rb") as f:
                        blob = f.read()
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png")
                    self.send_header("Content-Length", str(len(blob)))
                    self.send_header("Cache-Control", "no-cache")
                    self.end_headers()
                    self.wfile.write(blob)
                    return
                if method == "PUT":
                    self.save_logo(self.read_json().get("dataUrl", ""))
                    db["business"]["logoVersion"] = int(db["business"].get("logoVersion", 0)) + 1
                    db["business"]["logoRemoved"] = False
                    s.save()
                    return self.send_json(db["business"])
                if method == "DELETE":
                    if os.path.exists(s.logo_path):
                        os.remove(s.logo_path)
                    db["business"]["logoVersion"] = 0
                    db["business"]["logoRemoved"] = True
                    s.save()
                    return self.send_json(db["business"])

            # -- clients --------------------------------------------------
            if parts[:1] == ["clients"]:
                if len(parts) == 1 and method == "POST":
                    data = self.read_json()
                    if not str(data.get("name", "")).strip():
                        raise ApiError(HTTPStatus.BAD_REQUEST, "Client name is required")
                    client = {"id": uuid.uuid4().hex[:10]}
                    client.update({k: str(data.get(k, "")).strip() for k in CLIENT_FIELDS})
                    db["clients"].append(client)
                    s.save()
                    return self.send_json(client, HTTPStatus.CREATED)
                if len(parts) == 2:
                    client = next((c for c in db["clients"] if c["id"] == parts[1]), None)
                    if not client:
                        raise ApiError(HTTPStatus.NOT_FOUND, "Client not found")
                    if method == "PUT":
                        data = self.read_json()
                        if "name" in data and not str(data["name"]).strip():
                            raise ApiError(HTTPStatus.BAD_REQUEST, "Client name is required")
                        client.update({k: str(data[k]).strip() for k in CLIENT_FIELDS & data.keys()})
                        s.save()
                        return self.send_json(client)
                    if method == "DELETE":
                        db["clients"].remove(client)
                        s.save()
                        return self.send_json({"ok": True})

            # -- invoices -------------------------------------------------
            if parts == ["invoices", "next-number"] and method == "GET":
                q = urlparse(self.path).query
                m = re.search(r"date=(\d{4}-\d{2}-\d{2})", q)
                return self.send_json({"number": next_number(db, year_of(m and m.group(1)))})

            if parts[:1] == ["invoices"]:
                if len(parts) == 1 and method == "POST":
                    data = self.read_json()
                    inv = self.apply_invoice({"id": uuid.uuid4().hex[:10], "status": "pending",
                                              "createdAt": dt.datetime.now().isoformat(timespec="seconds")},
                                             data)
                    inv["number"] = claim_number(db, year_of(inv.get("issueDate")))
                    db["invoices"].append(inv)
                    s.save()
                    return self.send_json(inv, HTTPStatus.CREATED)

                if len(parts) >= 2:
                    inv = next((i for i in db["invoices"] if i["id"] == parts[1]), None)
                    if not inv:
                        raise ApiError(HTTPStatus.NOT_FOUND, "Invoice not found")
                    if len(parts) == 3 and parts[2] == "pdf" and method == "GET":
                        logo = s.logo_path if os.path.exists(s.logo_path) else None
                        pdf = render_invoice_pdf(inv, db["business"], logo)
                        inline = "inline" in (urlparse(self.path).query or "")
                        self.send_response(200)
                        self.send_header("Content-Type", "application/pdf")
                        self.send_header("Content-Length", str(len(pdf)))
                        self.send_header("Content-Disposition",
                                         f'{"inline" if inline else "attachment"}; '
                                         f'filename="{inv["number"]}.pdf"')
                        self.end_headers()
                        self.wfile.write(pdf)
                        return
                    if len(parts) == 2 and method in ("PUT", "PATCH"):
                        self.apply_invoice(inv, self.read_json())
                        s.save()
                        return self.send_json(inv)
                    if len(parts) == 2 and method == "DELETE":
                        db["invoices"].remove(inv)
                        s.save()
                        return self.send_json({"ok": True})

        raise ApiError(HTTPStatus.NOT_FOUND, f"No route for {method} {path}")

    def apply_invoice(self, inv: dict, data: dict) -> dict:
        for k in INVOICE_FIELDS & data.keys():
            inv[k] = data[k]
        if "items" in data:
            inv["items"] = clean_items(data["items"])
        if "clientId" in data and "client" not in data:  # snapshot the saved client
            c = next((c for c in self.store.db["clients"] if c["id"] == data["clientId"]), None)
            if c:
                inv["client"] = {k: c.get(k, "") for k in CLIENT_FIELDS}
        if inv.get("status") not in ("paid", "pending"):
            inv["status"] = "pending"
        if inv["status"] == "paid" and not inv.get("paidDate"):
            inv["paidDate"] = dt.date.today().isoformat()
        if inv["status"] == "pending":
            inv["paidDate"] = None
        inv.setdefault("items", [])
        inv["totals"] = compute_totals(inv)
        return inv

    def save_logo(self, data_url: str):
        m = re.match(r"^data:image/([\w.+-]+);base64,(.+)$", data_url or "", re.S)
        if not m:
            raise ApiError(HTTPStatus.BAD_REQUEST, "Logo must be a PNG, JPG or WebP image")
        if "svg" in m.group(1):
            raise ApiError(HTTPStatus.BAD_REQUEST, "SVG logos aren't supported — export it as PNG")
        try:
            from PIL import Image
            img = Image.open(io.BytesIO(base64.b64decode(m.group(2))))
            img.load()
        except Exception as exc:  # noqa: BLE001
            raise ApiError(HTTPStatus.BAD_REQUEST, "Couldn't read that image file") from exc
        img = img.convert("RGBA")
        img.thumbnail((1200, 600))
        img.save(self.store.logo_path, "PNG", optimize=True)


def main():
    ap = argparse.ArgumentParser(description="Silverback local invoice generator")
    ap.add_argument("--port", type=int, default=int(os.environ.get("FOLIO_PORT", 8765)))
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--data", default=os.environ.get("FOLIO_DATA", os.path.join(HERE, "data")))
    ap.add_argument("--open", action="store_true", help="open the app in your browser")
    args = ap.parse_args()

    Handler.store = Store(os.path.abspath(args.data))
    httpd = None
    for port in range(args.port, args.port + 20):  # skip ports already in use
        try:
            httpd = ThreadingHTTPServer((args.host, port), Handler)
            break
        except OSError:
            continue
    if httpd is None:
        raise SystemExit(f"No free port between {args.port} and {args.port + 19}")
    url = f"http://localhost:{port}"
    print(f"Silverback invoices running at {url}  (data: {Handler.store.dir})")
    print("Keep this window open while you use the app. Press Ctrl+C to stop.")
    if args.open:
        import webbrowser
        threading.Timer(0.6, webbrowser.open, (url,)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nBye!")


if __name__ == "__main__":
    main()
