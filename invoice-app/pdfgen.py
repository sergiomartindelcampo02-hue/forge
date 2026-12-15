"""Branded invoice PDF rendering with ReportLab (Platypus).

The layout mirrors the live preview in static/app.js: accent band, logo and
title row, From / Bill to / Dates columns, item table, totals, notes and
payment details. Long item lists flow onto extra pages with a repeated table
header and a page footer.
"""
from __future__ import annotations

import io
import os
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)

from core import compute_totals, fmt_date, fmt_money, fmt_qty, effective_status

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(HERE, "static", "fonts")

_FONTS = {
    "Display": "ArchivoBlack-Regular.ttf",
    "Sans": "Archivo-Regular.ttf",
    "Sans-Medium": "Archivo-Medium.ttf",
    "Sans-SemiBold": "Archivo-SemiBold.ttf",
    "Sans-Bold": "Archivo-Bold.ttf",
    "Mono": "PlexMono-Regular.ttf",
    "Mono-Medium": "PlexMono-Medium.ttf",
}
_registered = False


def _register_fonts():
    global _registered
    if _registered:
        return
    for name, file in _FONTS.items():
        pdfmetrics.registerFont(TTFont(name, os.path.join(FONT_DIR, file)))
    _registered = True


INK = colors.HexColor("#0b0b0b")
MUTED = colors.HexColor("#6b6962")
RULE = colors.HexColor("#e0ded7")
BRAND_GOLD = "#fcc005"  # Silverback gold


def _is_light(c) -> bool:
    return (0.299 * c.red + 0.587 * c.green + 0.114 * c.blue) > 0.6


def _hex(value: str, fallback: str = BRAND_GOLD):
    try:
        return colors.HexColor(value if value and value.startswith("#") else fallback)
    except Exception:  # noqa: BLE001 - any malformed colour falls back
        return colors.HexColor(fallback)


def _p(text: str, style: ParagraphStyle) -> Paragraph:
    """Paragraph from plain text, preserving line breaks."""
    return Paragraph(escape(text or "").replace("\n", "<br/>"), style)


def render_invoice_pdf(invoice: dict, business: dict, logo_path: str | None = None) -> bytes:
    _register_fonts()
    currency = business.get("currency") or "MXN"
    accent = _hex(business.get("accentColor"))
    on_accent = INK if _is_light(accent) else colors.white       # text placed on the accent
    accent_on_dark = accent if _is_light(accent) else colors.white  # accent text on black
    totals = compute_totals(invoice)
    client = invoice.get("client") or {}
    tax_label = business.get("taxLabel") or "Tax"
    money = lambda v: fmt_money(v, currency)  # noqa: E731

    page_w, page_h = LETTER
    margin = 0.7 * inch
    frame_w = page_w - 2 * margin

    st = {
        "label": ParagraphStyle("label", fontName="Sans-Bold", fontSize=7, leading=10,
                                textColor=MUTED, spaceAfter=3),
        "body": ParagraphStyle("body", fontName="Sans", fontSize=9, leading=13, textColor=INK),
        "bodyStrong": ParagraphStyle("bodyStrong", fontName="Sans-Bold", fontSize=10,
                                     leading=14, textColor=INK),
        "small": ParagraphStyle("small", fontName="Sans", fontSize=8, leading=11.5, textColor=MUTED),
        "title": ParagraphStyle("title", fontName="Display", fontSize=29, leading=31, textColor=INK,
                                alignment=TA_RIGHT),
        "number": ParagraphStyle("number", fontName="Mono-Medium", fontSize=10, leading=12,
                                 textColor=on_accent, alignment=TA_RIGHT),
        "bizName": ParagraphStyle("bizName", fontName="Display", fontSize=17, leading=20,
                                  textColor=INK),
        "th": ParagraphStyle("th", fontName="Sans-Bold", fontSize=7, leading=9, textColor=INK),
        "thR": ParagraphStyle("thR", fontName="Sans-Bold", fontSize=7, leading=9,
                              textColor=INK, alignment=TA_RIGHT),
        "td": ParagraphStyle("td", fontName="Sans", fontSize=9.5, leading=13, textColor=INK),
        "tdR": ParagraphStyle("tdR", fontName="Mono", fontSize=9, leading=13, textColor=INK,
                              alignment=TA_RIGHT),
        "due": ParagraphStyle("due", fontName="Display", fontSize=16.5, leading=20, textColor=INK),
    }

    story = []

    # --- header: logo / business name  |  INVOICE + number -----------------
    left = None
    if logo_path and os.path.exists(logo_path):
        iw, ih = ImageReader(logo_path).getSize()
        max_w, max_h = 2.6 * inch, 0.8 * inch
        scale = min(max_w / iw, max_h / ih)
        left = Image(logo_path, width=iw * scale, height=ih * scale)
        left.hAlign = "LEFT"
    else:
        left = _p(business.get("name") or "Your business", st["bizName"])

    number_text = invoice.get("number") or "DRAFT"
    number_tag = Table([[Paragraph(escape(number_text), st["number"])]],
                       colWidths=[pdfmetrics.stringWidth(number_text, "Mono-Medium", 10) + 14])
    number_tag.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), accent),
        ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 2.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
    ]))
    number_tag.hAlign = "RIGHT"
    right = [Paragraph("INVOICE", st["title"]), Spacer(1, 5), number_tag]
    if effective_status(invoice) == "paid":
        paid_style = ParagraphStyle("paid", parent=st["number"], fontName="Sans-Bold",
                                    fontSize=8, textColor=colors.HexColor("#1f6b45"))
        paid_on = f" · {fmt_date(invoice.get('paidDate'))}" if invoice.get("paidDate") else ""
        right += [Spacer(1, 2), Paragraph(f"PAID{escape(paid_on)}", paid_style)]

    head = Table([[left, right]], colWidths=[frame_w * 0.55, frame_w * 0.45])
    head.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (1, 0), (1, 0), "RIGHT"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    story += [head, Spacer(1, 26)]

    # --- parties & dates -----------------------------------------------------
    def tax_id(v):
        return (f"RFC {v}" if currency == "MXN" else v) if v else None

    biz_lines = [business.get("address"), tax_id(business.get("taxId")),
                 business.get("email"), business.get("phone"), business.get("website")]
    from_col = ([Paragraph("FROM", st["label"]),
                      _p(business.get("name") or "", st["bodyStrong"]),
                      _p("\n".join(x for x in biz_lines if x), st["body"])])

    cli_lines = [client.get("contact"), client.get("address"),
                 tax_id(client.get("taxId")),
                 client.get("email")]
    to_col = ([Paragraph("BILL TO", st["label"]),
                    _p(client.get("name") or "—", st["bodyStrong"]),
                    _p("\n".join(x for x in cli_lines if x), st["body"])])

    dates_col = [Paragraph("ISSUED", st["label"]), _p(fmt_date(invoice.get("issueDate")), st["body"]),
                 Spacer(1, 8),
                 Paragraph("DUE", st["label"]), _p(fmt_date(invoice.get("dueDate")), st["body"]),
                 Spacer(1, 8),
                 Paragraph("AMOUNT DUE", st["label"]),
                 Paragraph(escape(money(totals["total"] if effective_status(invoice) != "paid"
                                        else 0)), st["due"])]

    parties = Table([[from_col, to_col, dates_col]],
                    colWidths=[frame_w * 0.37, frame_w * 0.37, frame_w * 0.26])
    parties.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 14),
        ("RIGHTPADDING", (-1, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 12), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ("LINEABOVE", (0, 0), (-1, 0), 0.6, RULE),
    ]))
    story += [parties, Spacer(1, 28)]

    # --- line items ------------------------------------------------------------
    rows = [[Paragraph("DESCRIPTION", st["th"]), Paragraph("QTY", st["thR"]),
             Paragraph("RATE", st["thR"]), Paragraph("AMOUNT", st["thR"])]]
    for item, amount in zip(invoice.get("items", []), totals["lines"]):
        rows.append([_p(item.get("description") or "", st["td"]),
                     Paragraph(escape(fmt_qty(item.get("qty"))), st["tdR"]),
                     Paragraph(escape(money(item.get("rate") or 0)), st["tdR"]),
                     Paragraph(escape(money(amount)), st["tdR"])])
    if len(rows) == 1:
        rows.append([_p("No line items", st["small"]), "", "", ""])

    items = Table(rows, colWidths=[frame_w * 0.52, frame_w * 0.1, frame_w * 0.19, frame_w * 0.19],
                  repeatRows=1)
    items.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("LEFTPADDING", (1, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, 0), 0), ("BOTTOMPADDING", (0, 0), (-1, 0), 7),
        ("TOPPADDING", (0, 1), (-1, -1), 8), ("BOTTOMPADDING", (0, 1), (-1, -1), 8),
        ("LINEBELOW", (0, 0), (-1, 0), 2.2, accent),
        ("LINEBELOW", (0, 1), (-1, -1), 0.5, RULE),
    ]))
    story += [items, Spacer(1, 14)]

    # --- totals ----------------------------------------------------------------
    lab = ParagraphStyle("tl", parent=st["body"], textColor=MUTED)
    val = st["tdR"]
    trows = [[Paragraph("Subtotal", lab), Paragraph(money(totals["subtotal"]), val)]]
    if totals["discount"] > 0:
        dlabel = "Discount"
        if invoice.get("discountType", "percent") == "percent":
            dlabel += f" ({fmt_qty(invoice.get('discountValue'))}%)"
        trows.append([Paragraph(dlabel, lab), Paragraph("−" + money(totals["discount"]), val)])
    trows.append([Paragraph(f"{escape(tax_label)} ({fmt_qty(invoice.get('taxRate') or 0)}%)", lab),
                  Paragraph(money(totals["tax"]), val)])
    total_lab = ParagraphStyle("ttl", fontName="Sans-Bold", fontSize=10, leading=14,
                               textColor=colors.white)
    total_val = ParagraphStyle("ttv", fontName="Mono-Medium", fontSize=12, leading=14,
                               textColor=accent_on_dark, alignment=TA_RIGHT)
    trows.append([Paragraph(f"Total {escape(currency)}", total_lab),
                  Paragraph(money(totals["total"]), total_val)])

    tw = frame_w * 0.42
    ttable = Table(trows, colWidths=[tw * 0.5, tw * 0.5])
    n = len(trows)
    ttable.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 10), ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("BACKGROUND", (0, n - 1), (-1, n - 1), INK),
        ("LINEBEFORE", (0, n - 1), (0, n - 1), 5, accent, 0),  # butt cap: flush with the bar
        ("TOPPADDING", (0, n - 1), (-1, n - 1), 9), ("BOTTOMPADDING", (0, n - 1), (-1, n - 1), 9),
    ]))
    ttable.hAlign = "RIGHT"
    story += [KeepTogether([ttable]), Spacer(1, 30)]

    # --- notes & payment ---------------------------------------------------------
    notes = invoice.get("notes") or ""
    pay = business.get("paymentDetails") or ""
    if notes or pay:
        cells, widths = [], []
        if notes:
            cells.append([Paragraph("NOTES", st["label"]), _p(notes, st["small"])])
            widths.append(frame_w * 0.5)
        if pay:
            cells.append([Paragraph("PAYMENT DETAILS", st["label"]), _p(pay, st["small"])])
            widths.append(frame_w * 0.5)
        info = Table([cells], colWidths=widths)
        info.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 16),
            ("TOPPADDING", (0, 0), (-1, -1), 12),
            ("LINEABOVE", (0, 0), (-1, 0), 0.6, RULE),
        ]))
        story.append(KeepTogether([info]))

    # --- page decorations ----------------------------------------------------------
    footer_bits = " · ".join(x for x in [business.get("name"), business.get("email"),
                                         business.get("website")] if x)

    def decorate(canv, doc):
        canv.saveState()
        canv.setFillColor(INK)
        canv.rect(0, page_h - 8, page_w, 8, stroke=0, fill=1)
        canv.setFillColor(accent)
        canv.rect(0, page_h - 11, page_w, 3, stroke=0, fill=1)
        canv.setFont("Sans", 7.5)
        canv.setFillColor(MUTED)
        canv.drawString(margin, 0.45 * inch, footer_bits)
        label = f"{invoice.get('number') or 'DRAFT'} · Page {doc.page}"
        canv.drawRightString(page_w - margin, 0.45 * inch, label)
        canv.restoreState()

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=LETTER, leftMargin=margin, rightMargin=margin,
              topMargin=0.75 * inch, bottomMargin=0.8 * inch,
              title=f"Invoice {invoice.get('number', '')}", author=business.get("name") or "",
              subject=f"Invoice for {client.get('name', '')}", creator="Silverback invoices")
    doc.build(story, onFirstPage=decorate, onLaterPages=decorate)
    return buf.getvalue()
