"""Image preprocessing: orientation correction, deskew, denoise, contrast, crop.
Pillow + Numpy, no GPU needed."""

import re

import numpy as np
import pytesseract
from PIL import Image, ImageFilter, ImageOps


def load_image(path: str) -> Image.Image:
    return Image.open(path).convert("RGB")


def pdf_page_count(pdf_path: str) -> int:
    import fitz

    doc = fitz.open(pdf_path)
    try:
        return doc.page_count
    finally:
        doc.close()


def render_pdf_page(pdf_path: str, page_index: int, output_path: str, dpi: int = 200) -> None:
    """Rasterizes one page of an uploaded PDF to a JPEG so the rest of the pipeline
    (OCR, preview image, etc.) can treat it exactly like a photo."""
    import fitz

    doc = fitz.open(pdf_path)
    try:
        page = doc.load_page(page_index)
        zoom = dpi / 72
        pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom))
        pix.save(output_path)
    finally:
        doc.close()


def correct_orientation(image: Image.Image) -> Image.Image:
    """Fixes 90/180/270-degree rotations — common when a phone photo of a document
    or screen is taken sideways. Deskew below only handles small skew, not this."""
    try:
        osd = pytesseract.image_to_osd(image)
    except pytesseract.TesseractError:
        return image

    match = re.search(r"Rotate: (\d+)", osd)
    if not match:
        return image

    rotate_by = int(match.group(1))
    if rotate_by == 0:
        return image
    return image.rotate(-rotate_by, expand=True, fillcolor=(255, 255, 255))


def deskew(image: Image.Image) -> Image.Image:
    gray = image.convert("L")
    arr = np.array(gray)
    coords = np.column_stack(np.where(arr < 200))
    if coords.size == 0:
        return image
    angle = _estimate_skew_angle(arr)
    if abs(angle) < 0.5:
        return image
    return image.rotate(angle, expand=True, fillcolor=(255, 255, 255))


def _estimate_skew_angle(arr: np.ndarray) -> float:
    # Coarse skew estimate via row-wise dark-pixel projection variance over a small angle sweep.
    best_angle, best_score = 0.0, -1.0
    h, w = arr.shape
    sample = arr[:: max(h // 200, 1), :: max(w // 200, 1)]
    for angle in np.arange(-5, 5.5, 0.5):
        rotated = Image.fromarray(sample).rotate(angle, expand=True, fillcolor=255)
        projection = (np.array(rotated) < 200).sum(axis=1)
        score = float(np.var(projection))
        if score > best_score:
            best_score, best_angle = score, float(angle)
    return best_angle


def denoise(image: Image.Image) -> Image.Image:
    return image.filter(ImageFilter.MedianFilter(size=3))


def enhance_contrast(image: Image.Image) -> Image.Image:
    gray = ImageOps.grayscale(image)
    return ImageOps.autocontrast(gray, cutoff=1)


def _crop_box(image: Image.Image, threshold: int = 245) -> tuple[int, int, int, int] | None:
    arr = np.array(image.convert("L"))
    mask = arr < threshold
    if not mask.any():
        return None
    rows = np.where(mask.any(axis=1))[0]
    cols = np.where(mask.any(axis=0))[0]
    # Keep a thin margin: text touching the edge reads worse in Tesseract and
    # looks cramped in the review screen.
    pad = max(10, round(max(arr.shape) * 0.015))
    height, width = arr.shape
    top, bottom = max(rows[0] - pad, 0), min(rows[-1] + 1 + pad, height)
    left, right = max(cols[0] - pad, 0), min(cols[-1] + 1 + pad, width)
    return (int(left), int(top), int(right), int(bottom))


def crop_borders(image: Image.Image, threshold: int = 245) -> Image.Image:
    box = _crop_box(image, threshold)
    return image.crop(box) if box else image


def preprocess(path: str) -> tuple[Image.Image, Image.Image]:
    """Returns (display_image, ocr_image). Both go through the same orientation
    correction, deskew, and crop, so they're pixel-for-pixel the same size and
    line up exactly — display_image keeps the original color (for review/teach
    selections), ocr_image is grayscale + contrast-enhanced for Tesseract."""
    image = load_image(path)
    image = correct_orientation(image)
    image = deskew(image)
    # denoise() is intentionally skipped here — its median filter erodes thin text
    # strokes (especially light text in colored boxes), which is common on designed
    # invoice templates, PDFs, and screenshots. Available for noisy camera photos
    # if needed, but not applied by default.

    box = _crop_box(enhance_contrast(image))
    display_image = image.crop(box) if box else image

    ocr_image = enhance_contrast(display_image)
    return display_image, ocr_image
