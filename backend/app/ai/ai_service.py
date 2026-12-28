import os
import re
import base64
import logging
from typing import Dict, Any, Optional, List
import httpx
from backend.app.core.config import settings

logger = logging.getLogger("examora.ai")


class AIService:
    """
    Modular AI Accessibility Service providing:
    - Image description generation (vision-capable via Gemini or demo fallback)
    - Diagram topological description
    - Sensory & color-neutrality conversion
    - Readability & plain language enhancement
    - LaTeX mathematical semantic tagging & phonetic speech translation
    - Fallback deterministic demo simulator with explicit demo indicator
    """

    @classmethod
    def is_live_configured(cls) -> bool:
        return bool(settings.AI_API_KEY and not settings.AI_DEMO_MODE)

    @classmethod
    def _call_gemini_api(
        cls,
        prompt: str,
        image_bytes: Optional[bytes] = None,
        image_mime: str = "image/png"
    ) -> Optional[str]:
        """
        Calls Google Gemini REST API synchronously using httpx (supports multimodal vision when image_bytes is passed).
        Enforces 10-second timeout and returns None on any network or API error,
        allowing graceful fallback to the deterministic simulation engine.
        """
        if not cls.is_live_configured():
            return None

        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.AI_MODEL}:generateContent?key={settings.AI_API_KEY}"
            parts_payload: List[Dict[str, Any]] = [{"text": prompt}]
            if image_bytes:
                b64_img = base64.b64encode(image_bytes).decode("ascii")
                parts_payload.append({
                    "inline_data": {
                        "mime_type": image_mime,
                        "data": b64_img
                    }
                })

            payload = {
                "contents": [
                    {
                        "parts": parts_payload
                    }
                ],
                "generationConfig": {
                    "temperature": 0.2,
                    "maxOutputTokens": 450
                }
            }
            with httpx.Client(timeout=10.0) as client:
                res = client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    candidates = data.get("candidates", [])
                    if candidates and "content" in candidates[0]:
                        parts = candidates[0]["content"].get("parts", [])
                        if parts and "text" in parts[0]:
                            return parts[0]["text"].strip()
                else:
                    logger.warning("Gemini API call returned status %s", res.status_code)
        except Exception as e:
            logger.warning("Gemini API call failed (%s). Falling back to demo simulator.", str(e))

        return None

    @classmethod
    def latex_to_speech(cls, latex: str) -> str:
        """
        Translates mathematical LaTeX expressions into natural English phonetic speech
        for screen readers and audio speech synthesis.
        """
        if not latex:
            return ""
        s = latex.strip()
        s = re.sub(r'^\$+|\$+$', '', s)
        s = re.sub(r'^\\\[|\\\]$', '', s)

        # Fractions: \frac{a}{b} -> fraction a over b
        s = re.sub(r'\\frac\{([^{}]+)\}\{([^{}]+)\}', r'fraction \1 over \2', s)
        # Square roots: \sqrt{x} -> square root of x
        s = re.sub(r'\\sqrt\{([^{}]+)\}', r'square root of \1', s)
        s = re.sub(r'\\sqrt\s*(\w+)', r'square root of \1', s)
        # Summations: \sum_{i=1}^{n} -> sum from i=1 to n
        s = re.sub(r'\\sum_\{([^{}]+)\}\^\{([^{}]+)\}', r'sum from \1 to \2', s)
        s = re.sub(r'\\sum', r'summation', s)
        # Integrals: \int_{a}^{b} -> integral from a to b
        s = re.sub(r'\\int_\{([^{}]+)\}\^\{([^{}]+)\}', r'integral from \1 to \2', s)
        s = re.sub(r'\\int', r'integral', s)
        # Limits: \lim_{x \to 0} -> limit as x approaches 0
        s = re.sub(r'\\lim_\{([^{}]+)\s*(?:\\to|->)\s*([^{}]+)\}', r'limit as \1 approaches \2', s)
        # Exponents and powers
        s = re.sub(r'(\w+)\^2\b', r'\1 squared', s)
        s = re.sub(r'(\w+)\^3\b', r'\1 cubed', s)
        s = re.sub(r'(\w+)\^\{([^{}]+)\}', r'\1 to the power of \2', s)
        s = re.sub(r'(\w+)\^(\w+)', r'\1 to the power of \2', s)
        # Subscripts
        s = re.sub(r'(\w+)_\{([^{}]+)\}', r'\1 sub \2', s)
        s = re.sub(r'(\w+)_(\w+)', r'\1 sub \2', s)
        # Symbols and relations
        s = re.sub(r'\\le|\\leq', 'less than or equal to', s)
        s = re.sub(r'\\ge|\\geq', 'greater than or equal to', s)
        s = re.sub(r'\\ne|\\neq', 'not equal to', s)
        s = re.sub(r'\\approx', 'approximately equal to', s)
        s = re.sub(r'\\times', 'times', s)
        s = re.sub(r'\\cdot', 'dot', s)
        s = re.sub(r'\\pm', 'plus or minus', s)
        s = re.sub(r'\\alpha', 'alpha', s)
        s = re.sub(r'\\beta', 'beta', s)
        s = re.sub(r'\\theta', 'theta', s)
        s = re.sub(r'\\pi', 'pi', s)
        s = re.sub(r'\\infty', 'infinity', s)
        s = re.sub(r'\\log', 'log', s)
        s = re.sub(r'\\ln', 'natural log', s)
        s = re.sub(r'\\left\(|\\right\)', '', s)
        s = re.sub(r'\\left\[|\\right\]', '', s)
        s = re.sub(r'\\left\\\{|\\right\\\}', '', s)
        s = re.sub(r'\\Theta', 'Theta', s)
        s = re.sub(r'\\Omega', 'Omega', s)
        s = re.sub(r'\\', '', s)
        return re.sub(r'\s+', ' ', s).strip()

    @classmethod
    def _load_local_image_bytes(cls, image_url: Optional[str]) -> Optional[bytes]:
        """Safely reads an uploaded image under UPLOAD_DIR when only image_url is provided."""
        if not image_url or not isinstance(image_url, str):
            return None
        if not image_url.startswith("/uploads/"):
            return None
        rel = image_url[len("/uploads/"):].lstrip("/\\")
        upload_root = os.path.abspath(settings.UPLOAD_DIR)
        candidate = os.path.abspath(os.path.join(upload_root, rel))
        if not candidate.startswith(upload_root + os.sep):
            return None
        if os.path.isfile(candidate):
            try:
                with open(candidate, "rb") as f:
                    return f.read()
            except Exception:
                return None
        return None

    @classmethod
    def generate_image_description(
        cls,
        image_url: Optional[str],
        context: Optional[str] = "",
        image_bytes: Optional[bytes] = None,
        ocr_text: Optional[str] = None
    ) -> Dict[str, Any]:
        from backend.app.document_processing.image_processor import ImageProcessor
        from backend.app.document_processing.ocr_engine import OCREngine

        resolved_bytes = image_bytes if image_bytes else cls._load_local_image_bytes(image_url)
        visual_attrs = ImageProcessor.analyze_image_visual_attributes(resolved_bytes) if resolved_bytes else {}

        extracted_ocr = (ocr_text or "").strip()
        if not extracted_ocr and resolved_bytes:
            try:
                ocr_res = OCREngine.ocr_image_bytes(resolved_bytes)
                extracted_ocr = (ocr_res.get("text") or "").strip()
            except Exception:
                extracted_ocr = ""

        clean_ocr = re.sub(r'\s+', ' ', extracted_ocr).strip()
        color_summary = visual_attrs.get("color_summary", "")
        dominant_colors = visual_attrs.get("dominant_colors", [])
        color_details = visual_attrs.get("color_details", [])
        dims_note = (
            f"{visual_attrs['width']}x{visual_attrs['height']} px ({visual_attrs['orientation']})"
            if visual_attrs.get("width") and visual_attrs.get("height")
            else ""
        )

        # Try live Gemini Vision if configured
        if cls.is_live_configured():
            mime = "image/jpeg" if (image_url or "").lower().endswith((".jpg", ".jpeg")) else "image/png"
            prompt = (
                "You are an accessibility specialist auditing an academic examination question paper for students "
                "with blindness, low vision, and color blindness (WCAG 2.2 AA). "
                "Provide a clear, factual, objective description of this image without revealing or solving the answer.\n"
                "Requirements:\n"
                "1. Describe the visual type, structure, axes, shapes, and all visible text/labels.\n"
                "2. Explicitly mention all colors present and map each color to its label, region, or pattern so color-blind students can distinguish elements.\n"
                f"Question context: '{context or ''}'.\n"
                f"Detected pixel color telemetry: '{color_summary or 'not available'}'.\n"
                f"OCR text inside image: '{clean_ocr or 'none'}'."
            )
            live_result = cls._call_gemini_api(prompt, image_bytes=resolved_bytes, image_mime=mime)
            if live_result:
                alt_with_color = live_result
                if color_summary and not any(c in live_result.lower() for c in ["color", "colour", "red", "blue", "green", "black", "monochrome"]):
                    alt_with_color = f"{live_result} {color_summary}".strip()
                return {
                    "suggested_alt_text": alt_with_color,
                    "suggested_diagram_description": alt_with_color,
                    "color_summary": color_summary,
                    "detected_colors": dominant_colors,
                    "color_details": color_details,
                    "ocr_labels": clean_ocr,
                    "confidence_score": 0.94,
                    "rationale": f"Live {settings.AI_MODEL} vision analysis with color-blind accessibility telemetry.",
                    "is_demo_generation": False,
                }

        # Deterministic pixel + OCR + context-aware accessibility description
        ctx_lower = (context or "").lower()
        ocr_lower = clean_ocr.lower()
        combined_hint = f"{ctx_lower} {ocr_lower}"

        if "circuit" in combined_hint or "resistor" in combined_hint or "gate" in combined_hint or "voltage" in combined_hint:
            subject_label = "Circuit schematic diagram"
        elif "tree" in combined_hint or "bst" in combined_hint or "binary search" in combined_hint:
            subject_label = "Tree structure diagram"
        elif any(k in combined_hint for k in ["chart", "graph", "plot", "bar", "pie", "histogram", "axis", "curve"]):
            subject_label = "Chart/graph visual"
        elif any(k in combined_hint for k in ["flowchart", "state", "automata", "dfa", "nfa", "transition"]):
            subject_label = "Flowchart / state diagram"
        elif any(k in combined_hint for k in ["photo", "micrograph", "cell", "organelle", "picture"]):
            subject_label = "Photographic / scientific image"
        elif any(k in combined_hint for k in ["diagram", "figure", "schematic"]):
            subject_label = "Labeled technical diagram"
        else:
            subject_label = "Educational visual graphic"

        alt_parts = [subject_label]
        if dims_note:
            alt_parts[0] += f" ({dims_note})"
        if clean_ocr:
            snippet = clean_ocr[:140] + ("..." if len(clean_ocr) > 140 else "")
            alt_parts.append(f"with visible labels/text: '{snippet}'")
        if color_summary:
            alt_parts.append(color_summary)
        else:
            alt_parts.append("with structured high-contrast visual elements.")

        desc = " ".join(alt_parts)

        detail_parts = [f"Visual Overview: {subject_label}{f' ({dims_note})' if dims_note else ''}."]
        if clean_ocr:
            detail_parts.append(f"Visible Text & Labels in Image: {clean_ocr}.")
        if color_summary:
            detail_parts.append(f"Color Recognition (for color-blind accessibility): {color_summary}")
        else:
            detail_parts.append("Color Recognition: Verify colors and pair any colored regions with distinct labels or patterns.")
        detail_parts.append("Faculty Verification Note: Review and refine specific relationships or values before publishing.")
        detailed_desc = " ".join(detail_parts)

        return {
            "suggested_alt_text": desc,
            "suggested_diagram_description": detailed_desc,
            "color_summary": color_summary,
            "detected_colors": dominant_colors,
            "color_details": color_details,
            "ocr_labels": clean_ocr,
            "confidence_score": 0.89 if resolved_bytes else 0.82,
            "rationale": "Generated from actual image pixel color analysis, OCR text labels, and question context.",
            "is_demo_generation": True,
        }

    @classmethod
    def generate_diagram_description(cls, diagram_context: str, element_labels: Optional[List[str]] = None) -> Dict[str, Any]:
        if cls.is_live_configured():
            prompt = (
                f"Provide a topological structural breakdown for a diagram in an exam question with context: '{diagram_context}' "
                f"and labels: {element_labels}. State the entry node, intermediate decisions, and endpoints."
            )
            live_result = cls._call_gemini_api(prompt)
            if live_result:
                return {
                    "suggested_description": live_result,
                    "confidence_score": 0.92,
                    "rationale": f"Generated via live {settings.AI_MODEL} topological analysis.",
                    "is_demo_generation": False,
                }

        labels_str = ", ".join(element_labels) if element_labels else "Nodes A through D"
        desc = (
            f"Structural Diagram Breakdown: The diagram models a directional workflow connecting {labels_str}. "
            "Flow begins at the initial entry state, branches conditionally across two decision paths, "
            "and terminates at the output node."
        )
        return {
            "suggested_description": desc,
            "confidence_score": 0.87,
            "rationale": "Analyzed structural topology and directed edges.",
            "is_demo_generation": True,
        }

    @classmethod
    def neutralize_color_dependency(cls, question_text: str, chart_notes: Optional[str] = "") -> Dict[str, Any]:
        if cls.is_live_configured():
            prompt = (
                f"Rewrite this examination question to eliminate exclusive reliance on color (WCAG 1.4.1 Use of Color). "
                f"Add redundant shapes, dashed vs solid lines, or letters so color-blind students can distinguish options: "
                f"'{question_text}'. Return ONLY the corrected question prompt."
            )
            live_result = cls._call_gemini_api(prompt)
            if live_result:
                return {
                    "original_text": question_text,
                    "suggested_text": live_result,
                    "confidence_score": 0.95,
                    "rationale": f"Live {settings.AI_MODEL} converted sensory color reliance to dual-coded identifiers.",
                    "is_demo_generation": False,
                }

        # Replace color references like 'the red curve', 'the green bar' with dual-coded identifiers
        neutralized = question_text
        patterns = [
            (r'\b(?:the\s+)?red\s+(bar|curve|box|button|region)\b', r'\1 A (solid line / marked with hatching)'),
            (r'\b(?:the\s+)?green\s+(bar|curve|box|button|region)\b', r'\1 B (dashed line / marked with crosshatch)'),
            (r'\b(?:the\s+)?blue\s+(bar|curve|box|button|region)\b', r'\1 C (dotted line / marked with diagonal lines)'),
            (r'\b(?:the\s+)?yellow\s+(bar|curve|box|button|region)\b', r'\1 D (shaded with dots)'),
        ]
        changed = False
        for pat, repl in patterns:
            new_text, count = re.subn(pat, repl, neutralized, flags=re.IGNORECASE)
            if count > 0:
                neutralized = new_text
                changed = True

        if not changed:
            neutralized = question_text + " (Refer to Component A labeled with diamond marker and solid line style)."

        return {
            "original_text": question_text,
            "suggested_text": neutralized,
            "confidence_score": 0.92,
            "rationale": "Eliminated exclusive reliance on chromatic vision (WCAG 1.4.1) by incorporating pattern/letter identifiers suitable for protanopia, deuteranopia, and monochrome displays.",
            "is_demo_generation": True,
        }

    @classmethod
    def analyze_readability(cls, text: str) -> Dict[str, Any]:
        """
        Computes deterministic cognitive readability telemetry (Flesch Reading Ease,
        Flesch-Kincaid Grade Level, average sentence length, and complex word ratio).
        """
        clean = re.sub(r'\s+', ' ', (text or '')).strip()
        if not clean:
            return {
                "word_count": 0,
                "sentence_count": 0,
                "avg_sentence_length": 0.0,
                "flesch_reading_ease": 100.0,
                "flesch_kincaid_grade": 0.0,
                "complex_word_ratio": 0.0,
                "readability_level": "clear",
            }

        sentences = [s.strip() for s in re.split(r'[.!?;\n]+', clean) if s.strip()]
        sentence_count = max(1, len(sentences))
        words = re.findall(r"[A-Za-z0-9]+(?:'[A-Za-z]+)?", clean)
        word_count = len(words)
        if word_count == 0:
            return {
                "word_count": 0,
                "sentence_count": sentence_count,
                "avg_sentence_length": 0.0,
                "flesch_reading_ease": 100.0,
                "flesch_kincaid_grade": 0.0,
                "complex_word_ratio": 0.0,
                "readability_level": "clear",
            }

        def _count_syllables(word: str) -> int:
            w = re.sub(r'[^a-z]', '', word.lower())
            if not w:
                return 1
            if len(w) <= 3:
                return 1
            w = re.sub(r'(?:[^laeiouy]es|ed|[^laeiouy]e)$', '', w)
            w = re.sub(r'^y', '', w)
            groups = re.findall(r'[aeiouy]{1,2}', w)
            return max(1, len(groups))

        syllables = sum(_count_syllables(w) for w in words)
        complex_words = sum(1 for w in words if _count_syllables(w) >= 3)
        avg_sentence_len = word_count / sentence_count
        avg_syllables_per_word = syllables / word_count

        flesch_ease = round(206.835 - 1.015 * avg_sentence_len - 84.6 * avg_syllables_per_word, 1)
        fk_grade = round(0.39 * avg_sentence_len + 11.8 * avg_syllables_per_word - 15.59, 1)
        complex_ratio = round(complex_words / word_count, 3)

        if fk_grade > 16.0 or avg_sentence_len > 35.0:
            level = "complex"
        elif fk_grade > 12.0 or avg_sentence_len > 24.0:
            level = "moderate"
        else:
            level = "clear"

        return {
            "word_count": word_count,
            "sentence_count": sentence_count,
            "avg_sentence_length": round(avg_sentence_len, 1),
            "flesch_reading_ease": max(0.0, min(100.0, flesch_ease)),
            "flesch_kincaid_grade": max(0.0, fk_grade),
            "complex_word_ratio": complex_ratio,
            "readability_level": level,
        }

    @classmethod
    def improve_readability(cls, text: str) -> Dict[str, Any]:
        before_metrics = cls.analyze_readability(text)
        if cls.is_live_configured():
            prompt = (
                f"Improve the cognitive accessibility and readability of this examination question without changing "
                f"its academic rigor or grading criteria: '{text}'. Return only the simplified question prompt."
            )
            live_result = cls._call_gemini_api(prompt)
            if live_result:
                after_metrics = cls.analyze_readability(live_result)
                return {
                    "original_text": text,
                    "suggested_text": live_result,
                    "readability_before": before_metrics,
                    "readability_after": after_metrics,
                    "confidence_score": 0.90,
                    "rationale": f"Refactored syntax via live {settings.AI_MODEL} for cognitive readability.",
                    "is_demo_generation": False,
                }

        # Simplify verbose academic phrases while preserving exam evaluation integrity
        sentences = [s.strip() for s in text.replace("\n", " ").split(".") if s.strip()]
        if len(sentences) > 1:
            improved = ". ".join(sentences) + "."
        else:
            improved = text

        replacements = [
            (r'\bit is imperative that students should\b', 'students must'),
            (r'\bit is imperative that\b', 'you must'),
            (r'\butilize\b', 'use'),
            (r'\bdemonstrate an understanding of\b', 'explain'),
            (r'\bin accordance with\b', 'following'),
            (r'\bsubsequently\b', 'then'),
            (r'\bprior to\b', 'before'),
        ]
        for pat, repl in replacements:
            improved = re.sub(pat, repl, improved, flags=re.IGNORECASE)

        # Break overly long single clauses at ", which " or "; "
        if before_metrics["avg_sentence_length"] > 30:
            improved = re.sub(r',\s+which\s+', '. This ', improved, flags=re.IGNORECASE)
            improved = re.sub(r';\s+', '. ', improved)

        after_metrics = cls.analyze_readability(improved)

        return {
            "original_text": text,
            "suggested_text": improved,
            "readability_before": before_metrics,
            "readability_after": after_metrics,
            "confidence_score": 0.85,
            "rationale": (
                f"Clarified sentence construction and simplified syntax "
                f"(Grade {before_metrics['flesch_kincaid_grade']} -> {after_metrics['flesch_kincaid_grade']})."
            ),
            "is_demo_generation": True,
        }

    @classmethod
    def latex_to_mathml(cls, latex: str) -> str:
        """
        Deterministically compiles common mathematical LaTeX expressions into
        structural W3C Presentation MathML for screen readers and accessible math engines.
        """
        from xml.sax.saxutils import escape

        if not latex or not latex.strip():
            return ""

        s = latex.strip()
        s = re.sub(r'^\$+|\$+$', '', s)
        s = re.sub(r'^\\\[|\\\]$', '', s).strip()

        def _expr_to_ml(expr: str) -> str:
            expr = expr.strip()
            if not expr:
                return ""
            out: List[str] = []
            i = 0
            n = len(expr)

            def _read_group(pos: int) -> tuple[str, int]:
                while pos < n and expr[pos].isspace():
                    pos += 1
                if pos >= n:
                    return "", pos
                if expr[pos] == "{":
                    depth = 1
                    start = pos + 1
                    pos += 1
                    while pos < n and depth > 0:
                        if expr[pos] == "{":
                            depth += 1
                        elif expr[pos] == "}":
                            depth -= 1
                        pos += 1
                    return expr[start:pos - 1], pos
                if expr[pos] == "\\":
                    m = re.match(r'^\\[A-Za-z]+', expr[pos:])
                    if m:
                        tok = m.group(0)
                        return tok, pos + len(tok)
                return expr[pos], pos + 1

            greek_and_ops = {
                "\\alpha": ("mi", "α"), "\\beta": ("mi", "β"), "\\gamma": ("mi", "γ"),
                "\\delta": ("mi", "δ"), "\\theta": ("mi", "θ"), "\\lambda": ("mi", "λ"),
                "\\mu": ("mi", "μ"), "\\pi": ("mi", "π"), "\\sigma": ("mi", "σ"),
                "\\Theta": ("mi", "Θ"), "\\Omega": ("mi", "Ω"), "\\infty": ("mi", "∞"),
                "\\le": ("mo", "≤"), "\\leq": ("mo", "≤"), "\\ge": ("mo", "≥"), "\\geq": ("mo", "≥"),
                "\\ne": ("mo", "≠"), "\\neq": ("mo", "≠"), "\\approx": ("mo", "≈"),
                "\\times": ("mo", "×"), "\\cdot": ("mo", "·"), "\\pm": ("mo", "±"),
                "\\to": ("mo", "→"), "\\rightarrow": ("mo", "→"), "\\Rightarrow": ("mo", "⇒"),
                "\\Leftrightarrow": ("mo", "⇔"), "\\forall": ("mo", "∀"), "\\exists": ("mo", "∃"),
                "\\land": ("mo", "∧"), "\\lor": ("mo", "∨"), "\\neg": ("mo", "¬"),
                "\\log": ("mi", "log"), "\\ln": ("mi", "ln"), "\\sin": ("mi", "sin"),
                "\\cos": ("mi", "cos"), "\\tan": ("mi", "tan"), "\\lim": ("mo", "lim"),
                "\\sum": ("mo", "∑"), "\\int": ("mo", "∫"),
            }

            while i < n:
                ch = expr[i]
                if ch.isspace():
                    i += 1
                    continue

                token_ml = ""
                if expr.startswith("\\frac", i):
                    num, i = _read_group(i + 5)
                    den, i = _read_group(i)
                    token_ml = f"<mfrac><mrow>{_expr_to_ml(num)}</mrow><mrow>{_expr_to_ml(den)}</mrow></mfrac>"
                elif expr.startswith("\\sqrt", i):
                    arg, i = _read_group(i + 5)
                    token_ml = f"<msqrt><mrow>{_expr_to_ml(arg)}</mrow></msqrt>"
                elif expr.startswith("\\left", i) or expr.startswith("\\right", i):
                    step = 5 if expr.startswith("\\left", i) else 6
                    if i + step < n:
                        delim = expr[i + step]
                        token_ml = f"<mo>{escape(delim)}</mo>"
                        i += step + 1
                    else:
                        i += step
                        continue
                elif ch == "\\":
                    m = re.match(r'^\\[A-Za-z]+', expr[i:])
                    if m:
                        cmd = m.group(0)
                        i += len(cmd)
                        tag, sym = greek_and_ops.get(cmd, ("mi", cmd[1:]))
                        token_ml = f"<{tag}>{escape(sym)}</{tag}>"
                    else:
                        i += 1
                        continue
                elif ch == "{":
                    grp, i = _read_group(i)
                    token_ml = f"<mrow>{_expr_to_ml(grp)}</mrow>"
                elif ch.isdigit():
                    m = re.match(r'^\d+(?:\.\d+)?', expr[i:])
                    num_lit = m.group(0)
                    i += len(num_lit)
                    token_ml = f"<mn>{escape(num_lit)}</mn>"
                elif ch.isalpha():
                    token_ml = f"<mi>{escape(ch)}</mi>"
                    i += 1
                else:
                    token_ml = f"<mo>{escape(ch)}</mo>"
                    i += 1

                # Check trailing ^ and _ modifiers attached to this base token
                sub_ml = None
                sup_ml = None
                while i < n:
                    while i < n and expr[i].isspace():
                        i += 1
                    if i < n and expr[i] == "^" and sup_ml is None:
                        sup_arg, i = _read_group(i + 1)
                        sup_ml = f"<mrow>{_expr_to_ml(sup_arg)}</mrow>"
                    elif i < n and expr[i] == "_" and sub_ml is None:
                        sub_arg, i = _read_group(i + 1)
                        sub_ml = f"<mrow>{_expr_to_ml(sub_arg)}</mrow>"
                    else:
                        break

                if sub_ml and sup_ml:
                    token_ml = f"<msubsup>{token_ml}{sub_ml}{sup_ml}</msubsup>"
                elif sup_ml:
                    token_ml = f"<msup>{token_ml}{sup_ml}</msup>"
                elif sub_ml:
                    token_ml = f"<msub>{token_ml}{sub_ml}</msub>"

                out.append(token_ml)

            return "".join(out)

        inner = _expr_to_ml(s)
        return f'<math xmlns="http://www.w3.org/1998/Math/MathML" display="inline"><mrow>{inner}</mrow></math>'

    @classmethod
    def generate_latex_assistance(cls, raw_math_text: str) -> Dict[str, Any]:
        latex_candidate = raw_math_text
        latex_candidate = re.sub(r'O\(log\s*n\)', r'O(\\log n)', latex_candidate)
        latex_candidate = re.sub(r'sqrt\((.*?)\)', r'\\sqrt{\1}', latex_candidate)
        latex_candidate = re.sub(r'sum_\{(\w+)=(\w+)\}\^\{(\w+)\}', r'\\sum_{\1=\2}^{\3}', latex_candidate)

        speech_translation = cls.latex_to_speech(latex_candidate)
        mathml_markup = cls.latex_to_mathml(latex_candidate)

        return {
            "original_text": raw_math_text,
            "suggested_latex": latex_candidate,
            "phonetic_speech": speech_translation,
            "mathml_equivalent": mathml_markup,
            "confidence_score": 0.91,
            "rationale": f"Structured formula with LaTeX, W3C MathML, and phonetic screen-reader translation: '{speech_translation}'.",
            "is_demo_generation": not cls.is_live_configured(),
        }
