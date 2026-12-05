"""Draws the three sample invoices offered on the first-run setup page.

    python scripts/make_sample_invoices.py

Needs only Pillow. Writes PNGs (A4 at 150 dpi) to backend/app/demo/. The supplier
and customer are made up. The matching extraction template, which reads these
invoices without any AI, is backend/app/demo/template.json - keep the labels
here ("Invoice number:", "Invoice date:", "VAT (20%):", "Total:", "Currency:")
in step with it.
"""

from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(__file__).resolve().parents[1] / "backend" / "app" / "demo"
WIDTH, HEIGHT = 1240, 1754  # A4 at 150 dpi
MARGIN = 90

INK = (32, 24, 30)
MUTED = (96, 84, 92)
RULE = (200, 190, 196)
HEAD_FILL = (236, 230, 233)
ACCENT = (138, 21, 36)
WATERMARK = (247, 222, 224)  # pale enough that OCR ignores it

SUPPLIER = "Northwind Paper Co. (DEMO)"
SUPPLIER_LINES = ["14 Example Street, Sampletown", "hello@northwind.example"]
CUSTOMER_LINES = ["Example Customer Ltd (DEMO)", "2 Placeholder Road", "Testville"]
VAT_RATE = Decimal("20")

INVOICES = [
    {
        "number": "NW-2026-0142",
        "date": "2026-03-12",
        "due": "2026-04-11",
        "items": [
            ("A4 copy paper, 80 g (box of 5 reams)", 40, "24.50"),
            ("Ballpoint pens, blue (pack of 50)", 4, "18.75"),
            ("Recycled envelopes C4 (box of 250)", 2, "42.00"),
        ],
    },
    {
        "number": "NW-2026-0157",
        "date": "27 March 2026",
        "due": "26 April 2026",
        "items": [
            ("Printer labels 99 x 38 mm (100 sheets)", 6, "15.90"),
            ("Archive boxes, brown", 20, "3.20"),
        ],
    },
    {
        "number": "NW-2026-0163",
        "date": "2026-04-08",
        "due": "2026-05-08",
        "items": [
            ("A3 drawing paper (pad of 50)", 8, "12.40"),
            ("Sticky notes 76 x 76 mm (12 pads)", 5, "9.60"),
            ("Desk organiser, recycled card", 3, "21.50"),
            ("Delivery", 1, "12.00"),
        ],
    },
]

_FONT_CANDIDATES = {
    "regular": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "C:/Windows/Fonts/arial.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
    ],
    "bold": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/Library/Fonts/Arial Bold.ttf",
    ],
}


def font(size: int, weight: str = "regular") -> ImageFont.FreeTypeFont:
    for path in _FONT_CANDIDATES[weight]:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default(size)  # Pillow's built-in font, no bold


def money(value: Decimal) -> str:
    return f"{value:,.2f}"


def right(draw: ImageDraw.ImageDraw, x_right: int, y: int, text: str, fnt, fill=INK) -> None:
    draw.text((x_right - draw.textlength(text, font=fnt), y), text, font=fnt, fill=fill)


def label_value(draw, x: int, y: int, label: str, value: str, size: int = 26, bold_value=False) -> None:
    """Label and value as one line of text, so OCR keeps them together."""
    f_label = font(size, "bold")
    f_value = font(size, "bold" if bold_value else "regular")
    draw.text((x, y), label, font=f_label, fill=INK)
    draw.text((x + draw.textlength(label + " ", font=f_label), y), value, font=f_value, fill=INK)


def watermark(image: Image.Image) -> Image.Image:
    layer = Image.new("RGBA", (800, 260), (255, 255, 255, 0))
    ImageDraw.Draw(layer).text((20, 0), "DEMO", font=font(220, "bold"), fill=WATERMARK + (255,))
    layer = layer.rotate(24, expand=True, resample=Image.BICUBIC)
    image.paste(layer, (200, 960), layer)
    return image


def draw_invoice(data: dict) -> tuple[Image.Image, Decimal, Decimal, Decimal]:
    image = watermark(Image.new("RGB", (WIDTH, HEIGHT), "white"))
    draw = ImageDraw.Draw(image)
    x_end = WIDTH - MARGIN

    # Header: supplier on the left, title on the right.
    draw.rectangle((MARGIN, MARGIN, MARGIN + 14, MARGIN + 46), fill=ACCENT)
    draw.text((MARGIN + 30, MARGIN), SUPPLIER, font=font(40, "bold"), fill=INK)
    y = MARGIN + 66
    for line in SUPPLIER_LINES:
        draw.text((MARGIN + 30, y), line, font=font(24), fill=MUTED)
        y += 34
    right(draw, x_end, MARGIN, "INVOICE", font(52, "bold"), fill=ACCENT)

    draw.line((MARGIN, 270, x_end, 270), fill=RULE, width=2)

    # Customer (left) and invoice details (right).
    draw.text((MARGIN, 300), "Bill to", font=font(22, "bold"), fill=MUTED)
    y = 336
    for line in CUSTOMER_LINES:
        draw.text((MARGIN, y), line, font=font(26), fill=INK)
        y += 38
    details_x = 700
    y = 300
    for label, value in (
        ("Invoice number:", data["number"]),
        ("Invoice date:", data["date"]),
        ("Due date:", data["due"]),
        ("Currency:", "EUR"),
    ):
        label_value(draw, details_x, y, label, value)
        y += 44

    # Line items.
    col_qty, col_price, col_amount = 800, 990, x_end - 16
    top = 540
    draw.rectangle((MARGIN, top, x_end, top + 52), fill=HEAD_FILL)
    f_head = font(24, "bold")
    draw.text((MARGIN + 16, top + 12), "Description", font=f_head, fill=INK)
    right(draw, col_qty, top + 12, "Qty", f_head)
    right(draw, col_price, top + 12, "Unit price", f_head)
    right(draw, col_amount, top + 12, "Amount", f_head)

    f_row = font(25)
    net = Decimal("0")
    y = top + 76
    for description, qty, unit_price in data["items"]:
        unit = Decimal(unit_price)
        amount = (unit * qty).quantize(Decimal("0.01"))
        net += amount
        draw.text((MARGIN + 16, y), description, font=f_row, fill=INK)
        right(draw, col_qty, y, str(qty), f_row)
        right(draw, col_price, y, money(unit), f_row)
        right(draw, col_amount, y, money(amount), f_row)
        y += 50
        draw.line((MARGIN, y - 12, x_end, y - 12), fill=RULE, width=1)

    # Totals, one "Label: value" line each.
    vat = (net * VAT_RATE / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    total = net + vat
    y += 30
    totals_x = 760
    label_value(draw, totals_x, y, "Subtotal:", money(net))
    label_value(draw, totals_x, y + 46, f"VAT ({VAT_RATE}%):", money(vat))
    draw.line((totals_x, y + 98, x_end, y + 98), fill=INK, width=2)
    label_value(draw, totals_x, y + 114, "Total:", money(total), size=32, bold_value=True)

    # Footer.
    draw.line((MARGIN, HEIGHT - 210, x_end, HEIGHT - 210), fill=RULE, width=2)
    draw.text((MARGIN, HEIGHT - 186), "Payment within 30 days.", font=font(22), fill=MUTED)
    draw.text(
        (MARGIN, HEIGHT - 150),
        "DEMO - a sample invoice for trying Invoice Scanner. Not a real document.",
        font=font(22, "bold"),
        fill=ACCENT,
    )
    draw.text(
        (MARGIN, HEIGHT - 114),
        "Northwind Paper Co. and Example Customer Ltd are made-up companies.",
        font=font(22),
        fill=MUTED,
    )
    return image, net, vat, total


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for index, data in enumerate(INVOICES, start=1):
        image, net, vat, total = draw_invoice(data)
        path = OUT_DIR / f"sample-invoice-{index}.png"
        image.save(path, optimize=True)
        print(f"{path.name}: {data['number']}  net {money(net)}  VAT {money(vat)}  total {money(total)}")


if __name__ == "__main__":
    main()
