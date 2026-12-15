import os
import re
import uuid
from typing import Dict, Any, List, Tuple, Optional
import docx
import pymupdf

from backend.app.core.config import settings
from backend.app.document_processing.image_processor import ImageProcessor
from backend.app.document_processing.ocr_engine import OCREngine
from backend.app.document_processing.table_extractor import TableExtractor
from backend.app.document_processing.question_reconstructor import QuestionReconstructor


def calculate_luminance(r: float, g: float, b: float) -> float:
    """Calculate relative luminance according to WCAG 2.2."""
    def channel_lum(val: float) -> float:
        val = val / 255.0
        return val / 12.92 if val <= 0.04045 else ((val + 0.055) / 1.055) ** 2.4

    rl = channel_lum(r)
    gl = channel_lum(g)
    bl = channel_lum(b)
    return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl


def calculate_contrast_ratio(lum1: float, lum2: float) -> float:
    """Calculate contrast ratio between two luminance values."""
    lighter = max(lum1, lum2)
    darker = min(lum1, lum2)
    return round((lighter + 0.05) / (darker + 0.05), 2)


class DocumentProcessingEngine:
    """
    Robust hybrid extraction engine for PDF and DOCX examination papers.
    Integrates:
    - Native digital text extraction
    - Scanned-page and rasterized PDF detection
    - High-resolution OCR with PyMuPDF's Tesseract engine
    - Embedded image extraction, deduplication, and classification
    - Equation and LaTeX extraction
    - Table structural matrix extraction
    - Question reconstruction and confidence scoring
    """

    @classmethod
    def process_file(
        cls,
        file_path: str,
        file_type: str,
        doc_id: Optional[Any] = None,
        force_ocr: bool = False
    ) -> Dict[str, Any]:
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: {file_path}")

        ext = file_type.lower().replace(".", "")
        if ext == "pdf":
            return cls._process_pdf(file_path, doc_id=doc_id, force_ocr=force_ocr)
        elif ext in ("docx", "doc"):
            return cls._process_docx(file_path)
        elif ext in ("txt", "text", "md"):
            return cls._process_txt(file_path)
        else:
            raise ValueError(f"Unsupported file type: {file_type}")

    @classmethod
    def _process_pdf(
        cls,
        file_path: str,
        doc_id: Optional[Any] = None,
        force_ocr: bool = False
    ) -> Dict[str, Any]:
        doc = pymupdf.open(file_path)
        total_pages = len(doc)
        document_key = str(doc_id or uuid.uuid4().hex[:8])

        scanned_pages_count = 0
        native_text_pages_count = 0
        ocr_applied = False

        pages_data: List[Dict[str, Any]] = []
        all_extracted_images: List[Dict[str, Any]] = []
        all_tables: List[Dict[str, Any]] = []
        headings_found: List[Dict[str, Any]] = []
        low_contrast_spans: List[Dict[str, Any]] = []

        seen_image_hashes: Dict[str, Dict[str, Any]] = {}
        white_luminance = 1.0

        for page_idx in range(total_pages):
            page = doc[page_idx]

            # 1. Render page preview image for side-by-side faculty review
            preview_url = ImageProcessor.render_page_preview(page, page_idx, document_key)

            # 2. Extract embedded images on this page
            page_images = ImageProcessor.extract_page_images(doc, page, page_idx, seen_image_hashes)
            all_extracted_images.extend(page_images)

            # 3. Extract tables using PyMuPDF native detection
            native_tables = TableExtractor.extract_native_tables(page, page_idx)
            all_tables.extend(native_tables)

            # 4. Native text and contrast analysis
            native_text = page.get_text("text") or ""

            page_dict = page.get_text("dict")
            for block in page_dict.get("blocks", []):
                if block.get("type") == 0:  # Text block
                    for line in block.get("lines", []):
                        for span in line.get("spans", []):
                            span_text = span.get("text", "").strip()
                            span_size = span.get("size", 10.0)
                            span_color_int = span.get("color", 0)

                            if not span_text:
                                continue

                            # Detect headings
                            if span_size >= 14.0:
                                headings_found.append({
                                    "page": page_idx + 1,
                                    "text": span_text[:60],
                                    "font_size": round(span_size, 1),
                                    "is_title": span_size >= 18.0
                                })

                            # Color contrast calculation (WCAG 2.2 AA)
                            r = (span_color_int >> 16) & 255
                            g = (span_color_int >> 8) & 255
                            b = span_color_int & 255
                            span_lum = calculate_luminance(r, g, b)
                            contrast_ratio = calculate_contrast_ratio(white_luminance, span_lum)
                            min_required = 3.0 if span_size >= 18.0 else 4.5
                            if contrast_ratio < min_required and span_lum > 0.4:
                                low_contrast_spans.append({
                                    "page": page_idx + 1,
                                    "text_sample": span_text[:50],
                                    "contrast_ratio": contrast_ratio,
                                    "required_ratio": min_required,
                                    "color_hex": f"#{r:02x}{g:02x}{b:02x}"
                                })

            # 5. Scanned Page Detection and OCR
            is_scanned, scan_reason = OCREngine.is_scanned_page(page, page_images)
            layout_text = OCREngine.extract_layout_aware_text(page)

            if is_scanned or force_ocr:
                if len(native_text.strip()) < 30:
                    ocr_res = OCREngine.ocr_pdf_page(page, dpi=200, full=True)
                    ocr_text = ocr_res.get("text", "")
                    combined_text = ocr_text
                    source_type = "scanned_ocr"
                else:
                    combined_text = layout_text
                    source_type = "hybrid"
                scanned_pages_count += 1
                ocr_applied = True

                # Check if OCR / layout text revealed any tables
                ocr_tables = TableExtractor.extract_tables_from_text_blocks(combined_text, page_idx + 1)
                all_tables.extend(ocr_tables)
            else:
                combined_text = layout_text if layout_text.strip() else native_text
                source_type = "native_text"
                native_text_pages_count += 1

            # Detect any pipe/matrix tables in the page text
            text_tables = TableExtractor.extract_tables_from_text_blocks(combined_text, page_idx + 1)
            for tt in text_tables:
                if not any(t.get("headers") == tt.get("headers") for t in all_tables):
                    all_tables.append(tt)

            pages_data.append({
                "page_number": page_idx + 1,
                "text": combined_text,
                "native_text": native_text,
                "source_type": source_type,
                "preview_url": preview_url,
                "is_scanned": is_scanned
            })

        doc.close()

        # 6. Reconstruct structured questions with document classification
        questions, exam_meta, instructions, headings = QuestionReconstructor.reconstruct_from_document(
            pages_data=pages_data,
            extracted_images=all_extracted_images,
            tables_found=all_tables
        )

        overall_conf = 0.92
        if questions:
            conf_sum = sum(q.get("extraction_confidence", 0.85) for q in questions)
            overall_conf = round(conf_sum / len(questions), 2)
        elif scanned_pages_count > 0:
            overall_conf = 0.50

        needs_verification = (
            len(questions) == 0 or
            any(q.get("requires_manual_verification", False) for q in questions) or
            scanned_pages_count > 0 or
            len(all_extracted_images) > 0
        )

        return {
            "file_type": "pdf",
            "total_pages": total_pages,
            "scanned_pages_count": scanned_pages_count,
            "native_text_pages_count": native_text_pages_count,
            "ocr_applied": ocr_applied,
            "total_images_found": len(all_extracted_images),
            "images_extracted_count": len(all_extracted_images),
            "tables_found": all_tables,
            "raw_text_length": sum(len(p["text"]) for p in pages_data),
            "headings_found": headings_found,
            "low_contrast_elements": low_contrast_spans,
            "questions": questions,
            "examination_metadata": exam_meta,
            "instructions": instructions,
            "structural_headings": headings,
            "page_previews": [p["preview_url"] for p in pages_data if p.get("preview_url")],
            "confidence_score": overall_conf,
            "requires_manual_verification": needs_verification,
            "verification_pending_count": sum(1 for q in questions if not q.get("is_verified", False))
        }

    @classmethod
    def _process_docx(cls, file_path: str) -> Dict[str, Any]:
        doc = docx.Document(file_path)
        full_text = ""
        tables_found = []
        headings_found = []

        for p in doc.paragraphs:
            text = p.text.strip()
            if text:
                full_text += text + "\n"
                style_name = (p.style.name or "").lower() if p.style else ""
                if "heading" in style_name or "title" in style_name:
                    headings_found.append({
                        "page": 1,
                        "text": text[:60],
                        "style": p.style.name,
                        "is_title": "title" in style_name or "heading 1" in style_name
                    })

        for table in doc.tables:
            table_dict = {"headers": [], "rows": [], "has_header_row": False, "page": 1}
            if len(table.rows) > 0:
                header_candidates = [cell.text.strip() for cell in table.rows[0].cells]
                is_numeric = any(re.match(r'^[\d\.\-\+\s]+(?:m/s|N|J|kg|cm|mm|%|\$)?$', str(h).strip()) for h in header_candidates if h)
                if not is_numeric and len(table.rows) > 1 and any(h for h in header_candidates):
                    table_dict["headers"] = header_candidates
                    table_dict["has_header_row"] = True
                    for row in table.rows[1:]:
                        table_dict["rows"].append([cell.text.strip() for cell in row.cells])
                else:
                    table_dict["headers"] = []
                    table_dict["has_header_row"] = False
                    for row in table.rows:
                        table_dict["rows"].append([cell.text.strip() for cell in row.cells])
            tables_found.append(table_dict)

        page_data = [{
            "page_number": 1,
            "text": full_text,
            "source_type": "native_text",
            "preview_url": ""
        }]
        questions, exam_meta, instructions, headings = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=tables_found
        )

        return {
            "file_type": "docx",
            "total_pages": 1,
            "scanned_pages_count": 0,
            "native_text_pages_count": 1,
            "ocr_applied": False,
            "total_images_found": len(doc.inline_shapes),
            "images_extracted_count": len(doc.inline_shapes),
            "tables_found": tables_found,
            "headings_found": headings_found,
            "raw_text_length": len(full_text),
            "questions": questions,
            "examination_metadata": exam_meta,
            "instructions": instructions,
            "structural_headings": headings,
            "page_previews": [],
            "confidence_score": 0.92 if questions else 0.50,
            "requires_manual_verification": len(questions) == 0 or len(doc.inline_shapes) > 0 or len(tables_found) > 0,
            "verification_pending_count": len(questions)
        }

    @classmethod
    def _process_txt(cls, file_path: str) -> Dict[str, Any]:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            full_text = f.read()

        headings_found = []
        for line in full_text.splitlines():
            line_s = line.strip()
            if line_s.startswith("# ") or (line_s.isupper() and 4 < len(line_s) < 50):
                headings_found.append({
                    "page": 1,
                    "text": line_s[:60],
                    "is_title": line_s.startswith("# ")
                })

        page_data = [{
            "page_number": 1,
            "text": full_text,
            "source_type": "native_text",
            "preview_url": ""
        }]
        questions, exam_meta, instructions, headings = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=[]
        )

        return {
            "file_type": "txt",
            "total_pages": 1,
            "scanned_pages_count": 0,
            "native_text_pages_count": 1,
            "ocr_applied": False,
            "total_images_found": 0,
            "images_extracted_count": 0,
            "tables_found": [],
            "headings_found": headings_found,
            "raw_text_length": len(full_text),
            "questions": questions,
            "examination_metadata": exam_meta,
            "instructions": instructions,
            "structural_headings": headings,
            "page_previews": [],
            "confidence_score": 0.90 if questions else 0.45,
            "requires_manual_verification": len(questions) == 0,
            "verification_pending_count": len(questions)
        }

    @classmethod
    def _segment_questions_from_text(
        cls,
        text: str,
        tables_found: List[Dict[str, Any]] = None,
        total_images: int = 0
    ) -> List[Dict[str, Any]]:
        """Legacy helper maintained for backward compatibility."""
        page_data = [{
            "page_number": 1,
            "text": text,
            "source_type": "native_text",
            "preview_url": ""
        }]
        qs, _, _, _ = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=tables_found or []
        )
        return qs
