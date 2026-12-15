import os
import re
import logging
from typing import Dict, Any, List, Optional, Tuple
import pymupdf

from backend.app.core.config import settings
from backend.app.document_processing.image_processor import ImageProcessor

logger = logging.getLogger("examora.document_processing.ocr")


class OCREngine:
    """
    High-fidelity OCR engine integrating PyMuPDF's embedded Tesseract engine.
    Detects scanned pages, rasterized screenshots, performs OCR on page areas
    and embedded images, verifies runtime dependencies, and reconciles native text with OCR output.
    """

    @classmethod
    def get_tessdata_dir(cls) -> Optional[str]:
        tess = os.environ.get("TESSDATA_PREFIX") or settings.TESSDATA_DIR
        if tess and os.path.isdir(tess):
            return os.path.abspath(tess)
        return None

    @classmethod
    def is_ocr_available(cls) -> bool:
        tess = cls.get_tessdata_dir()
        if not tess:
            return False
        eng_file = os.path.join(tess, "eng.traineddata")
        return os.path.isfile(eng_file) and os.path.getsize(eng_file) > 10000

    @classmethod
    def verify_runtime_ocr(cls) -> Dict[str, Any]:
        """
        Comprehensive OCR runtime verification checking:
        - PyMuPDF textpage OCR capability
        - TESSDATA_PREFIX configuration
        - eng.traineddata language model validity and size
        - Smoke test execution
        """
        tess_dir = cls.get_tessdata_dir()
        if not tess_dir or not os.path.isdir(tess_dir):
            return {
                "available": False,
                "error": "TESSDATA_PREFIX is not set or directory does not exist. Configure TESSDATA_DIR to point to backend/app/tessdata.",
                "tessdata_path": tess_dir
            }

        eng_file = os.path.join(tess_dir, "eng.traineddata")
        if not os.path.isfile(eng_file):
            return {
                "available": False,
                "error": f"Tesseract language model 'eng.traineddata' was not found in '{tess_dir}'.",
                "tessdata_path": tess_dir
            }

        file_size = os.path.getsize(eng_file)
        if file_size < 10000:
            return {
                "available": False,
                "error": f"Tesseract language model 'eng.traineddata' appears empty or corrupted ({file_size} bytes).",
                "tessdata_path": tess_dir
            }

        if not hasattr(pymupdf.Page, "get_textpage_ocr"):
            return {
                "available": False,
                "error": "PyMuPDF installation lacks OCR bindings. Ensure pymupdf >= 1.24 is installed.",
                "tessdata_path": tess_dir
            }

        # Runtime smoke test
        try:
            doc = pymupdf.open()
            page = doc.new_page(width=100, height=40)
            tp = page.get_textpage_ocr(tessdata=tess_dir, dpi=72, full=True, language="eng")
            _ = tp.extractText()
            doc.close()
        except Exception as e:
            return {
                "available": False,
                "error": f"PyMuPDF native OCR execution smoke test failed: {str(e)}",
                "tessdata_path": tess_dir
            }

        return {
            "available": True,
            "tessdata_path": tess_dir,
            "language": "eng",
            "model_size_bytes": file_size,
            "version": getattr(pymupdf, "__version__", "unknown")
        }

    @classmethod
    def is_scanned_page(
        cls,
        page: pymupdf.Page,
        extracted_images: Optional[List[Dict[str, Any]]] = None
    ) -> Tuple[bool, str]:
        """
        Determines whether a PDF page is primarily a scanned document or rasterized capture.
        Returns (is_scanned, reason).
        """
        raw_text = page.get_text("text").strip()
        word_count = len(raw_text.split())

        images = extracted_images if extracted_images is not None else []
        has_full_page_image = any(img.get("is_full_page_scan", False) for img in images)

        # Case 1: Page has almost no native text (< 12 words) and contains an image
        if word_count < 12 and len(images) > 0:
            return True, f"Low native text density ({word_count} words) with {len(images)} image(s)"

        # Case 2: Full-page scan image detected
        if has_full_page_image:
            return True, "Full-page raster scan detected (> 70% page coverage)"

        # Case 3: Zero text at all
        if word_count == 0:
            return True, "Page contains zero extractable text characters"

        return False, "Page contains sufficient native digital text"

    @classmethod
    def ocr_pdf_page(
        cls,
        page: pymupdf.Page,
        dpi: int = 200,
        full: bool = True
    ) -> Dict[str, Any]:
        """
        Applies OCR directly to a PDF page using PyMuPDF's Tesseract engine.
        Returns extracted text, block coordinates, and estimated confidence.
        """
        v = cls.verify_runtime_ocr()
        if not v.get("available"):
            err_msg = v.get("error", "Tesseract tessdata not configured.")
            logger.error("OCR requested but engine verification failed: %s", err_msg)
            return {
                "text": "",
                "blocks": [],
                "confidence": 0.0,
                "error": err_msg
            }

        tess_dir = v["tessdata_path"]

        try:
            tp = page.get_textpage_ocr(tessdata=tess_dir, dpi=dpi, full=full, language="eng")
            text = tp.extractText() or ""
            blocks_raw = tp.extractBLOCKS() or []

            blocks = []
            for b in blocks_raw:
                if len(b) >= 5:
                    x0, y0, x1, y1, b_text = b[0], b[1], b[2], b[3], b[4]
                    if b_text.strip():
                        blocks.append({
                            "bbox": [round(x0, 2), round(y0, 2), round(x1, 2), round(y1, 2)],
                            "text": b_text.strip()
                        })

            clean_chars = sum(1 for c in text if c.isalnum() or c in " .,?!-+=()[]{}/*;:'\"\n")
            confidence = round(clean_chars / max(1, len(text)), 2) if text else 0.0

            return {
                "text": text,
                "blocks": blocks,
                "confidence": max(0.4, min(0.98, confidence))
            }
        except Exception as e:
            logger.error("Error executing OCR on page: %s", str(e))
            return {
                "text": "",
                "blocks": [],
                "confidence": 0.0,
                "error": str(e)
            }

    @classmethod
    def ocr_image_bytes(
        cls,
        image_bytes: bytes,
        dpi: int = 200
    ) -> Dict[str, Any]:
        """
        Preprocesses and performs OCR on standalone image bytes (e.g. embedded question image).
        """
        v = cls.verify_runtime_ocr()
        if not v.get("available"):
            return {"text": "", "blocks": [], "confidence": 0.0, "error": v.get("error", "OCR engine unavailable")}

        tess_dir = v["tessdata_path"]

        try:
            enhanced_bytes = ImageProcessor.preprocess_image_for_ocr(image_bytes)

            img_doc = pymupdf.open(stream=enhanced_bytes, filetype="png")
            pdf_bytes = img_doc.convert_to_pdf()
            single_doc = pymupdf.open("pdf", pdf_bytes)
            page = single_doc[0]

            tp = page.get_textpage_ocr(tessdata=tess_dir, dpi=dpi, full=True, language="eng")
            text = tp.extractText() or ""
            blocks_raw = tp.extractBLOCKS() or []

            blocks = []
            for b in blocks_raw:
                if len(b) >= 5 and b[4].strip():
                    blocks.append({
                        "bbox": [round(b[0], 2), round(b[1], 2), round(b[2], 2), round(b[3], 2)],
                        "text": b[4].strip()
                    })

            single_doc.close()
            img_doc.close()

            clean_chars = sum(1 for c in text if c.isalnum() or c in " .,?!-+=()[]{}/*;:'\"\n")
            confidence = round(clean_chars / max(1, len(text)), 2) if text else 0.0

            return {
                "text": text.strip(),
                "blocks": blocks,
                "confidence": max(0.4, min(0.98, confidence))
            }
        except Exception as e:
            logger.warning("Error performing image bytes OCR: %s", str(e))
            return {"text": "", "blocks": [], "confidence": 0.0, "error": str(e)}

    @classmethod
    def merge_native_and_ocr_text(cls, native_text: str, ocr_text: str) -> str:
        """
        Combines native PDF text and OCR text without duplicating overlapping lines.
        """
        if not ocr_text.strip():
            return native_text
        if not native_text.strip():
            return ocr_text

        native_lines = [l.strip() for l in native_text.splitlines() if l.strip()]
        ocr_lines = [l.strip() for l in ocr_text.splitlines() if l.strip()]

        def normalize_str(s: str) -> str:
            return re.sub(r'[\W_]+', '', s.lower())

        native_normalized = {normalize_str(l) for l in native_lines if len(normalize_str(l)) > 5}

        merged = list(native_lines)
        for ocr_line in ocr_lines:
            norm = normalize_str(ocr_line)
            if len(norm) > 5 and norm in native_normalized:
                continue
            merged.append(ocr_line)

        return "\n".join(merged)

    @classmethod
    def extract_layout_aware_text(cls, page: pymupdf.Page) -> str:
        """
        Reconstructs text from 2D spatial word layout.
        Preserves reading order across multi-column examination papers
        (Left: Question Number, Center: Question Prompt, Right: Marks).
        Falls back to OCR if words are missing or sparse (< 20 words).
        """
        words = page.get_text("words")
        if not words or len(words) < 20:
            v = cls.verify_runtime_ocr()
            if v.get("available"):
                try:
                    tp = page.get_textpage_ocr(tessdata=v["tessdata_path"], dpi=200, full=True, language="eng")
                    ocr_words = tp.extractWORDS() or []
                    if ocr_words:
                        words = ocr_words
                except Exception as e:
                    logger.warning("OCR layout fallback failed: %s", str(e))

        if not words:
            return page.get_text("text") or ""

        # Multi-column detection: Check if page has distinct wide reading columns
        columns = [words]
        min_x = min(w[0] for w in words)
        max_x = max(w[2] for w in words)
        total_w = max_x - min_x
        if total_w >= 200:
            mid = (min_x + max_x) / 2.0
            left_words = [w for w in words if w[2] <= mid + 20]
            right_words = [w for w in words if w[0] >= mid - 20]
            if left_words and right_words:
                left_w = max(w[2] for w in left_words) - min(w[0] for w in left_words)
                right_w = max(w[2] for w in right_words) - min(w[0] for w in right_words)
                gutter = min(w[0] for w in right_words) - max(w[2] for w in left_words)
                if left_w > 100 and right_w > 100 and gutter >= 15:
                    columns = [left_words, right_words]

        all_lines = []
        for col in columns:
            words_sorted = sorted(col, key=lambda w: (w[1], w[0]))
            curr_line = []
            curr_y = None

            for w in words_sorted:
                ymid = (w[1] + w[3]) / 2.0
                if curr_y is None:
                    curr_y = ymid
                    curr_line.append(w)
                elif abs(ymid - curr_y) < 6.0:
                    curr_line.append(w)
                    curr_y = sum((x[1] + x[3]) / 2.0 for x in curr_line) / len(curr_line)
                else:
                    curr_line.sort(key=lambda x: x[0])
                    all_lines.append(" ".join(x[4] for x in curr_line))
                    curr_line = [w]
                    curr_y = ymid

            if curr_line:
                curr_line.sort(key=lambda x: x[0])
                all_lines.append(" ".join(x[4] for x in curr_line))

        return "\n".join(all_lines)

    @classmethod
    def preprocess_image_for_ocr(cls, image_bytes: bytes) -> bytes:
        """Applies adaptive scaling, grayscale, contrast optimization, and edge sharpening."""
        return ImageProcessor.preprocess_image_for_ocr(image_bytes)

    @classmethod
    def _preprocess_for_ocr(cls, image_bytes: bytes) -> bytes:
        return ImageProcessor.preprocess_image_for_ocr(image_bytes)
