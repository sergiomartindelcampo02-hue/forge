import datetime as dt
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import claim_number, compute_totals, effective_status, fmt_money, next_number  # noqa: E402


class Totals(unittest.TestCase):
    def test_basic_with_iva(self):
        t = compute_totals({"items": [{"qty": 2, "rate": 1500}, {"qty": 1, "rate": 999.99}],
                            "taxRate": 16, "discountType": "percent", "discountValue": 0})
        self.assertEqual(t["subtotal"], 3999.99)
        self.assertEqual(t["tax"], 640.00)        # 639.9984 -> 640.00
        self.assertEqual(t["total"], 4639.99)

    def test_percent_discount_before_tax(self):
        t = compute_totals({"items": [{"qty": 10, "rate": 850}], "taxRate": 16,
                            "discountType": "percent", "discountValue": 10})
        self.assertEqual((t["subtotal"], t["discount"], t["tax"], t["total"]),
                         (8500.0, 850.0, 1224.0, 8874.0))

    def test_amount_discount_capped(self):
        t = compute_totals({"items": [{"qty": 1, "rate": 100}], "taxRate": 16,
                            "discountType": "amount", "discountValue": 500})
        self.assertEqual((t["discount"], t["total"]), (100.0, 0.0))

    def test_half_up_rounding_and_bad_input(self):
        t = compute_totals({"items": [{"qty": "1.5", "rate": "0.335"}, {"qty": "abc", "rate": 5}],
                            "taxRate": "16"})
        self.assertEqual(t["lines"], [0.5, 0.0])  # 0.5025 -> 0.50

    def test_money_format(self):
        self.assertEqual(fmt_money(1234567.891), "$1,234,567.89")
        self.assertEqual(fmt_money(5, "EUR"), "€5.00")


class Numbering(unittest.TestCase):
    def test_sequence_and_no_reuse(self):
        db = {"invoices": [], "counters": {}}
        a = claim_number(db, 2026); db["invoices"].append({"number": a})
        b = claim_number(db, 2026); db["invoices"].append({"number": b})
        self.assertEqual((a, b), ("INV-2026-001", "INV-2026-002"))
        db["invoices"].pop()                      # delete 002
        self.assertEqual(next_number(db, 2026), "INV-2026-003")
        self.assertEqual(next_number(db, 2027), "INV-2027-001")

    def test_past_thousand(self):
        db = {"invoices": [], "counters": {"2026": 999}}
        self.assertEqual(next_number(db, 2026), "INV-2026-1000")


class Status(unittest.TestCase):
    def test_overdue_is_derived(self):
        today = dt.date(2026, 12, 15)
        self.assertEqual(effective_status({"status": "pending", "dueDate": "2026-12-14"}, today), "overdue")
        self.assertEqual(effective_status({"status": "pending", "dueDate": "2026-12-15"}, today), "pending")
        self.assertEqual(effective_status({"status": "paid", "dueDate": "2020-01-01"}, today), "paid")


if __name__ == "__main__":
    unittest.main()
