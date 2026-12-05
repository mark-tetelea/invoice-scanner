"""OCR with Tesseract (free, runs locally, no API key).

To plug in a different OCR engine, subclass OcrAdapter and return it from
get_ocr_adapter() - the rest of the pipeline only calls extract_text().
"""

from abc import ABC, abstractmethod

import pytesseract
from PIL import Image, ImageOps

from app.config import settings


class OcrAdapter(ABC):
    @abstractmethod
    def extract_text(self, image: Image.Image) -> str: ...


class TesseractAdapter(OcrAdapter):
    def __init__(self, languages: str = "eng"):
        self.languages = languages or "eng"

    def extract_text(self, image: Image.Image) -> str:
        # Run a second pass on the color-inverted image - Tesseract is tuned for
        # dark text on a light background and otherwise misses light text inside
        # colored boxes (e.g. a red "invoice number" sidebar), which is common
        # on designed invoice templates.
        normal_text = pytesseract.image_to_string(image, lang=self.languages)
        inverted = ImageOps.invert(image.convert("L"))
        inverted_text = pytesseract.image_to_string(inverted, lang=self.languages)
        return normal_text + "\n" + inverted_text


def get_ocr_adapter() -> OcrAdapter:
    return TesseractAdapter(settings.ocr_languages)
