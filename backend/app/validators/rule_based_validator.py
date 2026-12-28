import re
from typing import List, Dict, Any, Tuple, Optional
from backend.app.models.models import (
    Exam, Question, QuestionType, IssueSeverity, IssueCategory
)
from backend.app.ai.ai_service import AIService

# Color dependency regex patterns
COLOR_WORDS_PATTERN = re.compile(
    r'\b(red|green|blue|yellow|orange|purple|pink|brown|black|white|grey|gray)\b(?:\s+(?:box|circle|line|bar|curve|button|highlight|dot|arrow|shaded|colored))?',
    re.IGNORECASE
)

# Ambiguous link text patterns
AMBIGUOUS_LINKS_PATTERN = re.compile(r'^(click here|read more|link|here|more|info|details|go)$', re.IGNORECASE)

# Image placeholder text patterns
PLACEHOLDER_ALT_PATTERN = re.compile(r'^(image|img|pic|picture|photo|untitled|screenshot|diagram|graphic|figure)$', re.IGNORECASE)


def _hex_to_rgb(hex_color: str) -> Optional[Tuple[int, int, int]]:
    h = (hex_color or "").strip().lstrip("#")
    if len(h) == 3 and re.match(r'^[0-9a-fA-F]{3}$', h):
        h = "".join(c * 2 for c in h)
    if len(h) != 6 or not re.match(r'^[0-9a-fA-F]{6}$', h):
        return None
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def compute_wcag_contrast_ratio(fg_hex: str, bg_hex: str = "#FFFFFF") -> Optional[float]:
    """Computes WCAG 2.x relative luminance contrast ratio (1.0 to 21.0) between two hex colors."""
    fg = _hex_to_rgb(fg_hex)
    bg = _hex_to_rgb(bg_hex)
    if not fg or not bg:
        return None

    def _rel_lum(rgb: Tuple[int, int, int]) -> float:
        channels = []
        for c in rgb:
            srgb = c / 255.0
            channels.append(srgb / 12.92 if srgb <= 0.03928 else ((srgb + 0.055) / 1.055) ** 2.4)
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]

    l1 = _rel_lum(fg)
    l2 = _rel_lum(bg)
    lighter, darker = max(l1, l2), min(l1, l2)
    return round((lighter + 0.05) / (darker + 0.05), 2)


class RuleBasedAccessibilityValidator:
    """
    Deterministic accessibility validation engine enforcing WCAG 2.2 Level AA principles
    for examination question papers.

    Distinguishes clearly between:
    - Deterministic rule-based checks ('rule_based')
    - AI-assisted findings ('ai_assisted')
    - Checks requiring human review ('requires_manual_review': True)
    """

    @classmethod
    def validate_exam(
        cls,
        exam: Exam,
        questions: List[Question],
        document_metadata: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        issues: List[Dict[str, Any]] = []

        # Category check counters: {category: {"passed": int, "total": int, "weight": float}}
        category_stats = {
            IssueCategory.IMAGES: {"passed": 0, "total": 0, "weight": 0.20},
            IssueCategory.MATHEMATICS: {"passed": 0, "total": 0, "weight": 0.15},
            IssueCategory.TABLES: {"passed": 0, "total": 0, "weight": 0.10},
            IssueCategory.COLOR_CONTRAST: {"passed": 0, "total": 0, "weight": 0.15},
            IssueCategory.HEADINGS: {"passed": 0, "total": 0, "weight": 0.15},
            IssueCategory.KEYBOARD: {"passed": 0, "total": 0, "weight": 0.10},
            IssueCategory.LINKS: {"passed": 0, "total": 0, "weight": 0.05},
            IssueCategory.TEXT_READABILITY: {"passed": 0, "total": 0, "weight": 0.10},
        }

        # 1. Structural & Document-Level Checks
        cls._validate_exam_structure(exam, questions, document_metadata, issues, category_stats)

        # 2. Per-Question Validation
        for q in questions:
            cls._validate_question(q, issues, category_stats)

        # 3. Compute Counts
        critical_count = sum(1 for i in issues if i["severity"] == IssueSeverity.CRITICAL)
        high_count = sum(1 for i in issues if i["severity"] == IssueSeverity.HIGH)
        medium_count = sum(1 for i in issues if i["severity"] == IssueSeverity.MEDIUM)
        low_count = sum(1 for i in issues if i["severity"] == IssueSeverity.LOW)
        info_count = sum(1 for i in issues if i["severity"] == IssueSeverity.INFORMATIONAL)
        manual_review_count = sum(1 for i in issues if i.get("requires_manual_review", False))

        # 4. Calculate Category and Overall Accessibility Score
        category_scores: Dict[str, float] = {}
        weighted_score_sum = 0.0
        total_weight_used = 0.0

        for cat, stats in category_stats.items():
            if stats["total"] > 0:
                score = round((stats["passed"] / stats["total"]) * 100.0, 1)
            else:
                score = 100.0
            category_scores[cat] = score
            weighted_score_sum += score * stats["weight"]
            total_weight_used += stats["weight"]

        raw_overall = weighted_score_sum / total_weight_used if total_weight_used > 0 else 100.0

        # Severity penalties formula
        penalty = (critical_count * 12.0) + (high_count * 6.0) + (medium_count * 2.5) + (low_count * 1.0)
        overall_score = max(0.0, min(100.0, round(raw_overall - (penalty * 0.4), 1)))

        return {
            "overall_score": overall_score,
            "category_scores": category_scores,
            "issues": issues,
            "passed_checks": sum(s["passed"] for s in category_stats.values()),
            "failed_checks": len(issues),
            "manual_review_checks": manual_review_count,
            "critical_issues": critical_count,
            "high_issues": high_count,
            "medium_issues": medium_count,
            "low_issues": low_count,
            "informational_issues": info_count,
        }

    @classmethod
    def _validate_exam_structure(
        cls,
        exam: Exam,
        questions: List[Question],
        document_metadata: Optional[Dict[str, Any]],
        issues: List[Dict[str, Any]],
        stats: Dict[str, Any]
    ):
        # Heading 1 Title Check
        stats[IssueCategory.HEADINGS]["total"] += 1
        if not exam.title or len(exam.title.strip()) < 5:
            issues.append({
                "issue_code": "EXAM_TITLE_MISSING_OR_SHORT",
                "category": IssueCategory.HEADINGS,
                "severity": IssueSeverity.CRITICAL,
                "element_type": "exam_title",
                "page_or_q_number": 1,
                "description": "Examination title is missing or insufficiently descriptive. Screen readers require a distinct H1 title for page orientation.",
                "suggested_correction": "Provide a formal course code and examination title (e.g., 'CS301: Algorithms & Data Structures Midterm').",
                "wcag_guideline": "WCAG 2.4.2 Page Titled (Level A)",
                "detection_method": "rule_based",
                "requires_manual_review": False,
            })
        else:
            stats[IssueCategory.HEADINGS]["passed"] += 1

        # Check Question Sequence Continuity
        stats[IssueCategory.HEADINGS]["total"] += 1
        q_numbers = [q.question_number for q in questions]
        expected_numbers = list(range(1, len(questions) + 1))
        if questions and q_numbers != expected_numbers:
            issues.append({
                "issue_code": "QUESTION_SEQUENCE_DISCONTINUITY",
                "category": IssueCategory.HEADINGS,
                "severity": IssueSeverity.MEDIUM,
                "element_type": "document_structure",
                "page_or_q_number": 1,
                "description": f"Question numbering is non-consecutive or disjoint: found {q_numbers}. Inconsistent sequencing disorients assistive navigation.",
                "suggested_correction": "Renumber questions consecutively from 1 to N.",
                "wcag_guideline": "WCAG 1.3.2 Meaningful Sequence (Level A)",
                "detection_method": "rule_based",
                "requires_manual_review": False,
            })
        else:
            stats[IssueCategory.HEADINGS]["passed"] += 1

        # Measurable document-level color contrast from document processor
        if document_metadata:
            low_contrast_elements = document_metadata.get("low_contrast_elements", [])
            for lc in low_contrast_elements:
                stats[IssueCategory.COLOR_CONTRAST]["total"] += 1
                issues.append({
                    "issue_code": "INSUFFICIENT_MEASURED_COLOR_CONTRAST",
                    "category": IssueCategory.COLOR_CONTRAST,
                    "severity": IssueSeverity.HIGH,
                    "element_type": "low_contrast_text",
                    "page_or_q_number": lc.get("page", 1),
                    "description": f"Text '{lc.get('text_sample')}' has measured contrast ratio of {lc.get('contrast_ratio')}:1 against page background (minimum required is {lc.get('required_ratio')}:1).",
                    "suggested_correction": f"Increase text luminance contrast to at least {lc.get('required_ratio')}:1 (e.g., replace color {lc.get('color_hex')} with dark navy or charcoal).",
                    "wcag_guideline": "WCAG 1.4.3 Contrast (Minimum) (Level AA)",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })

            for pair in document_metadata.get("color_pairs", []):
                fg_hex = pair.get("fg")
                bg_hex = pair.get("bg", "#FFFFFF")
                min_req = float(pair.get("required_ratio", 4.5))
                ratio = compute_wcag_contrast_ratio(fg_hex, bg_hex)
                if ratio is not None:
                    stats[IssueCategory.COLOR_CONTRAST]["total"] += 1
                    if ratio < min_req:
                        issues.append({
                            "issue_code": "WCAG_COLOR_CONTRAST_BELOW_THRESHOLD",
                            "category": IssueCategory.COLOR_CONTRAST,
                            "severity": IssueSeverity.HIGH,
                            "element_type": "color_pair",
                            "page_or_q_number": pair.get("page", 1),
                            "description": f"Foreground {fg_hex} on {bg_hex} yields {ratio}:1 contrast, below WCAG AA {min_req}:1 minimum.",
                            "suggested_correction": f"Adjust foreground/background colors to meet at least {min_req}:1 luminance contrast.",
                            "wcag_guideline": "WCAG 1.4.3 Contrast (Minimum) (Level AA)",
                            "detection_method": "rule_based",
                            "requires_manual_review": False,
                        })
                    else:
                        stats[IssueCategory.COLOR_CONTRAST]["passed"] += 1

            # Heading Hierarchy checks from extracted document
            headings = document_metadata.get("headings_found", [])
            if headings:
                stats[IssueCategory.HEADINGS]["total"] += 1
                has_h1 = any(h.get("is_title") for h in headings)
                if not has_h1:
                    issues.append({
                        "issue_code": "HEADING_HIERARCHY_MISSING_H1",
                        "category": IssueCategory.HEADINGS,
                        "severity": IssueSeverity.HIGH,
                        "element_type": "heading_hierarchy",
                        "page_or_q_number": headings[0].get("page", 1),
                        "description": "Examination document contains subheadings without an overarching Heading 1 (H1) document title. Screen readers require an H1 title to orient students.",
                        "suggested_correction": "Promote the main examination course title to Heading 1 or Title style.",
                        "wcag_guideline": "WCAG 1.3.1 Info and Relationships & 2.4.6 Headings and Labels (Level AA)",
                        "detection_method": "rule_based",
                        "requires_manual_review": False,
                    })
                else:
                    stats[IssueCategory.HEADINGS]["passed"] += 1

            # Document-level table structure checks
            tables = document_metadata.get("tables_found", [])
            for t_idx, tbl in enumerate(tables):
                stats[IssueCategory.TABLES]["total"] += 1
                if not tbl.get("has_header_row"):
                    issues.append({
                        "issue_code": "DOCUMENT_TABLE_MISSING_HEADERS",
                        "category": IssueCategory.TABLES,
                        "severity": IssueSeverity.HIGH,
                        "element_type": "document_table",
                        "page_or_q_number": tbl.get("page", 1),
                        "description": f"Table #{t_idx + 1} extracted from document lacks semantic header cells. Non-sighted students navigating with tabular screen-reader keys will hear data values without column context.",
                        "suggested_correction": "Add explicit column header cells (e.g. <th> or designated table header row) for each column.",
                        "wcag_guideline": "WCAG 1.3.1 Info and Relationships (Level A)",
                        "detection_method": "rule_based",
                        "requires_manual_review": False,
                    })
                else:
                    stats[IssueCategory.TABLES]["passed"] += 1

        # Keyboard Navigation Readiness
        stats[IssueCategory.KEYBOARD]["total"] += 1
        stats[IssueCategory.KEYBOARD]["passed"] += 1

    @classmethod
    def _validate_question(
        cls, q: Question, issues: List[Dict[str, Any]], stats: Dict[str, Any]
    ):
        text = q.question_text.strip() if q.question_text else ""

        # --- A. Text Readability ---
        stats[IssueCategory.TEXT_READABILITY]["total"] += 1
        if not text:
            issues.append({
                "issue_code": "EMPTY_QUESTION_TEXT",
                "question_id": q.id,
                "category": IssueCategory.TEXT_READABILITY,
                "severity": IssueSeverity.CRITICAL,
                "element_type": "question_text",
                "page_or_q_number": q.question_number,
                "description": f"Question {q.question_number} has empty or blank prompt text.",
                "suggested_correction": "Provide a complete problem statement and instructions.",
                "wcag_guideline": "WCAG 3.1.1 Language of Page (Level A)",
                "detection_method": "rule_based",
                "requires_manual_review": False,
            })
        else:
            stats[IssueCategory.TEXT_READABILITY]["passed"] += 1

        # Check for overly verbose unpunctuated run-on sentences (> 60 words) or high reading complexity
        words = text.split()
        if len(words) > 60 and "." not in text and ";" not in text:
            issues.append({
                "issue_code": "RUN_ON_QUESTION_TEXT",
                "question_id": q.id,
                "category": IssueCategory.TEXT_READABILITY,
                "severity": IssueSeverity.LOW,
                "element_type": "question_text",
                "page_or_q_number": q.question_number,
                "description": f"Question {q.question_number} contains an unsegmented sentence ({len(words)} words) without sentence punctuation.",
                "suggested_correction": "Break instructions into bulleted clauses or concise sentences for cognitive accessibility.",
                "wcag_guideline": "WCAG 3.1.5 Reading Level (Best Practice)",
                "detection_method": "rule_based",
                "requires_manual_review": True,
            })
        elif len(words) >= 25:
            readability = AIService.analyze_readability(text)
            if readability["readability_level"] == "complex":
                issues.append({
                    "issue_code": "HIGH_READING_COMPLEXITY",
                    "question_id": q.id,
                    "category": IssueCategory.TEXT_READABILITY,
                    "severity": IssueSeverity.LOW,
                    "element_type": "question_text",
                    "page_or_q_number": q.question_number,
                    "description": (
                        f"Question {q.question_number} has high reading complexity "
                        f"(Flesch-Kincaid Grade {readability['flesch_kincaid_grade']}, "
                        f"avg {readability['avg_sentence_length']} words/sentence)."
                    ),
                    "suggested_correction": "Split dense multi-clause sentences into shorter statements using plain phrasing (AI Readability Assistant available).",
                    "wcag_guideline": "WCAG 3.1.5 Reading Level (Level AAA / Cognitive Support)",
                    "detection_method": "rule_based",
                    "requires_manual_review": True,
                })

        # --- B. Color & Sensory Dependency ---
        stats[IssueCategory.COLOR_CONTRAST]["total"] += 1
        suspicious_color_phrasing = re.search(
            r'\b(?:select|click|choose|identify|refer to|examine|find|look at|observe)\s+(?:the\s+)?(red|green|blue|yellow|orange|purple|pink)\b',
            text, re.IGNORECASE
        )
        has_secondary_coding = bool(
            re.search(r'\b(labeled|marked with|dashed|solid|dotted|striped|hatched|\([A-D]\)|Option [A-D])\b', text, re.IGNORECASE)
        )
        option_texts = " ".join((opt.option_text or "") for opt in (q.options or []))
        option_color_only = None
        if option_texts:
            opt_match = re.search(
                r'\b(?:the\s+)?(red|green|blue|yellow|orange|purple|pink)\s+(?:box|circle|line|bar|curve|button|highlight|dot|arrow|region|shaded|area)\b',
                option_texts, re.IGNORECASE
            )
            opt_has_coding = bool(
                re.search(r'\b(labeled|marked|dashed|solid|dotted|striped|hatched|pattern|marker)\b', option_texts, re.IGNORECASE)
            )
            if opt_match and not opt_has_coding:
                option_color_only = opt_match.group(1)

        if suspicious_color_phrasing and not has_secondary_coding:
            detected_color = suspicious_color_phrasing.group(1)
            issues.append({
                "issue_code": "COLOR_EXCLUSIVE_INSTRUCTION",
                "question_id": q.id,
                "category": IssueCategory.COLOR_CONTRAST,
                "severity": IssueSeverity.HIGH,
                "element_type": "sensory_instruction",
                "page_or_q_number": q.question_number,
                "description": f"Question {q.question_number} relies exclusively on color ('{detected_color}') without redundant shape, texture, or label cues. Students with color blindness cannot distinguish chromatic cues.",
                "suggested_correction": "Add a secondary identifier such as letter labels, solid vs dashed line styling, or hatch patterns (e.g. 'Option A (marked with solid line and circle)').",
                "wcag_guideline": "WCAG 1.4.1 Use of Color (Level A)",
                "detection_method": "rule_based",
                "requires_manual_review": True,
            })
        elif option_color_only:
            issues.append({
                "issue_code": "COLOR_EXCLUSIVE_OPTION",
                "question_id": q.id,
                "category": IssueCategory.COLOR_CONTRAST,
                "severity": IssueSeverity.HIGH,
                "element_type": "sensory_option",
                "page_or_q_number": q.question_number,
                "description": f"MCQ option in Question {q.question_number} refers exclusively to color ('{option_color_only}') without a secondary shape, line-style, or label cue.",
                "suggested_correction": "Pair chromatic references in options with non-color cues such as dashed/solid borders, symbols, or numbered tags.",
                "wcag_guideline": "WCAG 1.4.1 Use of Color (Level A)",
                "detection_method": "rule_based",
                "requires_manual_review": True,
            })
        else:
            stats[IssueCategory.COLOR_CONTRAST]["passed"] += 1

        # --- C. Images & Diagram Accessibility ---
        if q.image_url or q.question_type in (QuestionType.IMAGE, QuestionType.DIAGRAM):
            stats[IssueCategory.IMAGES]["total"] += 1
            alt = (q.image_alt_text or "").strip()

            if not alt:
                issues.append({
                    "issue_code": "IMAGE_MISSING_ALT_TEXT",
                    "question_id": q.id,
                    "category": IssueCategory.IMAGES,
                    "severity": IssueSeverity.CRITICAL,
                    "element_type": "image_element",
                    "page_or_q_number": q.question_number,
                    "description": f"Image in Question {q.question_number} has missing alternative text. Non-sighted students using screen readers have zero access to the visual problem statement.",
                    "suggested_correction": "Provide a descriptive text alternative or generate one via Examora AI Assistant.",
                    "wcag_guideline": "WCAG 1.1.1 Non-text Content (Level A)",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            elif PLACEHOLDER_ALT_PATTERN.match(alt) or len(alt) < 8:
                issues.append({
                    "issue_code": "IMAGE_INADEQUATE_ALT_TEXT",
                    "question_id": q.id,
                    "category": IssueCategory.IMAGES,
                    "severity": IssueSeverity.HIGH,
                    "element_type": "image_element",
                    "page_or_q_number": q.question_number,
                    "description": f"Alternative text '{alt}' in Question {q.question_number} appears to be a generic placeholder.",
                    "suggested_correction": "Provide a substantive description stating what the image or graph depicts.",
                    "wcag_guideline": "WCAG 1.1.1 Non-text Content (Level A)",
                    "detection_method": "rule_based",
                    "requires_manual_review": True,
                })
            else:
                stats[IssueCategory.IMAGES]["passed"] += 1

            if q.question_type == QuestionType.DIAGRAM:
                if not q.diagram_description or len(q.diagram_description.strip()) < 15:
                    issues.append({
                        "issue_code": "DIAGRAM_MISSING_EXPANDED_DESCRIPTION",
                        "question_id": q.id,
                        "category": IssueCategory.IMAGES,
                        "severity": IssueSeverity.HIGH,
                        "element_type": "diagram_structure",
                        "page_or_q_number": q.question_number,
                        "description": f"Diagram Question {q.question_number} lacks an expanded structural description of nodes, edges, and directional relationships.",
                        "suggested_correction": "Provide an analytical breakdown of components and topology.",
                        "wcag_guideline": "WCAG 1.1.1 Non-text Content & 1.3.1 Info and Relationships (Level A)",
                        "detection_method": "rule_based",
                        "requires_manual_review": True,
                    })

        # --- D. Mathematics Accessibility ---
        has_math_notation = bool(
            re.search(r'(\$|\\frac|\\sum|\\int|\\lim|\\sqrt|\\alpha|\\beta|\\theta|\\partial|\\le|\\ge|\^|\_\{|\bsin\(|\bcos\(|\btan\()', text)
            or q.latex_content
            or q.question_type == QuestionType.MATHEMATICAL
        )
        if has_math_notation:
            stats[IssueCategory.MATHEMATICS]["total"] += 1
            if not q.latex_content and not q.mathml_content:
                issues.append({
                    "issue_code": "MATH_MISSING_SEMANTIC_MARKUP",
                    "question_id": q.id,
                    "category": IssueCategory.MATHEMATICS,
                    "severity": IssueSeverity.HIGH,
                    "element_type": "mathematical_expression",
                    "page_or_q_number": q.question_number,
                    "description": f"Question {q.question_number} contains mathematical notation without structured LaTeX markup. Screen-reader speech synthesizers will mispronounce raw equations.",
                    "suggested_correction": "Structure mathematical expressions in standard LaTeX (e.g. \\frac{a}{b}) for speech synthesis.",
                    "wcag_guideline": "WCAG 1.3.1 Info and Relationships & 4.1.2 Name, Role, Value",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            elif q.latex_content and (q.latex_content.count('{') != q.latex_content.count('}')):
                issues.append({
                    "issue_code": "MATH_UNBALANCED_LATEX_SYNTAX",
                    "question_id": q.id,
                    "category": IssueCategory.MATHEMATICS,
                    "severity": IssueSeverity.MEDIUM,
                    "element_type": "mathematical_expression",
                    "page_or_q_number": q.question_number,
                    "description": f"LaTeX formula in Question {q.question_number} has unbalanced curly braces '{{}}', which causes rendering failure in MathJax/KaTeX.",
                    "suggested_correction": "Ensure all opening braces '{{' have matching closing braces '}}'.",
                    "wcag_guideline": "WCAG 4.1.1 Parsing",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            else:
                stats[IssueCategory.MATHEMATICS]["passed"] += 1

        # --- E. Tables Accessibility ---
        if q.table_data:
            stats[IssueCategory.TABLES]["total"] += 1
            headers = q.table_data.get("headers", [])
            rows = q.table_data.get("rows", [])
            has_hdr = q.table_data.get("has_header_row", True)
            is_num_headers = bool(headers) and all(re.match(r'^[\d\.\-\+\s]+(?:m/s|N|J|kg|cm|mm|%|\$)?$', str(h).strip()) for h in headers if h)
            if not headers or not has_hdr or is_num_headers:
                issues.append({
                    "issue_code": "TABLE_MISSING_HEADER_ROW",
                    "question_id": q.id,
                    "category": IssueCategory.TABLES,
                    "severity": IssueSeverity.HIGH,
                    "element_type": "data_table",
                    "page_or_q_number": q.question_number,
                    "description": f"Data table in Question {q.question_number} is missing header cells (<th>). Screen readers cannot associate data values with columns.",
                    "suggested_correction": "Define column header cells for each column in the table.",
                    "wcag_guideline": "WCAG 1.3.1 Info and Relationships (Level A)",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            elif not rows:
                issues.append({
                    "issue_code": "TABLE_EMPTY_DATA_ROWS",
                    "question_id": q.id,
                    "category": IssueCategory.TABLES,
                    "severity": IssueSeverity.MEDIUM,
                    "element_type": "data_table",
                    "page_or_q_number": q.question_number,
                    "description": f"Table in Question {q.question_number} has headers but contains no data rows.",
                    "suggested_correction": "Add valid data rows or remove table scaffolding.",
                    "wcag_guideline": "WCAG 1.3.1 Info and Relationships (Level A)",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            elif any(len(r) != len(headers) for r in rows):
                issues.append({
                    "issue_code": "TABLE_IRREGULAR_GRID",
                    "question_id": q.id,
                    "category": IssueCategory.TABLES,
                    "severity": IssueSeverity.MEDIUM,
                    "element_type": "data_table",
                    "page_or_q_number": q.question_number,
                    "description": f"Data table in Question {q.question_number} has ragged rows with inconsistent cell counts compared to headers.",
                    "suggested_correction": "Ensure each data row has exactly the same number of cells as the header row.",
                    "wcag_guideline": "WCAG 1.3.1 Info and Relationships (Level A)",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            else:
                stats[IssueCategory.TABLES]["passed"] += 1

        # --- F. Links Accessibility ---
        urls = re.findall(r'https?://[^\s<>"]+|www\.[^\s<>"]+', text)
        if urls:
            stats[IssueCategory.LINKS]["total"] += 1
            if AMBIGUOUS_LINKS_PATTERN.search(text):
                issues.append({
                    "issue_code": "AMBIGUOUS_LINK_TEXT",
                    "question_id": q.id,
                    "category": IssueCategory.LINKS,
                    "severity": IssueSeverity.MEDIUM,
                    "element_type": "hyperlink",
                    "page_or_q_number": q.question_number,
                    "description": f"Question {q.question_number} contains non-descriptive hyperlink text ('click here' or 'link').",
                    "suggested_correction": "Provide meaningful anchor text indicating the destination resource.",
                    "wcag_guideline": "WCAG 2.4.4 Link Purpose (In Context) (Level A)",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            else:
                stats[IssueCategory.LINKS]["passed"] += 1

        # --- G. Multiple Choice Keyboard & Semantics ---
        if q.question_type == QuestionType.MCQ:
            stats[IssueCategory.KEYBOARD]["total"] += 1
            if not q.options or len(q.options) < 2:
                issues.append({
                    "issue_code": "MCQ_INSUFFICIENT_OPTIONS",
                    "question_id": q.id,
                    "category": IssueCategory.KEYBOARD,
                    "severity": IssueSeverity.HIGH,
                    "element_type": "multiple_choice_group",
                    "page_or_q_number": q.question_number,
                    "description": f"Multiple-choice question {q.question_number} has fewer than 2 selectable answer options.",
                    "suggested_correction": "Provide at least two selectable options with clear letter labels.",
                    "wcag_guideline": "WCAG 4.1.2 Name, Role, Value (Level A)",
                    "detection_method": "rule_based",
                    "requires_manual_review": False,
                })
            else:
                stats[IssueCategory.KEYBOARD]["passed"] += 1
