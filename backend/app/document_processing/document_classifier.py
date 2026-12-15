import re
import logging
from typing import Dict, Any, List, Tuple, Set, Optional

logger = logging.getLogger("examora.document_processing.classifier")


class DocumentClassifier:
    """
    Intelligent document structure analyzer and content classifier for examination papers.
    Categorizes content into:
      Category A: Examination metadata (University, course, date, register no, headers/footers)
      Category B: General & section instructions (Answering rules, choice instructions, calculator rules)
      Category C: Actual examination questions (Main questions, subquestions, MCQs, equations, diagrams)
    """

    FOOTER_PATTERNS = [
        re.compile(r'^(?:page\s+\d+(?:\s*(?:of|/|-)\s*\d+)?|\bpage\s*[-–]\s*\d+\b|\b[-–]\s*\d+\s*[-–]\b|\[\s*page\s*\d+\s*\]|\(\s*\d+\s*\))$', re.IGNORECASE),
        re.compile(r'^(?:please\s+turn\s+over|p\.?\s*t\.?\s*o\.?|turn\s+over|contd\.?\.\.?|continued(?:\s+on\s+next\s+page)?)$', re.IGNORECASE),
        re.compile(r'^(?:copyright\s*(?:©|\(c\))?.*|all\s+rights\s+reserved.*)$', re.IGNORECASE),
    ]

    METADATA_PATTERNS = [
        re.compile(r'\b(?:university|college|institute\s+of\s+technology|polytechnic|academy|department\s+of|faculty\s+of|school\s+of)\b', re.IGNORECASE),
        re.compile(r'\b(?:end\s+semester|midterm|mid\s+term|final\s+examination|semester\s+[ivx\d]+|continuous\s+assessment|assessment\s+test|cat\s*[-–]?\s*\d+|model\s+exam(?:ination)?)\b', re.IGNORECASE),
        re.compile(r'\b(?:reg(?:ister)?\.?\s*no\.?|roll\s*no\.?|enrollment\s*no\.?|student\s*id|candidate\s*code)\s*[:\[\(_]', re.IGNORECASE),
        re.compile(r'\b(?:course\s*code|sub(?:ject)?\s*code|course\s*(?:title|name)|subject\s*(?:name|title))\s*[:\-]', re.IGNORECASE),
        re.compile(r'\b(?:time|duration)\s*[:\-]\s*\d+(?:\.\d+)?\s*(?:hours?|hrs?|minutes?|mins?)\b', re.IGNORECASE),
        re.compile(r'\b(?:max(?:imum)?\s*marks|total\s*marks)\s*[:\-]\s*\d+\b', re.IGNORECASE),
        re.compile(r'\bDate\s*[:\-]\s*(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\w+\s+\d{1,2},?\s*\d{4})\b', re.IGNORECASE),
        re.compile(r'\b(?:academic\s*year|session)\s*[:\-]?\s*\d{4}\s*[-–]\s*(?:\d{2,4})\b', re.IGNORECASE),
        re.compile(r'\b(?:branch|degree)\s*[:\-]\s*(?:b\.?e\.?|b\.?tech|m\.?tech|m\.?e\.?|b\.?sc|m\.?sc|bca|mca)\b', re.IGNORECASE),
    ]

    INSTRUCTION_KEYWORDS = [
        re.compile(r'\banswer\s+(?:all|any\s+\w+|the\s+following|either|five|six|three|four|both)\b', re.IGNORECASE),
        re.compile(r'\b(?:all\s+questions?|each\s+question)\s+carr(?:ies|y)\s+(?:equal|\d+)\s+marks?\b', re.IGNORECASE),
        re.compile(r'\b(?:scientific\s+calculators?|programmable\s+calculators?|electronic\s+gadgets?)\b', re.IGNORECASE),
        re.compile(r'\bdraw\s+neat\s+diagrams?\b', re.IGNORECASE),
        re.compile(r'\bassume\s+suitable\s+data\b', re.IGNORECASE),
        re.compile(r'\b(?:graph\s+sheets?|steam\s+tables?|normal\s+distribution\s+tables?)\b', re.IGNORECASE),
        re.compile(r'\bwrite\s+(?:your\s+)?(?:register|roll)\s+number\b', re.IGNORECASE),
        re.compile(r'\binstructions?\s+(?:to\s+candidates?|for\s+candidates?)\b', re.IGNORECASE),
        re.compile(r'\bgeneral\s+instructions?\b', re.IGNORECASE),
        re.compile(r'\bpart\s*[-–]?\s*[a-z0-9]+\s+carr(?:ies|y)\s+\d+\s+marks?\b', re.IGNORECASE),
    ]

    SECTION_HEADER_PATTERN = re.compile(
        r'^(?:PART|SECTION|GROUP)\s*[-–:]?\s*([A-Z0-9]+)(?:\s*[-–:]\s*([^\n]+))?$',
        re.IGNORECASE
    )

    ACADEMIC_QUESTION_VERBS = {
        'what', 'why', 'how', 'when', 'where', 'which', 'who', 'explain', 'calculate',
        'define', 'describe', 'derive', 'evaluate', 'solve', 'find', 'determine',
        'discuss', 'compare', 'differentiate', 'distinguish', 'identify', 'prove',
        'show', 'state', 'write', 'implement', 'construct', 'analyze', 'design',
        'list', 'give', 'illustrate', 'compute', 'simplify', 'consider', 'outline',
        'verify', 'draw', 'sketch', 'formulate', 'examine', 'summarize'
    }

    @classmethod
    def classify_and_filter_document(
        cls,
        pages_data: List[Dict[str, Any]]
    ) -> Tuple[List[Dict[str, Any]], Dict[str, Any], List[str], List[str]]:
        """
        Main analysis pipeline:
        1. Identifies repeated headers & footers across pages.
        2. Categorizes metadata (University, course, date, code).
        3. Identifies general and section instructions.
        4. Identifies structural section headings (e.g. PART A).
        5. Returns cleaned pages data containing ONLY actual question candidate text.
        """
        total_pages = len(pages_data)
        repeated_lines = cls._detect_repeated_page_banners(pages_data) if total_pages > 1 else set()

        extracted_metadata: Dict[str, Any] = {}
        extracted_instructions: List[str] = []
        structural_headings: List[str] = []

        cleaned_pages: List[Dict[str, Any]] = []

        for p_idx, page in enumerate(pages_data):
            raw_text = page.get("text", "")
            lines = [l.strip() for l in raw_text.splitlines() if l.strip()]

            cleaned_lines: List[str] = []
            in_instruction_block = False
            question_started_on_page = False
            total_lines = len(lines)

            for l_idx, line in enumerate(lines):
                norm_line = re.sub(r'[\W_]+', '', line.lower())

                # 0. Check watermarks, stamps, tracking codes, and scanner noise
                if cls._is_watermark_or_stamp(line):
                    continue

                # 1. Check repeated headers/footers
                if norm_line in repeated_lines:
                    if cls._is_metadata_line(line):
                        cls._record_metadata(line, extracted_metadata)
                    continue

                # 2. Check explicit footer formats (Page 1 of 4, Copyright, PTO, bare numbers at bottom)
                if cls._is_footer_line(line, l_idx, total_lines):
                    continue

                # 3. Check Module headings (e.g. "Module I", "Module ll")
                mod_match = re.search(r'\b(?:Module)\s*([a-zA-Z0-9]+)', line, re.I)
                if mod_match:
                    raw_mod = mod_match.group(1).lower().strip()
                    if raw_mod in ['i', 'l', '1']: norm_mod = 'I'
                    elif raw_mod in ['ii', 'll', '2']: norm_mod = 'II'
                    elif raw_mod in ['iii', 'lll', '3']: norm_mod = 'III'
                    elif raw_mod in ['iv', 'lv', '4']: norm_mod = 'IV'
                    elif raw_mod in ['v', '5']: norm_mod = 'V'
                    else: norm_mod = raw_mod.upper()
                    mod_title = f"Module {norm_mod}"
                    if mod_title not in structural_headings:
                        structural_headings.append(mod_title)
                    cleaned_lines.append(f"[[MODULE: {mod_title}]]")
                    in_instruction_block = False
                    continue

                # 4. Check section headers: e.g. "PART - A", "SECTION II", or OCR-corrupted "PART B" ("p,ffir n")
                sec_match = cls.SECTION_HEADER_PATTERN.match(line)
                if sec_match:
                    sec_title = line.strip()
                    if sec_title not in structural_headings:
                        structural_headings.append(sec_title)
                    in_instruction_block = False
                    cleaned_lines.append(f"[[HEADING: {sec_title}]]")
                    continue

                if re.match(r'^[pP][,\.\'\\/\s]*[a-zA-Z]{1,5}\s+([bB]|[nN])$', line.strip()):
                    sec_title = "PART B"
                    if sec_title not in structural_headings:
                        structural_headings.append(sec_title)
                    in_instruction_block = False
                    cleaned_lines.append(f"[[HEADING: {sec_title}]]")
                    continue

                # 5. Check structural OR alternative separator
                if line.strip().upper() == "OR":
                    cleaned_lines.append("[[OR_ALTERNATIVE]]")
                    continue

                # 6. Check instruction block start
                if any(kw in line.lower() for kw in ["instructions to candidates", "general instructions", "important instructions"]):
                    in_instruction_block = True
                    continue

                # 7. Check individual instruction lines
                if cls._is_instruction_line(line):
                    if line not in extracted_instructions:
                        extracted_instructions.append(line)
                    continue

                if in_instruction_block:
                    # If this line starts with an academic question verb, the instructions block has ended
                    if cls._is_academic_question_start(line):
                        in_instruction_block = False
                    else:
                        if line not in extracted_instructions:
                            extracted_instructions.append(line)
                        continue

                # Detect if question has started on this page
                if cls._is_academic_question_start(line) or re.match(
                    r'^(?:q(?:uestion)?\.?\s*(?:no\.?\s*)?(?:\d+|[ivx]+)[\.:\)]|(?:\d+|[ivx]+)\s*[\.:\-–]|\[\s*(?:q(?:uestion)?)?\s*(?:\d+|[ivx]+)\s*\])',
                    line,
                    re.IGNORECASE
                ):
                    question_started_on_page = True

                # 8. Check examination metadata (institution, exam title, date, duration, course code)
                is_header_region = not question_started_on_page and ((p_idx == 0 and l_idx < 18) or (p_idx > 0 and l_idx < 5))
                if is_header_region and cls._is_metadata_line(line):
                    cls._record_metadata(line, extracted_metadata)
                    continue

                # 9. Retain legitimate question text line
                cleaned_lines.append(line)

            cleaned_page_text = "\n".join(cleaned_lines)

            cleaned_pages.append({
                "page_number": page.get("page_number", p_idx + 1),
                "text": cleaned_page_text,
                "native_text": page.get("native_text", ""),
                "source_type": page.get("source_type", "native_text"),
                "preview_url": page.get("preview_url", ""),
                "is_scanned": page.get("is_scanned", False),
                "original_line_count": len(lines),
                "cleaned_line_count": len(cleaned_lines)
            })

        if not structural_headings:
            structural_headings = ["Section A: Questions"]

        return cleaned_pages, extracted_metadata, extracted_instructions, structural_headings

    @classmethod
    def _is_watermark_or_stamp(cls, line: str) -> bool:
        """Filters watermarks, college stamps, website headers, and tracking IDs."""
        s = line.strip()
        if not s:
            return True
        low = s.lower()
        if any(k in low for k in ['module', 'part', 'section']):
            return False
        if 'ktunotes' in low or 'downloaded from' in low:
            return True
        if re.search(r'\bpage\s*[0-9l]\s*(?:of|/)\s*[0-9l]\b', low):
            return True
        # University tracking codes and barcode numbers (e.g. 1000csT401122202, 1000csr40r122202, 1U)0CSTflr\22202)
        if re.search(r'\b1[0-9u\(\)]*0*cs[tr][a-z0-9\\]+\b', low) or re.search(r'1[0-9u\(\)]+0*cs[tr]', low) or re.search(r'\b1[0-9u]0{2,}[a-z0-9]+\b', low):
            return True
        if re.match(r'^[>\-!\*\.,\'\\/:\s_]{3,}$', s):
            return True
        # Do not treat question numbering, subquestions, or MCQ options as watermarks/stamps
        if re.match(r'^\s*[\(\[]?(?:[A-Za-z0-9]+|[ivxIVX]+)[\)\]\.,]?(?:\s+.*)?$', s) and any(c.isalnum() for c in s):
            return False
        # Rubber stamps fragments (e.g. >il, !"!i, v+j,)
        punct_count = sum(1 for c in s if c in '!@#$%^&*()_+-=[]{}|;:\'",.<>/?\\')
        if len(s) < 15 and punct_count / len(s) > 0.40:
            return True
        return False

    @classmethod
    def _detect_repeated_page_banners(cls, pages_data: List[Dict[str, Any]]) -> Set[str]:
        """
        Identifies text lines appearing at the top (first 3 lines) or bottom (last 3 lines)
        across multiple pages (e.g. repeated university header banner or subject code).
        """
        candidate_counts: Dict[str, int] = {}
        total_pages = len(pages_data)

        for page in pages_data:
            lines = [l.strip() for l in page.get("text", "").splitlines() if l.strip()]
            if not lines:
                continue

            # Consider top 3 and bottom 3 lines
            boundary_lines = lines[:3] + lines[-3:] if len(lines) >= 6 else lines
            seen_on_this_page = set()

            for line in boundary_lines:
                norm = re.sub(r'[\W_]+', '', line.lower())
                # Ignore very short strings
                if len(norm) > 4 and norm not in seen_on_this_page:
                    seen_on_this_page.add(norm)
                    candidate_counts[norm] = candidate_counts.get(norm, 0) + 1

        repeated = {
            norm for norm, count in candidate_counts.items()
            if count >= max(2, int(total_pages * 0.45))
        }
        return repeated

    @classmethod
    def _is_footer_line(cls, line: str, l_idx: int, total_lines: int) -> bool:
        """Determines if a line is a running page footer or page number."""
        l = line.strip()
        # Explicit turn over or copyright messages anywhere
        if re.match(r'^(?:please\s+turn\s+over|p\.?\s*t\.?\s*o\.?|turn\s+over|contd\.?\.\.?|continued(?:\s+on\s+next\s+page)?)$', l, re.IGNORECASE):
            return True
        if re.match(r'^(?:copyright\s*(?:©|\(c\))?.*|all\s+rights\s+reserved.*)$', l, re.IGNORECASE):
            return True
        # Explicit "Page X of Y", "Page - X", "[Page X]"
        if re.match(r'^(?:page\s*[:\-–]?\s*\d+(?:\s*(?:of|/|-)\s*\d+)?|\[\s*page\s*\d+\s*\])$', l, re.IGNORECASE):
            return True
        # Bare numbers like "- 1 -", "1 of 5", "( 1 )" only in the footer zone (last 4 lines of page)
        if l_idx >= max(0, total_lines - 4):
            if re.match(r'^(?:[-–—]\s*\d+\s*[-–—]|\d+\s*(?:of|/)\s*\d+|\(\s*\d+\s*\)|\[\s*\d+\s*\]|\d+)$', l):
                return True
        return False

    @classmethod
    def _is_instruction_line(cls, line: str) -> bool:
        """Determines if a line contains operational answering instructions."""
        l = line.lower()
        # Protect actual questions with instructions keywords: e.g. "Calculate the answer for x = 10"
        if re.search(r'\b(?:calculate|find|solve|derive|evaluate|explain)\b', l):
            return False
        return any(pat.search(line) for pat in cls.INSTRUCTION_KEYWORDS)

    @classmethod
    def _is_metadata_line(cls, line: str) -> bool:
        """Determines if a header line is administrative metadata."""
        l = line.lower().strip()
        # Protect questions like "1. Explain the 8086 microprocessor"
        if re.match(r'^(?:q(?:uestion)?\.?\s*(?:no\.?\s*)?(?:\d+|[ivx]+)[\.:\)]|(?:\d+|[ivx]+)\s*[\.:\-–]|\[\s*(?:q(?:uestion)?)?\s*(?:\d+|[ivx]+)\s*\])', l):
            return False
        if cls._is_academic_question_start(line):
            return False

        return any(pat.search(line) for pat in cls.METADATA_PATTERNS)

    @classmethod
    def _is_academic_question_start(cls, line: str) -> bool:
        """Checks if line begins with a question prompt verb."""
        t = line.lower().strip()
        cleaned = re.sub(r'^(?:q(?:uestion)?\.?\s*(?:no\.?\s*)?(?:\d+|[ivx]+)[\.:\)]|(?:\d+|[ivx]+)\s*[\.:\-–]|\[\s*(?:q(?:uestion)?)?\s*(?:\d+|[ivx]+)\s*\])\s*', '', t)
        words = cleaned.split()
        if not words:
            return False
        first_word = words[0]
        first_two = " ".join(words[:2]) if len(words) >= 2 else ""
        return (first_word in cls.ACADEMIC_QUESTION_VERBS) or (first_two in cls.ACADEMIC_QUESTION_VERBS)

    @classmethod
    def _record_metadata(cls, line: str, metadata: Dict[str, Any]) -> None:
        """Stores categorized metadata values."""
        l = line.lower()
        if any(k in l for k in ["university", "college", "institute", "department"]):
            if "institution" not in metadata:
                metadata["institution"] = line.strip()
        elif any(k in l for k in ["examination", "midterm", "end semester", "assessment"]):
            if "exam_title" not in metadata:
                metadata["exam_title"] = line.strip()

        if "course" in l or "subject" in l or "code" in l:
            if "subject" not in metadata:
                metadata["subject"] = line.strip()
            code_m = re.search(r'\b([A-Z]{2,4}\s*[-]?\s*[0-9]{3,4}[A-Za-z]?)\b', line)
            if code_m:
                code_str = code_m.group(1).replace(" ", "")
                if "subject_code" not in metadata:
                    metadata["subject_code"] = code_str
                metadata["course_code"] = code_str
                clean_name = re.sub(r'\b' + re.escape(code_m.group(1)) + r'\b', '', line)
                clean_name = re.sub(r'\b(?:course|subject|code|name|title)\s*[:\-]?\s*', '', clean_name, flags=re.IGNORECASE).strip(" -|:")
                if clean_name and "course_name" not in metadata:
                    metadata["course_name"] = clean_name
            elif "course_name" not in metadata:
                clean_name = re.sub(r'\b(?:course|subject|code|name|title)\s*[:\-]?\s*', '', line, flags=re.IGNORECASE).strip(" -|:")
                if clean_name:
                    metadata["course_name"] = clean_name

        if "duration" in l or "time:" in l or "minutes" in l or "mins" in l or "hours" in l:
            if "duration" not in metadata:
                metadata["duration"] = line.strip()
            dur_m = re.search(r'(\d+)\s*(minutes|mins|hours|hrs)', l)
            if dur_m and "duration_minutes" not in metadata:
                dur_val = int(dur_m.group(1))
                if any(h in dur_m.group(2) for h in ["hour", "hr"]):
                    dur_val *= 60
                metadata["duration_minutes"] = dur_val

        if "date:" in l:
            if "date" not in metadata:
                metadata["date"] = line.strip()

        if "marks" in l or "max marks" in l or "maximum marks" in l:
            if "max_marks" not in metadata:
                metadata["max_marks"] = line.strip()
            tm_m = re.search(r'(?:max(?:imum)?\.?\s*marks|marks)\s*[:=]?\s*(\d+)', l)
            if tm_m and "total_marks" not in metadata:
                metadata["total_marks"] = float(tm_m.group(1))
