"""Field extraction. Known vendors use cheap anchor-based template matching; unknown
vendors go to a multimodal model with the page images (much more accurate on photos),
falling back to OCR text -> LLM if vision fails. A template is auto-saved from the
result so the next invoice from that vendor needs no AI call at all."""

import base64
import io
import json
import re

from PIL import Image

from app import ai as ai_providers
from app.config import settings

STANDARD_FIELDS = [
    "vendor_name",
    "invoice_number",
    "invoice_date",
    "total_amount",
    "vat_amount",
    "currency",
    "line_items",
]

# For backwards compat - callers that import EXTRACTION_FIELDS still work
EXTRACTION_FIELDS = STANDARD_FIELDS

_EXAMPLE_SHAPE = (
    '{"vendor_name": {"value": "Acme Ltd", "confidence": 0.97}, '
    '"invoice_number": {"value": "INV-001", "confidence": 0.99}, '
    '"invoice_date": {"value": "2024-03-15", "confidence": 0.95}, '
    '"total_amount": {"value": 1250.00, "confidence": 0.98}, '
    '"vat_amount": {"value": 208.33, "confidence": 0.91}, '
    '"currency": {"value": "USD", "confidence": 0.99}, '
    '"line_items": [], "evidence": {}}'
)


def _custom_blocks(custom_fields: list[dict] | None) -> tuple[str, str]:
    if not custom_fields:
        return "", ""
    lines = "\n".join(f'- {f["name"]} (string): {f["description"]}' for f in custom_fields)
    names = ", ".join(f["name"] for f in custom_fields)
    return f"\nAlso extract these additional fields:\n{lines}\n", f" Also include keys: {names}."


def _extra_block(extra_instructions: str) -> str:
    if not extra_instructions:
        return ""
    return f"\nAdditional instructions from the administrator:\n{extra_instructions}\n"


def _build_llm_prompt(text: str, custom_fields: list[dict] | None = None, extra: str = "") -> str:
    custom_block, custom_keys = _custom_blocks(custom_fields)
    return (
        "You are an invoice data extraction system. Read the OCR text below and "
        "return ONLY a JSON object.\n\n"
        "For every field return an object with two keys: \"value\" and \"confidence\" (0.0-1.0).\n"
        "confidence = 1.0 means you found the exact text; 0.0 means you could not find it.\n\n"
        "Top-level keys required:\n"
        "- vendor_name, invoice_number, invoice_date (ISO 8601), "
        "total_amount (number), vat_amount (number), currency (3-letter code)\n"
        "- line_items: array of {description, quantity, unit_price, line_total} "
        "(no confidence needed here)\n"
        "- evidence: object mapping each scalar field name to the verbatim OCR snippet "
        "you read it from, or null if not found\n"
        f"{custom_block}{_extra_block(extra)}\n"
        f"Use null for any value you cannot find.{custom_keys} "
        "Do not include any text other than the JSON object.\n\n"
        f"Example output shape:\n{_EXAMPLE_SHAPE}\n\n"
        f"OCR TEXT:\n{text}"
    )


def _build_vision_prompt(custom_fields: list[dict] | None = None, extra: str = "") -> str:
    custom_block, custom_keys = _custom_blocks(custom_fields)
    return (
        "You are an invoice data extraction system. Read the attached invoice "
        "image(s) - all images are pages of ONE invoice - and return ONLY a JSON object.\n\n"
        "For every field return an object with two keys: \"value\" and \"confidence\" (0.0-1.0).\n"
        "confidence = 1.0 means you clearly read the exact text; 0.0 means you could not find it.\n\n"
        "Top-level keys required:\n"
        "- vendor_name, invoice_number, invoice_date (ISO 8601), "
        "total_amount (number), vat_amount (number), currency (3-letter code)\n"
        "- line_items: array of {description, quantity, unit_price, line_total} "
        "(no confidence needed here)\n"
        "- evidence: object mapping each scalar field name to the verbatim text as "
        "printed on the invoice that you read it from, or null if not found\n"
        f"{custom_block}{_extra_block(extra)}\n"
        f"Use null for any value you cannot find.{custom_keys} "
        "Do not include any text other than the JSON object.\n\n"
        f"Example output shape:\n{_EXAMPLE_SHAPE}"
    )


def _encode_page_jpeg(path: str) -> str:
    """Base64 JPEG for the vision request, downscaled so payloads stay reasonable."""
    image = Image.open(path).convert("RGB")
    max_dim = settings.vision_max_dimension
    if max(image.size) > max_dim:
        scale = max_dim / max(image.size)
        image = image.resize(
            (round(image.width * scale), round(image.height * scale)), Image.LANCZOS
        )
    buf = io.BytesIO()
    image.save(buf, "JPEG", quality=80)
    return base64.b64encode(buf.getvalue()).decode("ascii")


async def extract_with_vision(
    ai: ai_providers.ResolvedAI, page_paths: list[str], custom_fields: list[dict] | None = None
) -> tuple[dict, dict]:
    """Sends the page images straight to a multimodal model. Returns (fields,
    confidence) in the same shape as extract_with_llm. Raises on any failure -
    the caller falls back to the OCR-text path."""
    prompt = _build_vision_prompt(custom_fields, ai.extra_instructions)
    encoded = [_encode_page_jpeg(p) for p in page_paths[: settings.vision_max_pages]]
    raw = await ai_providers.complete_vision(ai, prompt, encoded)
    return _unpack_confidence_response(_parse_json_response(raw), custom_fields)


async def extract_with_llm(
    ai: ai_providers.ResolvedAI, text: str, custom_fields: list[dict] | None = None
) -> tuple[dict, dict]:
    """Returns (fields, confidence) dicts."""
    prompt = _build_llm_prompt(text, custom_fields, ai.extra_instructions)
    raw = await ai_providers.complete_text(ai, prompt)
    return _unpack_confidence_response(_parse_json_response(raw), custom_fields)


def detect_vendor(text: str, templates: dict[str, dict]) -> str | None:
    """Only matches templates that have real extraction patterns. A template with
    empty patterns (just auto-saved, not yet filled in via the template manager)
    would otherwise short-circuit extraction straight to blank fields."""
    for vendor_name, template in templates.items():
        anchors = template.get("anchors", [])
        patterns = template.get("patterns", {})
        if anchors and patterns and all(anchor.lower() in text.lower() for anchor in anchors):
            return vendor_name
    return None


_NUMERIC_FIELDS = {"total_amount", "vat_amount"}


def parse_amount(value: str) -> float | None:
    """'1,234.56' / '1.234,56' / '1 234,56' -> 1234.56. The last '.' or ','
    followed by 1-2 digits is treated as the decimal separator."""
    v = re.sub(r"[^\d.,\-]", "", value)
    m = re.match(r"^(-?[\d.,]*?)[.,](\d{1,2})$", v)
    try:
        if m:
            return float(re.sub(r"[.,]", "", m.group(1)) + "." + m.group(2))
        return float(re.sub(r"[.,]", "", v))
    except ValueError:
        return None


def extract_with_template(text: str, template: dict) -> tuple[dict, dict]:
    """Returns (fields, confidence) dicts. Template hits get 0.95; misses get 0.0."""
    fields: dict = {}
    confidence: dict = {}
    evidence: dict = {}

    for field_name, pattern in template.get("patterns", {}).items():
        match = re.search(pattern, text, re.IGNORECASE | re.MULTILINE)
        if not match:
            fields[field_name] = None
            confidence[field_name] = 0.0
            continue
        value = match.group(1).strip()
        evidence[field_name] = match.group(0).strip()
        if field_name in _NUMERIC_FIELDS:
            value = parse_amount(value)
        elif field_name == "invoice_date":
            value = normalize_date(value)
        fields[field_name] = value
        confidence[field_name] = 0.95

    fields["vendor_name"] = template.get("vendor_name")
    confidence["vendor_name"] = 0.99
    fields.setdefault("line_items", [])
    evidence["vendor_name"] = "from saved vendor template, not re-read from this invoice"
    fields["evidence"] = evidence
    return fields, confidence


def _parse_json_response(raw: str) -> dict:
    match = re.search(r"\{.*\}", raw or "", re.DOTALL)
    if not match:
        raise ValueError(f"AI response did not contain JSON: {raw!r}")
    return json.loads(match.group(0))


_SCALAR_FIELDS = {"vendor_name", "invoice_number", "invoice_date", "total_amount", "vat_amount", "currency"}


def _unpack_confidence_response(
    raw: dict, custom_fields: list[dict] | None = None
) -> tuple[dict, dict]:
    """Handles both flat values and {value, confidence} objects per field."""
    fields: dict = {}
    confidence: dict = {}

    scalar_fields = set(_SCALAR_FIELDS)
    if custom_fields:
        scalar_fields.update(f["name"] for f in custom_fields)

    for key in scalar_fields:
        cell = raw.get(key)
        if isinstance(cell, dict) and "value" in cell:
            fields[key] = cell["value"]
            try:
                confidence[key] = float(cell.get("confidence") or 0.0)
            except (TypeError, ValueError):
                confidence[key] = 0.0
        else:
            fields[key] = cell
            confidence[key] = 0.5 if cell is not None else 0.0

    for key in _NUMERIC_FIELDS:
        if isinstance(fields.get(key), str):
            fields[key] = parse_amount(fields[key])

    fields["line_items"] = raw.get("line_items") or []
    fields["evidence"] = raw.get("evidence") or {}
    return fields, confidence


# Generic label -> value regex, covering common phrasings ("Invoice #" vs "Invoice number:").
_SEP = r"[\s:+\-_—]*"

# Month names in English, Romanian and Russian (Russian in both nominative and
# genitive, since "27 июня" uses the genitive). Maps every spelling to its month
# number so month-name dates normalize to ISO. Add more languages here.
_MONTHS = {
    "january": 1, "jan": 1, "february": 2, "feb": 2, "march": 3, "mar": 3,
    "april": 4, "apr": 4, "may": 5, "june": 6, "jun": 6, "july": 7, "jul": 7,
    "august": 8, "aug": 8, "september": 9, "sep": 9, "sept": 9, "october": 10,
    "oct": 10, "november": 11, "nov": 11, "december": 12, "dec": 12,
    "ianuarie": 1, "februarie": 2, "martie": 3, "aprilie": 4, "mai": 5,
    "iunie": 6, "iulie": 7, "septembrie": 9, "octombrie": 10, "noiembrie": 11, "decembrie": 12,
    "январь": 1, "января": 1, "февраль": 2, "февраля": 2, "март": 3, "марта": 3,
    "апрель": 4, "апреля": 4, "май": 5, "мая": 5, "июнь": 6, "июня": 6,
    "июль": 7, "июля": 7, "август": 8, "августа": 8, "сентябрь": 9, "сентября": 9,
    "октябрь": 10, "октября": 10, "ноябрь": 11, "ноября": 11, "декабрь": 12, "декабря": 12,
}
_MONTH_ALT = "|".join(sorted((re.escape(m) for m in _MONTHS), key=len, reverse=True))

# A date value in any of: numeric (27/06/2026), day-month-year (27 June 2026),
# or month-day-year (June 27, 2026).
_NUMERIC_DATE = r"\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4}"
DATE_VALUE = (
    rf"(?:{_NUMERIC_DATE}"
    rf"|\d{{1,2}}\s+(?:{_MONTH_ALT})\s+\d{{2,4}}"
    rf"|(?:{_MONTH_ALT})\s+\d{{1,2}},?\s+\d{{2,4}})"
)


def _year4(y: str) -> int:
    n = int(y)
    return n + 2000 if n < 100 else n


def normalize_date(value: str) -> str:
    """Convert a recognized month-name date (or an unambiguous YYYY-MM-DD /
    YYYY/MM/DD) to ISO so template hits match the AI's format. Other numeric
    dates are left as-is - we don't guess day/month order."""
    if not value:
        return value
    v = value.strip()
    m = re.fullmatch(r"(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})", v)
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    m = re.search(rf"(\d{{1,2}})\s+({_MONTH_ALT})\s+(\d{{2,4}})", v, re.IGNORECASE)
    if m:
        return f"{_year4(m.group(3)):04d}-{_MONTHS[m.group(2).lower()]:02d}-{int(m.group(1)):02d}"
    m = re.search(rf"({_MONTH_ALT})\s+(\d{{1,2}}),?\s+(\d{{2,4}})", v, re.IGNORECASE)
    if m:
        return f"{_year4(m.group(3)):04d}-{_MONTHS[m.group(1).lower()]:02d}-{int(m.group(2)):02d}"
    return v


# An amount with optional thousands grouping ("1,234.56", "1.234,56", "1 234,56")
# or a plain number ("1234.56"). The lookahead stops "120" matching inside "1200".
AMOUNT_VALUE = r"-?\d{1,3}(?:[ ,.]\d{3})*(?:[.,]\d{1,2})?(?!\d)|-?\d+(?:[.,]\d{1,2})?"
_AMOUNT = rf"[$€£¥]?\s*({AMOUNT_VALUE})"

_DEFAULT_FIELD_PATTERNS = {
    "invoice_number": rf"(?:invoice\s*(?:number|#|no\.?)|inv\.?\s*#){_SEP}([A-Za-z0-9\-/]+)",
    "invoice_date": rf"(?:invoice\s*date|date\s*issued|issued){_SEP}({DATE_VALUE})",
    "total_amount": rf"(?:invoice\s*total|grand\s*total|total\s*due|amount\s*due|^total){_SEP}{_AMOUNT}",
    # Skip an inline rate after the label ("Tax (20%): 20.00" / "Tax 20%: 20.00")
    # so we capture the amount, not the percentage; and never capture a "%" value.
    "vat_amount": rf"(?:vat|tax)(?!\s*rate)\s*(?:\([^)]*\)|\d+\s*%)?{_SEP}{_AMOUNT}(?!\s*%)",
    "currency": r"(?:currency)\s*[:]?\s*([A-Z]{3})",
}


def build_template_from_extraction(vendor_name: str, fields: dict) -> dict:
    """Seed a template from a successful AI extraction. A human can tighten or replace
    these generic patterns later via the template manager if a vendor's layout needs it."""
    return {
        "vendor_name": vendor_name,
        "anchors": [vendor_name] if vendor_name else [],
        "patterns": dict(_DEFAULT_FIELD_PATTERNS),
    }
