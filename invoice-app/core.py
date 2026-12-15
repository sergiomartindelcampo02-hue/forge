"""Shared business logic: money math, invoice numbering and status rules.

Kept free of I/O so it can be unit-tested and reused by the server and the
PDF renderer. All money math is done with Decimal and rounded half-up to cents.
"""
from __future__ import annotations

import datetime as _dt
import re
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation

CENT = Decimal("0.01")

CURRENCY_SYMBOLS = {"MXN": "$", "USD": "$", "CAD": "$", "EUR": "€", "GBP": "£"}


def D(value) -> Decimal:
    """Parse anything number-like into a Decimal (bad input -> 0)."""
    if value is None or value == "":
        return Decimal(0)
    try:
        return Decimal(str(value).replace(",", "").strip())
    except (InvalidOperation, ValueError):
        return Decimal(0)


def r2(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def compute_totals(invoice: dict) -> dict:
    """Return line amounts and totals for an invoice dict.

    discount is applied to the subtotal before tax; tax is applied to the
    discounted amount (the usual rule for IVA in Mexico).
    """
    lines = []
    subtotal = Decimal(0)
    for item in invoice.get("items", []):
        amount = r2(D(item.get("qty")) * D(item.get("rate")))
        lines.append(amount)
        subtotal += amount

    dtype = invoice.get("discountType", "percent")
    dval = max(D(invoice.get("discountValue")), Decimal(0))
    if dtype == "amount":
        discount = r2(min(dval, subtotal)) if subtotal > 0 else Decimal(0)
    else:
        discount = r2(subtotal * min(dval, Decimal(100)) / 100)

    taxable = subtotal - discount
    tax_rate = max(D(invoice.get("taxRate")), Decimal(0))
    tax = r2(taxable * tax_rate / 100)
    total = taxable + tax
    return {
        "lines": [float(x) for x in lines],
        "subtotal": float(subtotal),
        "discount": float(discount),
        "taxable": float(taxable),
        "tax": float(tax),
        "total": float(total),
    }


# ---------------------------------------------------------------- numbering
NUMBER_RE = re.compile(r"^INV-(\d{4})-(\d+)$")


def year_of(date_str: str | None) -> int:
    try:
        return _dt.date.fromisoformat(date_str).year  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return _dt.date.today().year


def next_number(db: dict, year: int) -> str:
    """Next invoice number for `year`.

    Uses the larger of the stored counter and the highest number already
    issued, so numbers never go backwards and are never reused even when an
    invoice is deleted.
    """
    seq = int(db.get("counters", {}).get(str(year), 0))
    for inv in db.get("invoices", []):
        m = NUMBER_RE.match(inv.get("number", ""))
        if m and int(m.group(1)) == year:
            seq = max(seq, int(m.group(2)))
    return f"INV-{year}-{seq + 1:03d}"


def claim_number(db: dict, year: int) -> str:
    number = next_number(db, year)
    db.setdefault("counters", {})[str(year)] = int(NUMBER_RE.match(number).group(2))
    return number


# ------------------------------------------------------------------- status
def effective_status(invoice: dict, today: _dt.date | None = None) -> str:
    """paid | overdue | pending. Overdue is derived: pending and past due."""
    if invoice.get("status") == "paid":
        return "paid"
    today = today or _dt.date.today()
    try:
        due = _dt.date.fromisoformat(invoice.get("dueDate") or "")
    except ValueError:
        return "pending"
    return "overdue" if due < today else "pending"


# --------------------------------------------------------------- formatting
def fmt_money(value, currency: str = "MXN") -> str:
    v = r2(D(value))
    sign = "-" if v < 0 else ""
    return f"{sign}{CURRENCY_SYMBOLS.get(currency, '')}{abs(v):,.2f}"


def fmt_date(date_str: str | None) -> str:
    try:
        d = _dt.date.fromisoformat(date_str or "")
    except ValueError:
        return "—"
    return f"{d.day} {d.strftime('%b')} {d.year}"


def fmt_qty(value) -> str:
    return f"{D(value).normalize():f}"
