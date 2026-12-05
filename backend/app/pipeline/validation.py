"""Validation checks run after extraction, before the invoice enters the approval queue.
Errors block approval until corrected; warnings are shown in amber but don't block.
Which checks run, and how strict they are, comes from the Rules section of the
Customize page (app.appconfig.Rules)."""

from decimal import Decimal, InvalidOperation

from app.appconfig import Rules

FIELD_LABELS = {
    "vendor_name": "Vendor name",
    "invoice_number": "Invoice number",
    "invoice_date": "Invoice date",
    "total_amount": "Total amount",
    "vat_amount": "VAT amount",
    "currency": "Currency",
}


def _to_decimal(value) -> Decimal | None:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError):
        return None


def _label(field: str) -> str:
    return FIELD_LABELS.get(field, field.replace("_", " ").capitalize())


def _missing(fields: dict, name: str) -> bool:
    value = fields.get(name)
    return value is None or (isinstance(value, str) and not value.strip())


def duplicate_key(vendor: str | None, number: str | None, mode: str) -> tuple | None:
    if not number:
        return None
    number = str(number).strip().lower()
    if mode == "vendor_and_number":
        return ((vendor or "").strip().lower(), number)
    return ("", number)


def validate_invoice(
    fields: dict, existing_keys: set[tuple], rules: Rules | None = None
) -> tuple[list[str], list[str]]:
    """Returns (warnings, errors). `existing_keys` holds duplicate_key() tuples
    of the other invoices (built with the same rules.duplicate_check mode)."""
    rules = rules or Rules()
    warnings: list[str] = []
    errors: list[str] = []

    for name in rules.required_fields:
        if _missing(fields, name):
            errors.append(f"{_label(name)} is missing")
    for name in rules.recommended_fields:
        if name not in rules.required_fields and _missing(fields, name):
            warnings.append(f"{_label(name)} is missing")

    if rules.duplicate_check != "off":
        key = duplicate_key(fields.get("vendor_name"), fields.get("invoice_number"), rules.duplicate_check)
        if key is not None and key in existing_keys:
            errors.append(f"Duplicate invoice number: {fields['invoice_number']}")

    total = _to_decimal(fields.get("total_amount"))
    vat = _to_decimal(fields.get("vat_amount"))
    line_items = fields.get("line_items") or []

    if rules.check_line_items and line_items and total is not None:
        line_item_sum = sum((_to_decimal(item.get("line_total")) or Decimal(0)) for item in line_items)
        net_total = total - (vat or Decimal(0))
        if abs(line_item_sum - net_total) > Decimal(str(rules.total_tolerance)):
            warnings.append(
                f"Line items sum to {line_item_sum}, expected ~{net_total} (total minus VAT)"
            )

    if total is not None and vat is not None:
        if vat > total:
            errors.append("VAT amount is greater than total amount")
        elif rules.vat_rates and total - vat > 0:
            rate = vat / (total - vat) * 100
            if not any(abs(rate - Decimal(str(r))) <= Decimal("0.6") for r in rules.vat_rates):
                expected = ", ".join(f"{r:g}%" for r in rules.vat_rates)
                warnings.append(f"VAT is {rate:.1f}% of the net amount - expected {expected}")

    return warnings, errors
