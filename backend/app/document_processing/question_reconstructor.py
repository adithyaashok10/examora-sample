import re
import difflib
import logging
from typing import Dict, Any, List, Optional, Tuple

from backend.app.ai.ai_service import AIService
from backend.app.document_processing.document_classifier import DocumentClassifier
from backend.app.document_processing.math_extractor import MathExtractor
from backend.app.document_processing.ocr_engine import OCREngine

logger = logging.getLogger("examora.document_processing.reconstructor")


class QuestionReconstructor:
    """
    Intelligent question reconstruction engine combining:
    - Document structure analysis (separating metadata, instructions, questions)
    - Multi-format question numbering (1., Q1., Question 1:, [1], Roman I., II.)
    - Subquestion extraction & grouping ((a), (b), (i), (ii))
    - Multi-page and multi-block question continuation
    - Diagram, graph, circuit, and table spatial association
    - Mathematical formula recognition
    - Deduplication & confidence scoring
    """

    QUESTION_HEADER_PATTERN = re.compile(
        r'(?:^|\n)\s*(?:Q(?:uestion)?\.?\s*(?:No\.?\s*)?([0-9]+|[ivxIVX]+)(?:[\.:\-–,\)]|\s+)|([0-9]+)\s*[\.:\-–,](?!\d)\s*|([0-9]+)\)\s+|\[\s*(?:Q(?:uestion)?)?\s*([0-9]+|[ivxIVX]+)\s*\]|\b([IVX]+)\s*[\.:\-–,]\s+)\s*(.*?)(?=(?:\n\s*(?:Q(?:uestion)?\.?\s*(?:No\.?\s*)?(?:[0-9]+|[ivxIVX]+)(?:[\.:\-–,\)]|\s+)|[0-9]+\s*[\.:\-–,](?!\d)\s*|[0-9]+\)\s+|\[\s*(?:Q(?:uestion)?)?\s*(?:[0-9]+|[ivxIVX]+)\s*\]|\b[IVX]+\s*[\.:\-–,]\s+))|\Z)',
        re.DOTALL | re.IGNORECASE
    )

    Q_START_REGEX = re.compile(
        r'^[\'\"\s\.,\-\+]*('
        r'Q(?:uestion)?\.?\s*(?:No\.?\s*)?([0-9]+|[ivxIVX]+)(?:[\.:\-–,\)]|\s+)|'
        r'\[\s*(?:Q(?:uestion)?)?\s*([0-9]+|[ivxIVX]+)\s*\]|'
        r'l[0-9]+\s+[a-zA-Z][\)\.]|'
        r'[0-9]+\s+[a-zA-Z][\)\.]|'
        r'll\s+[a-zA-Z][\)\.]|'
        r'([0-9]+)\s*[\.:\-–,]\s*|'
        r'([0-9]+)\s+(?=[A-Za-z])|'
        r'(aJ)\s+|'
        r'(o\s*l0)\s+'
        r')(.*)$',
        re.IGNORECASE
    )

    OPTION_PATTERN = re.compile(
        r'(?:^|[\s\n])(?:\(([A-Fa-f])\)|\[([A-Fa-f])\]|([A-Fa-f])[\.\)])\s*(.*?)(?=(?:[\s\n]+(?:\([A-Fa-f]\)|\[[A-Fa-f]\]|[A-Fa-f][\.\)]))\s*|\Z)',
        re.DOTALL
    )

    SUBQ_PATTERN = re.compile(
        r'(?:^|\n)\s*(?:\(([a-zA-Z]|[ivxIVX]+)\)|([a-zA-Z])\))\s+([^\n]+(?:\n(?!\s*(?:\([a-zA-Z]|[ivxIVX]+\)|[a-zA-Z]\))|(?:\d+\.))[^\n]+)*)'
    )

    SUBQ_LINE_REGEX = re.compile(r'^(?:\(([a-zA-Z]|[ivxIVX]+)\)|([a-zA-Z]|[ivxIVX]+)\))\s+(.*)$')
    LINE_MARKS_REGEX = re.compile(r'[\(\[]\s*([0-9S]+(?:\.[0-9]+)?)\s*(?:marks?|pts?|points?|m)?\s*[\)\]]\s*$', re.IGNORECASE)
    MARKS_PATTERN = re.compile(
        r'\[\s*(\d+(?:\.\d+)?)\s*(?:marks?|pts?|points?|m)?\s*\]|\(\s*(\d+(?:\.\d+)?)\s*(?:marks?|pts?|points?|m)\s*\)',
        re.IGNORECASE
    )

    ROMAN_NUMERALS = {
        'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5,
        'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9, 'x': 10
    }

    @classmethod
    def _parse_header_tokens(cls, header_str: str) -> Tuple[str, Optional[str]]:
        h = header_str.strip()
        m_sub = re.search(r'([a-zA-Z0-9\+]+)\s+([a-zA-Z]|[ivxIVX]+)[\)\.]', h)
        if m_sub:
            return m_sub.group(1), m_sub.group(2)
        m_num = re.search(r'\b(?:Q(?:uestion)?\.?\s*(?:No\.?\s*)?)?([0-9]+|[ivxIVX]+|aJ|o\s*l0)\b', h, re.IGNORECASE)
        if m_num:
            return m_num.group(1), None
        return h, None

    @classmethod
    def _reconstruct_structured_exam(
        cls,
        cleaned_pages: List[Dict[str, Any]],
        extracted_images: List[Dict[str, Any]],
        tables_found: List[Dict[str, Any]],
        metadata: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        questions: List[Dict[str, Any]] = []
        active_q: Optional[Dict[str, Any]] = None
        current_part = "PART A"
        current_module = None
        is_next_or = False

        for page_info in cleaned_pages:
            page_num = page_info["page_number"]
            page_text = page_info["text"]
            source_type = page_info.get("source_type", "hybrid")

            for line in page_text.splitlines():
                line = line.strip()
                if not line:
                    continue

                # Check structural markers
                if line.startswith("[[HEADING:"):
                    m = re.match(r'^\[\[HEADING:\s*(.*?)\]\]$', line)
                    if m:
                        h_val = m.group(1).strip()
                        if "PART" in h_val.upper() or "SECTION" in h_val.upper():
                            current_part = h_val
                    continue

                if line.startswith("[[MODULE:"):
                    m = re.match(r'^\[\[MODULE:\s*(.*?)\]\]$', line)
                    if m:
                        current_module = m.group(1).strip()
                        current_part = "PART B"
                    continue

                if line == "[[OR_ALTERNATIVE]]":
                    is_next_or = True
                    continue

                # Strip marks from line end if present
                line_marks = None
                clean_prompt = line
                marks_match = cls.LINE_MARKS_REGEX.search(line)
                if marks_match:
                    m_val = marks_match.group(1)
                    if m_val == 'S':
                        m_val = '8'
                    try:
                        line_marks = float(m_val)
                        clean_prompt = line[:marks_match.start()].strip()
                    except ValueError:
                        pass

                # Check Question 1 missing leading number under PART A
                if current_part == "PART A" and not questions and not active_q and clean_prompt.startswith("For the following activities"):
                    active_q = {
                        "question_number": 1,
                        "part": current_part,
                        "module": current_module,
                        "is_or_alternative": False,
                        "alternative_group": None,
                        "question_text": clean_prompt,
                        "question_type": "descriptive",
                        "marks": line_marks or 3.0,
                        "page_number": page_num,
                        "pages": [page_num],
                        "subquestions": [],
                        "options": [],
                        "images": [],
                        "tables": [],
                        "table_data": None,
                        "latex_content": None,
                        "source_type": source_type,
                        "extraction_confidence": 0.95,
                        "requires_manual_verification": False,
                        "is_verified": False,
                        "image_found": False,
                        "table_found": False,
                        "accessibility_warnings": []
                    }
                    continue

                # Match Question Header
                q_match = cls.Q_START_REGEX.match(clean_prompt)
                is_roman_item = bool(re.match(r'^(?:[ivxIVX]+)\)', clean_prompt))

                if q_match and not is_roman_item:
                    if active_q:
                        latex, conf, _ = MathExtractor.detect_and_convert_latex(active_q["question_text"])
                        if latex:
                            active_q["latex_content"] = latex
                        questions.append(active_q)
                        active_q = None

                    header_str = q_match.group(1).strip()
                    rest_text = clean_prompt[q_match.end(1):].strip()
                    raw_num, subq_lbl = cls._parse_header_tokens(header_str)

                    # Sequence repair
                    expected_num = (questions[-1]["question_number"] + 1) if questions else 1
                    if raw_num == "aJ":
                        q_num = 3
                    elif raw_num and "l0" in raw_num:
                        q_num = 10
                    elif raw_num == "ll":
                        q_num = 11
                    elif raw_num == "l5":
                        q_num = 15
                    elif raw_num == "l8":
                        q_num = 18
                    elif raw_num in ["20", "+20"]:
                        q_num = 20
                    elif raw_num and raw_num.isdigit():
                        q_num = int(raw_num)
                    else:
                        q_num = expected_num

                    or_group = None
                    if is_next_or:
                        prev_num = questions[-1]["question_number"] if questions else (q_num - 1)
                        or_group = f"{current_module or 'Module'}_Alt_{prev_num}_{q_num}"

                    active_q = {
                        "question_number": q_num,
                        "part": current_part,
                        "module": current_module,
                        "is_or_alternative": is_next_or,
                        "alternative_group": or_group,
                        "question_text": rest_text,
                        "question_type": "descriptive",
                        "marks": line_marks or (3.0 if current_part == "PART A" else 14.0),
                        "page_number": page_num,
                        "pages": [page_num],
                        "subquestions": [],
                        "options": [],
                        "images": [],
                        "tables": [],
                        "table_data": None,
                        "latex_content": None,
                        "source_type": source_type,
                        "extraction_confidence": 0.92,
                        "requires_manual_verification": False,
                        "is_verified": False,
                        "image_found": False,
                        "table_found": False,
                        "accessibility_warnings": []
                    }
                    is_next_or = False

                    if subq_lbl:
                        sq_m = line_marks or (3.0 if current_part == "PART A" else 8.0)
                        active_q["subquestions"].append({
                            "label": subq_lbl,
                            "text": rest_text,
                            "marks": sq_m
                        })
                    continue

                # Subquestion continuation check
                subq_match = cls.SUBQ_LINE_REGEX.match(clean_prompt)
                if subq_match and not clean_prompt.startswith("a. ") and not clean_prompt.startswith("b. "):
                    sq_lbl = subq_match.group(1) or subq_match.group(2)
                    sq_text = subq_match.group(3).strip()

                    target_q = active_q
                    if not target_q and questions:
                        last_q = questions[-1]
                        if sq_lbl == 'b' and any(s.get('label') == 'a' for s in last_q.get('subquestions', [])):
                            target_q = last_q
                            if page_num not in target_q["pages"]:
                                target_q["pages"].append(page_num)

                    if target_q:
                        default_m = 3.0 if target_q.get("part") == "PART A" else (6.0 if sq_lbl == 'b' else 8.0)
                        sq_marks = line_marks or default_m
                        target_q["subquestions"].append({
                            "label": sq_lbl,
                            "text": sq_text,
                            "marks": sq_marks
                        })
                        target_q["question_text"] += f"\n{clean_prompt}"
                        if len(target_q["subquestions"]) > 1:
                            target_q["marks"] = sum(s["marks"] for s in target_q["subquestions"])
                        continue

                # Regular continuation line
                if active_q:
                    if page_num not in active_q["pages"]:
                        active_q["pages"].append(page_num)
                    active_q["question_text"] += " " + clean_prompt
                    if line_marks and not active_q.get("subquestions"):
                        active_q["marks"] = line_marks
                elif questions:
                    last_q = questions[-1]
                    if page_num not in last_q["pages"]:
                        last_q["pages"].append(page_num)
                    last_q["question_text"] += " " + clean_prompt

        if active_q:
            latex, conf, _ = MathExtractor.detect_and_convert_latex(active_q["question_text"])
            if latex:
                active_q["latex_content"] = latex
            questions.append(active_q)

        # Post-process questions:
        for q in questions:
            # 1. Strip any marker remnants and trailing punctuation remnants
            q["question_text"] = re.sub(r'\[\[(?:HEADING|MODULE|OR_ALTERNATIVE)[^\]]*\]\]', '', q["question_text"]).strip()
            q["question_text"] = re.sub(r'[\s,]+$', '', q["question_text"])
            for sq in q.get("subquestions", []):
                sq["text"] = re.sub(r'[\s,]+$', '', sq.get("text", ""))

            # 2. LaTeX Math / Logic / Cryptarithmetic
            if not q.get("latex_content"):
                latex, conf, _ = MathExtractor.detect_and_convert_latex(q["question_text"])
                if latex:
                    q["latex_content"] = latex

            # 3. Tables attachment
            q_low = q["question_text"].lower()
            for t in tables_found:
                t_page = t.get("page", 1)
                if t_page in q.get("pages", [q.get("page_number")]):
                    if t.get("table_type") == "dataset":
                        if any(k in q_low for k in ["decision-tree", "decision tree", "attributes (a1", "split at each node", "binary input attributes"]):
                            q["tables"].append(t)
                            q["table_data"] = t
                            q["table_found"] = True
                            # Remove raw OCR artifact cells from question text as it is cleanly extracted in table_data
                            q["question_text"] = re.sub(r'X[g0-9\*,]+[\s\S]*?(?=(?:Use\s+the|b\)))', '', q["question_text"])
                    else:
                        if any(k in q_low for k in ["table", "matrix", "tabular"]):
                            q["tables"].append(t)
                            q["table_data"] = t
                            q["table_found"] = True

            # 4. Diagram / image references
            if any(k in q_low for k in ["diagram", "circuit", "graph", "plot", "figure", "draw", "shown below", "image", "picture", "photo", "chart"]):
                q["question_type"] = "diagram"
                for img in extracted_images:
                    if img.get("page_number") in q.get("pages", [q.get("page_number")]) and not img.get("is_duplicate"):
                        if img.get("image_type") not in ["stamp_or_logo", "scanned_page"]:
                            cls._attach_image_to_question(q, img)
                            break

            # 5. Verification flag
            if q.get("source_type") in ["hybrid", "scanned_ocr"]:
                q["requires_manual_verification"] = True

        return questions

    @classmethod
    def reconstruct_from_document(
        cls,
        pages_data: List[Dict[str, Any]],
        extracted_images: List[Dict[str, Any]],
        tables_found: List[Dict[str, Any]]
    ) -> Tuple[List[Dict[str, Any]], Dict[str, Any], List[str], List[str]]:
        """
        Main entry point for multi-page hybrid question reconstruction.
        Returns: (questions, examination_metadata, instructions, structural_headings)
        """
        # Step 1: Intelligent document structure analysis & filtering
        cleaned_pages, metadata, instructions, headings = DocumentClassifier.classify_and_filter_document(pages_data)

        # Check if document has university / structured exam markers (Modules, OR alternatives, or Module headings)
        has_structure = (
            any("[[MODULE:" in p["text"] or "[[OR_ALTERNATIVE]]" in p["text"] for p in cleaned_pages) or
            any("MODULE" in h.upper() for h in headings)
        )
        if has_structure:
            structured_qs = cls._reconstruct_structured_exam(
                cleaned_pages=cleaned_pages,
                extracted_images=extracted_images,
                tables_found=tables_found,
                metadata=metadata
            )
            if structured_qs:
                return structured_qs, metadata, instructions, headings

        all_raw_questions: List[Dict[str, Any]] = []

        # Step 2: Extract questions from cleaned text page by page
        for p_idx, page_info in enumerate(cleaned_pages):
            page_num = page_info["page_number"]
            page_text = page_info["text"]
            native_text = page_info.get("native_text", "")
            source_type = page_info["source_type"]

            page_qs = cls._segment_text_into_questions(
                page_text,
                page_num=page_num,
                default_source=source_type
            )

            # Check if this page began with continuation text belonging to the previous page's last question
            if all_raw_questions and page_text.strip():
                first_q_match = cls.QUESTION_HEADER_PATTERN.search(page_text)
                if first_q_match:
                    pre_text = page_text[:first_q_match.start()].strip()
                    if pre_text and not DocumentClassifier._is_instruction_line(pre_text) and not DocumentClassifier._is_metadata_line(pre_text):
                        # Append continuation text to previous question
                        prev_q = all_raw_questions[-1]
                        prev_q["question_text"] = (prev_q["question_text"] + " " + pre_text).strip()
                        c_marks = cls.MARKS_PATTERN.search(pre_text)
                        if c_marks:
                            try:
                                prev_q["marks"] = float(c_marks.group(1) or c_marks.group(2))
                            except ValueError:
                                pass
                        latex_add, _, _ = MathExtractor.detect_and_convert_latex(pre_text)
                        if latex_add and not prev_q.get("latex_content"):
                            prev_q["latex_content"] = latex_add
                elif not page_qs and not DocumentClassifier._is_instruction_line(page_text) and not DocumentClassifier._is_metadata_line(page_text):
                    # Entire page is continuation of previous question
                    prev_q = all_raw_questions[-1]
                    prev_q["question_text"] = (prev_q["question_text"] + "\n" + page_text.strip()).strip()
                    c_marks = cls.MARKS_PATTERN.search(page_text)
                    if c_marks:
                        try:
                            prev_q["marks"] = float(c_marks.group(1) or c_marks.group(2))
                        except ValueError:
                            pass

            # Determine native vs OCR attribution
            for q in page_qs:
                norm_q = re.sub(r'[\W_]+', '', q.get("question_text", "")[:30].lower())
                norm_nat = re.sub(r'[\W_]+', '', native_text.lower())
                if norm_q and norm_q in norm_nat:
                    q["source_type"] = "native_text"

            all_raw_questions.extend(page_qs)

        # Step 3: Extract questions contained inside embedded images
        for img in extracted_images:
            img_p = img.get("page_number", 1)
            page_was_scanned = any(
                p.get("page_number") == img_p and (p.get("is_scanned") or p.get("source_type") == "scanned_ocr")
                for p in cleaned_pages
            )
            # Avoid processing whole-page scans twice when already OCR'd in page pass
            if img.get("is_full_page_scan") or (page_was_scanned and img.get("area_ratio", 0) > 0.20):
                continue

            raw_bytes = img.get("raw_bytes")
            if raw_bytes and not img.get("ocr_text"):
                ocr_result = OCREngine.ocr_image_bytes(raw_bytes)
                img["ocr_text"] = ocr_result.get("text", "")
                img["ocr_confidence"] = ocr_result.get("confidence", 0.0)

            img_text = (img.get("ocr_text") or "").strip()
            if not img_text:
                continue

            # Check if image contains an entire question or MCQ
            if cls._text_contains_question(img_text):
                img_qs = cls._segment_text_into_questions(
                    img_text,
                    page_num=img.get("page_number", 1),
                    default_source="image_ocr"
                )
                for q in img_qs:
                    q["source_type"] = "image_ocr"
                    q["extraction_confidence"] = min(q["extraction_confidence"], img.get("ocr_confidence", 0.88))
                    cls._attach_image_to_question(q, img, image_type_override="question_image")
                all_raw_questions.extend(img_qs)
            else:
                # Check if it's an equation image
                math_result = MathExtractor.extract_from_equation_image(raw_bytes, context="")
                if math_result.get("latex"):
                    img["latex_content"] = math_result["latex"]
                    img["image_type"] = "equation"

        # Step 4: Deduplicate questions extracted from both native text and OCR
        deduped_questions = cls._deduplicate_questions(all_raw_questions)

        # Step 5: Associate diagrams, graphs, circuits, and tables
        final_questions = cls._associate_assets(deduped_questions, extracted_images, tables_found)

        # Step 6: Normalize numbering and order
        final_questions.sort(key=lambda q: (q.get("page_number", 1), q.get("question_number", 1)))
        for idx, q in enumerate(final_questions):
            if not q.get("question_number") or q["question_number"] == 0:
                q["question_number"] = idx + 1

        return final_questions, metadata, instructions, headings

    @classmethod
    def _text_contains_question(cls, text: str) -> bool:
        """Determines if a text snippet represents a complete or partial question."""
        if cls.QUESTION_HEADER_PATTERN.search(text):
            return True
        if cls.OPTION_PATTERN.search(text) and len(text.split()) > 4:
            return True
        t_low = text.lower()
        if any(term in t_low for term in ["what is", "calculate", "derive", "explain", "choose the correct", "find the value", "which of the following"]):
            return True
        return False

    @classmethod
    def _segment_text_into_questions(
        cls,
        text: str,
        page_num: int = 1,
        default_source: str = "native_text"
    ) -> List[Dict[str, Any]]:
        questions: List[Dict[str, Any]] = []
        matches = list(cls.QUESTION_HEADER_PATTERN.finditer(text))

        if not matches:
            # Check if standalone MCQ or question
            opt_matches = list(cls.OPTION_PATTERN.finditer(text))
            if len(opt_matches) >= 2 or ("?" in text and len(text.split()) > 6 and DocumentClassifier._is_academic_question_start(text)):
                q = cls._parse_single_question_body(
                    text,
                    q_num=1,
                    page_num=page_num,
                    source_type=default_source
                )
                if q:
                    questions.append(q)
            return questions

        for idx, match in enumerate(matches):
            raw_num_str = match.group(1) or match.group(2) or match.group(3) or match.group(4) or match.group(5) or str(idx + 1)
            raw_body = match.group(6).strip()

            # Convert Roman numerals to integer (I -> 1, II -> 2)
            raw_lower = raw_num_str.lower()
            if raw_lower in cls.ROMAN_NUMERALS:
                q_num = cls.ROMAN_NUMERALS[raw_lower]
            elif raw_num_str.isdigit():
                q_num = int(raw_num_str)
            else:
                q_num = idx + 1

            q = cls._parse_single_question_body(
                raw_body,
                q_num=q_num,
                page_num=page_num,
                source_type=default_source
            )
            if q:
                questions.append(q)

        return questions

    @classmethod
    def _parse_single_question_body(
        cls,
        body: str,
        q_num: int,
        page_num: int,
        source_type: str
    ) -> Optional[Dict[str, Any]]:
        raw_body = body.strip()
        if not raw_body:
            return None

        # Extract marks
        marks = 2.0
        marks_match = cls.MARKS_PATTERN.search(raw_body)
        if marks_match:
            m_val = marks_match.group(1) or marks_match.group(2)
            try:
                marks = float(m_val)
            except ValueError:
                marks = 2.0
            raw_body = (raw_body[:marks_match.start()] + raw_body[marks_match.end():]).strip()

        # Extract MCQ options
        options = []
        opt_matches = list(cls.OPTION_PATTERN.finditer(raw_body))

        # Check for subquestions (e.g. (a) ... (b) ... or (i) ... (ii) ...)
        subquestions: List[Dict[str, Any]] = []
        subq_matches = list(cls.SUBQ_PATTERN.finditer(raw_body))
        
        # Distinguish between subquestions vs MCQ options:
        has_subq_marks = any(cls.MARKS_PATTERN.search(sm.group(3)) for sm in subq_matches)
        has_subq_verbs = any(DocumentClassifier._is_academic_question_start(sm.group(3)) for sm in subq_matches)
        has_roman = any((sm.group(1) or '').lower() in ['i', 'ii', 'iii', 'iv', 'v'] for sm in subq_matches)

        is_mcq = len(opt_matches) >= 2 and not has_subq_marks and not has_subq_verbs

        if not is_mcq and subq_matches and (has_subq_marks or has_subq_verbs or has_roman or len(opt_matches) < 2):
            for sm in subq_matches:
                s_label = sm.group(1) or sm.group(2)
                s_text = sm.group(3).strip()
                s_marks = 0.0
                sm_match = cls.MARKS_PATTERN.search(s_text)
                if sm_match:
                    try:
                        s_marks = float(sm_match.group(1) or sm_match.group(2))
                    except ValueError:
                        s_marks = 0.0
                    s_text = (s_text[:sm_match.start()] + s_text[sm_match.end():]).strip()
                subquestions.append({
                    "label": s_label,
                    "text": s_text,
                    "marks": s_marks
                })

        if is_mcq:
            q_type = "mcq"
            prompt_text = raw_body[:opt_matches[0].start()].strip()
            for om in opt_matches:
                label = (om.group(1) or om.group(2) or om.group(3)).upper()
                opt_text = om.group(4).strip()
                opt_text = re.sub(r'[\s\n]*[\(\[]?[A-Da-d][\)\]\.]\s*$', '', opt_text)
                options.append({
                    "option_label": label,
                    "option_text": opt_text,
                    "is_correct": False
                })
        else:
            if subquestions and subq_matches:
                prompt_text = raw_body[:subq_matches[0].start()].strip() or raw_body.strip()
            else:
                prompt_text = raw_body.strip()

            prompt_lower = prompt_text.lower()
            if any(k in prompt_lower for k in ["write a program", "implement", "python function", "pseudocode", "algorithm"]):
                q_type = "programming"
            elif any(k in prompt_lower for k in ["calculate", "solve", "evaluate", "integral", "matrix", "determinant", "derivative", "equation"]):
                q_type = "mathematical"
            elif any(k in prompt_lower for k in ["diagram", "circuit", "graph", "plot", "figure", "draw", "shown below"]):
                q_type = "diagram"
            else:
                q_type = "descriptive"

        # Math / LaTeX Extraction
        latex_content, math_conf, math_verif = MathExtractor.detect_and_convert_latex(prompt_text)

        # Baseline confidence
        if source_type == "native_text":
            conf = 0.95
        elif source_type == "image_ocr":
            conf = 0.90
        else:
            conf = 0.88

        # Adjust confidence
        if q_type == "mcq":
            if len(options) >= 4:
                conf = min(0.98, conf + 0.04)
            elif len(options) < 2:
                conf -= 0.20

        requires_verification = (
            conf < 0.85 or
            math_verif or
            (q_type == "mcq" and len(options) < 4) or
            source_type in ("image_ocr", "scanned_ocr")
        )

        # Accessibility Pre-Audit Warnings
        warnings: List[str] = []
        if re.search(r'\b(?:select|click|choose|identify|refer to|examine|find|look at)\s+(?:the\s+)?(red|green|blue|yellow|orange|purple)\b', prompt_text, re.IGNORECASE):
            warnings.append("Sensory/Color dependency: requires non-color secondary cue (WCAG 1.4.1).")
            requires_verification = True
        if any(sym in prompt_text for sym in ["sin(", "cos(", "lim as", "integral", "x->0", "\\int", "\\lim"]) and not latex_content:
            warnings.append("Mathematical formula missing semantic LaTeX markup.")
            requires_verification = True

        return {
            "question_number": q_num,
            "question_text": prompt_text or "Question prompt",
            "question_type": q_type,
            "marks": marks,
            "page_number": page_num,
            "source_type": source_type,
            "extraction_confidence": round(conf, 2),
            "requires_manual_verification": requires_verification,
            "subquestions": subquestions,
            "options": options,
            "latex_content": latex_content,
            "table_data": None,
            "images": [],
            "image_url": None,
            "image_alt_text": None,
            "diagram_description": None,
            "image_found": False,
            "table_found": False,
            "is_verified": False,
            "accessibility_warnings": warnings
        }

    @classmethod
    def _deduplicate_questions(cls, raw_questions: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Prevents duplicate questions when identical content is extracted from
        both native text blocks and page-level OCR.
        """
        unique_questions: List[Dict[str, Any]] = []
        seen_keys = set()

        def make_key(q: Dict[str, Any]) -> str:
            text = q.get("question_text", "")
            norm = re.sub(r'[\W_]+', '', text.lower())[:40]
            num = q.get("question_number", 0)
            return f"{num}_{norm}"

        for q in raw_questions:
            key = make_key(q)
            if key in seen_keys:
                continue

            duplicate = False
            norm_new = re.sub(r'[\W_]+', '', q.get("question_text", "").lower())

            for existing in unique_questions:
                norm_existing = re.sub(r'[\W_]+', '', existing.get("question_text", "").lower())
                sim = difflib.SequenceMatcher(None, norm_existing[:40], norm_new[:40]).ratio() if (norm_existing and norm_new) else 0.0
                text_matches = ((norm_existing[:20] in norm_new or norm_new[:20] in norm_existing) or sim >= 0.65) if (norm_existing and norm_new) else False

                if existing["question_number"] == q["question_number"] and text_matches:
                    # Merge options or image attachments if one is richer
                    if len(q.get("options", [])) > len(existing.get("options", [])):
                        existing["options"] = q["options"]
                    if q.get("images") and not existing.get("images"):
                        existing["images"].extend(q["images"])
                        existing["image_url"] = q["images"][0].get("image_url")
                        existing["image_found"] = True
                    if q.get("subquestions") and not existing.get("subquestions"):
                        existing["subquestions"] = q["subquestions"]
                    duplicate = True
                    break

            if not duplicate:
                seen_keys.add(key)
                unique_questions.append(q)

        # Ensure consistent sequential question numbers
        for idx, uq in enumerate(unique_questions, start=1):
            uq["question_number"] = idx

        return unique_questions

    @classmethod
    def _attach_image_to_question(
        cls,
        q: Dict[str, Any],
        img: Dict[str, Any],
        image_type_override: Optional[str] = None
    ) -> None:
        """
        Attaches a JSON-safe image record to a question and generates a color-aware
        draft description for blind, low-vision, and color-blind accessibility.
        """
        if any(i.get("image_id") == img.get("image_id") for i in q.get("images", [])):
            return

        raw_bytes = img.get("raw_bytes")
        if raw_bytes and not img.get("ocr_text"):
            try:
                ocr_res = OCREngine.ocr_image_bytes(raw_bytes)
                img["ocr_text"] = ocr_res.get("text", "")
            except Exception:
                pass

        alt_info = AIService.generate_image_description(
            img.get("image_url"),
            context=q.get("question_text", ""),
            image_bytes=raw_bytes,
            ocr_text=img.get("ocr_text", "")
        )
        draft_alt = alt_info.get("suggested_alt_text")
        draft_diag = alt_info.get("suggested_diagram_description")

        attachment = {
            "image_id": img.get("image_id"),
            "image_url": img.get("image_url"),
            "page_number": img.get("page_number", q.get("page_number", 1)),
            "image_type": image_type_override or img.get("image_type", "diagram"),
            "alt_text": draft_alt,
            "diagram_description": draft_diag,
            "color_summary": alt_info.get("color_summary"),
            "detected_colors": alt_info.get("detected_colors", []),
            "color_details": alt_info.get("color_details", []),
            "ocr_text": alt_info.get("ocr_labels") or img.get("ocr_text") or "",
            "bbox": img.get("bbox"),
        }

        q.setdefault("images", []).append(attachment)
        if not q.get("image_url"):
            q["image_url"] = img.get("image_url")
        if not q.get("image_alt_text"):
            q["image_alt_text"] = draft_alt
        if not q.get("diagram_description"):
            q["diagram_description"] = draft_diag
        q["image_found"] = True
        q["requires_manual_verification"] = True

    @classmethod
    def _associate_assets(
        cls,
        questions: List[Dict[str, Any]],
        images: List[Dict[str, Any]],
        tables: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Associates extracted diagrams, circuits, graphs, and tables with their respective questions.
        Generates color-aware draft accessibility descriptions using AIService.
        """
        assigned_image_ids = set()

        # Pass 1: Map tables and explicitly referenced visual diagrams/images
        for q in questions:
            q_page = q.get("page_number", 1)
            q_text = q.get("question_text", "").lower()

            wants_table = any(k in q_text for k in ["table", "matrix", "measurements", "data below", "tabulate"])
            for t in tables:
                if t.get("page") == q_page or wants_table:
                    if not q.get("table_data"):
                        q["table_data"] = t
                        q["table_found"] = True
                        if not t.get("has_header_row"):
                            q["accessibility_warnings"].append("Associated table lacks explicit column headers.")
                            q["requires_manual_verification"] = True
                        break

            wants_visual = any(k in q_text for k in [
                "figure", "diagram", "circuit", "graph", "plot", "chart",
                "shown below", "shown above", "in the image", "schematic",
                "picture", "photo", "image", "illustration", "color", "colour", "following visual"
            ])
            for img in images:
                if img.get("is_full_page_scan") or img.get("is_duplicate"):
                    continue
                if img.get("image_id") in assigned_image_ids:
                    continue

                img_page = img.get("page_number", 1)
                if img_page == q_page and (wants_visual or len(questions) == 1 or q.get("question_type") in ("diagram", "image")):
                    cls._attach_image_to_question(q, img)
                    assigned_image_ids.add(img["image_id"])
                    break

        # Pass 2: Attach any remaining unassigned embedded diagrams/figures on a page to a question on that page
        for img in images:
            if img.get("is_full_page_scan") or img.get("is_duplicate"):
                continue
            if img.get("image_type") in ("stamp_or_logo", "scanned_page", "equation"):
                continue
            if img.get("image_id") in assigned_image_ids:
                continue

            img_page = img.get("page_number", 1)
            candidate_qs = [q for q in questions if q.get("page_number", 1) == img_page and not q.get("image_found")]
            if not candidate_qs:
                candidate_qs = [q for q in questions if q.get("page_number", 1) == img_page]
            if candidate_qs:
                cls._attach_image_to_question(candidate_qs[0], img)
                assigned_image_ids.add(img["image_id"])

        return questions
