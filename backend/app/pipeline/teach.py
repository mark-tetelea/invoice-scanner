"""Turns a human's click-and-drag selection on the invoice image into a saved
regex pattern for that vendor's template. Typing a correction into a field box
fixes that one invoice; this fixes the template so future invoices from the
same vendor read the field correctly on their own."""

import re

import pytesseract
from PIL import Image, ImageOps

from app.config import settings
from app.pipeline.extraction import AMOUNT_VALUE, DATE_VALUE, normalize_date, parse_amount

_NUMERIC_FIELDS = {"total_amount", "vat_amount"}

_VALUE_PATTERNS = {
    "total_amount": AMOUNT_VALUE,
    "vat_amount": AMOUNT_VALUE,
    # Same date value regex the extraction templates use, so a taught date works
    # for numeric AND month-name dates ("27 June 2026", "27 iunie 2026").
    "invoice_date": DATE_VALUE,
    # Word-bounded: unanchored `[A-Z]{3}` matched the first 3 letters of
    # anything, e.g. "Cur" out of "Currency: USD" before ever reaching "USD".
    "currency": r"\b[A-Z]{3}\b",
}
_DEFAULT_VALUE_PATTERN = r"[A-Za-z0-9\-/ ]+"


def _words_from_pass(image: Image.Image, pass_id: int) -> list[dict]:
    data = pytesseract.image_to_data(
        image, lang=settings.ocr_languages or "eng", output_type=pytesseract.Output.DICT
    )
    words = []
    for i in range(len(data["text"])):
        text = data["text"][i].strip()
        if not text:
            continue
        words.append(
            {
                "text": text,
                "left": data["left"][i],
                "top": data["top"][i],
                "width": data["width"][i],
                "height": data["height"][i],
                "block_num": data["block_num"][i],
                "par_num": data["par_num"][i],
                "line_num": data["line_num"][i],
                "word_num": data["word_num"][i],
                "pass_id": pass_id,
            }
        )
    return words


def get_words(image: Image.Image) -> list[dict]:
    """Matches production OCR's two-pass approach (normal + color-inverted) so a
    teach selection can find light text inside colored boxes, same as extraction
    does. Word positions stay valid across both passes since inverting colors
    doesn't move anything — only pixel values change, not coordinates."""
    words = _words_from_pass(image, pass_id=0)
    inverted = ImageOps.invert(image.convert("L"))
    words += _words_from_pass(inverted, pass_id=1)
    return words


def _overlaps(word: dict, box: tuple[int, int, int, int]) -> bool:
    wx1, wy1 = word["left"], word["top"]
    wx2, wy2 = wx1 + word["width"], wy1 + word["height"]
    bx1, by1, bx2, by2 = box
    return wx1 < bx2 and wx2 > bx1 and wy1 < by2 and wy2 > by1


def words_in_box(words: list[dict], box: tuple[int, int, int, int]) -> list[dict]:
    """Normal text is usually readable in both the normal and inverted OCR pass,
    which would otherwise duplicate every word ("Future Future Graphics Graphics").
    Prefer the normal pass; only fall back to the inverted pass's words for a region
    where the normal pass found nothing — i.e. light text in a colored box."""
    matches = [w for w in words if _overlaps(w, box)]
    normal_pass = [w for w in matches if w["pass_id"] == 0]
    return normal_pass if normal_pass else matches


def sort_reading_order(words: list[dict]) -> list[dict]:
    """Sorts by actual pixel position (top-to-bottom rows, left-to-right within
    a row) instead of Tesseract's block/line/word numbering, which resets per
    block — a selection spanning two blocks (e.g. a value in its own colored
    box) can have the second block's word carry a lower line_num than the
    first's, scrambling a naive (line_num, word_num) sort. Same distrust of
    Tesseract's numbering as the "above" case in find_label()."""
    if not words:
        return []
    avg_height = sum(w["height"] for w in words) / len(words)
    row_tolerance = max(avg_height / 2, 1)

    rows: list[list[dict]] = []
    for w in sorted(words, key=lambda w: w["top"]):
        if rows and abs(w["top"] - rows[-1][-1]["top"]) <= row_tolerance:
            rows[-1].append(w)
        else:
            rows.append([w])

    ordered = []
    for row in rows:
        row.sort(key=lambda w: w["left"])
        ordered.extend(row)
    return ordered


def find_label(words: list[dict], selected: list[dict], max_words: int = 6) -> str:
    """Words immediately before the selection on the same line — or, if the value
    sits at the start of its own line (common in sidebar boxes), whatever text sits
    just above it. Uses pixel proximity rather than Tesseract's block/line numbering
    for the "above" case, since small isolated text (e.g. a colored sidebar box)
    often gets split into separate blocks despite being one visual label+value pair."""
    if not selected:
        return ""
    first = min(selected, key=lambda w: w["word_num"])

    same_line = [
        w
        for w in words
        if w["pass_id"] == first["pass_id"]
        and w["block_num"] == first["block_num"]
        and w["par_num"] == first["par_num"]
        and w["line_num"] == first["line_num"]
        and w["word_num"] < first["word_num"]
    ]
    if same_line:
        same_line.sort(key=lambda w: w["word_num"])
        return " ".join(w["text"] for w in same_line[-max_words:])

    sel_left = min(w["left"] for w in selected)
    sel_right = max(w["left"] + w["width"] for w in selected)
    sel_top = min(w["top"] for w in selected)

    candidates = []
    for w in words:
        if w in selected:
            continue
        w_bottom = w["top"] + w["height"]
        if w_bottom > sel_top:
            continue  # not above the selection
        overlap = min(sel_right, w["left"] + w["width"]) - max(sel_left, w["left"])
        if overlap <= 0:
            continue  # no horizontal overlap, unlikely to be the same label
        candidates.append((sel_top - w_bottom, w))

    if not candidates:
        return ""
    candidates.sort(key=lambda c: c[0])
    nearest_gap = candidates[0][0]
    nearest_words = [w for gap, w in candidates if gap <= nearest_gap + 5]
    nearest_words.sort(key=lambda w: w["left"])
    return " ".join(w["text"] for w in nearest_words[-max_words:])


def _norm_token(text: str) -> str:
    """Comparison form for evidence↔OCR word matching: letters/digits only, lowercased."""
    return re.sub(r"[\W_]+", "", text, flags=re.UNICODE).lower()


def _match_sequence(stream: list[dict], tokens: list[str]) -> list[dict] | None:
    """Finds `tokens` as a consecutive run in the OCR word stream. Tokens compare in
    normalized form; containment counts as a match so OCR merge/split artifacts
    ("4812,50" vs "4 812,50") still line up."""
    n = len(tokens)
    for start in range(len(stream) - n + 1):
        window = stream[start : start + n]
        ok = True
        for word, token in zip(window, tokens):
            w = _norm_token(word["text"])
            if not w or not token:
                ok = False
                break
            if w != token and token not in w and w not in token:
                ok = False
                break
        if ok:
            return window
    return None


def locate_evidence(words: list[dict], evidence: dict[str, str]) -> dict[str, dict]:
    """Best-effort: for each field's evidence snippet, find the matching word run on
    this page and return its union bounding box. Fields that don't match are simply
    absent — the UI treats boxes as an optional aid, never a requirement."""
    streams = []
    for pass_id in (0, 1):
        stream = [w for w in words if w["pass_id"] == pass_id]
        stream.sort(key=lambda w: (w["block_num"], w["par_num"], w["line_num"], w["word_num"]))
        if stream:
            streams.append(stream)

    boxes: dict[str, dict] = {}
    for field_name, snippet in evidence.items():
        if not snippet or not isinstance(snippet, str):
            continue
        tokens = [t for t in (_norm_token(p) for p in snippet.split()) if t]
        if not tokens:
            continue
        matched = None
        for stream in streams:
            # Full snippet first; then drop leading tokens (the label wording may
            # differ between the model's evidence and the OCR text). A single
            # leftover token must be ≥3 chars to avoid junk matches.
            attempt = list(tokens)
            while attempt and matched is None:
                if len(attempt) > 1 or len(attempt[0]) >= 3:
                    matched = _match_sequence(stream, attempt)
                if matched is None:
                    attempt = attempt[1:]
            if matched:
                break
        if not matched:
            continue
        left = min(w["left"] for w in matched)
        top = min(w["top"] for w in matched)
        right = max(w["left"] + w["width"] for w in matched)
        bottom = max(w["top"] + w["height"] for w in matched)
        boxes[field_name] = {"x": left, "y": top, "w": right - left, "h": bottom - top}
    return boxes


def build_pattern(field_name: str, label: str) -> str:
    value_pattern = _VALUE_PATTERNS.get(field_name, _DEFAULT_VALUE_PATTERN)
    label = label.strip()
    if label:
        # Start at a word boundary, so the label "Total" doesn't match inside "Subtotal".
        boundary = r"(?<!\w)" if re.match(r"\w", label) else ""
        return rf"{boundary}{re.escape(label)}\s*[:+\-_—]*\s*[$€£¥]?\s*({value_pattern})"
    return rf"({value_pattern})"


def normalize_value(field_name: str, text: str):
    if field_name in _NUMERIC_FIELDS:
        match = re.search(AMOUNT_VALUE, text)
        return parse_amount(match.group(0)) if match else None
    if field_name in ("invoice_date", "currency"):
        # A drag selection often grabs the label too (e.g. "Issued 09.01.2025") —
        # pull out just the date/currency code rather than saving the whole thing.
        match = re.search(_VALUE_PATTERNS[field_name], text, re.IGNORECASE)
        if match:
            return normalize_date(match.group(0)) if field_name == "invoice_date" else match.group(0)
    return text.strip()
