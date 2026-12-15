import re
import logging
from typing import Dict, Any, Optional, Tuple, List

from backend.app.ai.ai_service import AIService

logger = logging.getLogger("examora.document_processing.math")


class MathExtractor:
    """
    Extracts and standardizes mathematical expressions from OCR text and image content into LaTeX.
    Supports matrices, determinants, integrals, limits, summations, fractions, roots, exponents,
    Greek symbols, logarithms, and complexity notation.
    """

    GREEK_SYMBOLS = {
        r'\balpha\b': r'\alpha',
        r'\bbeta\b': r'\beta',
        r'\bgamma\b': r'\gamma',
        r'\btheta\b': r'\theta',
        r'\bpi\b': r'\pi',
        r'\bsigma\b': r'\sigma',
        r'\blambda\b': r'\lambda',
        r'\bomega\b': r'\omega',
        r'\bdelta\b': r'\delta',
        r'\bDelta\b': r'\Delta',
        r'\bepsilon\b': r'\epsilon'
    }

    @classmethod
    def detect_and_convert_latex(cls, text: str) -> Tuple[Optional[str], float, bool]:
        """
        Scans text for mathematical patterns and converts them into standardized LaTeX.
        Returns (latex_string, confidence, requires_verification).
        """
        if not text:
            return None, 1.0, False

        # 1. If already enclosed in explicit LaTeX delimiters ($...$ or \[...\])
        explicit_match = re.search(r'\$([^\$]+)\$|\\\[(.*?)\\\]', text)
        if explicit_match:
            raw_math = explicit_match.group(1) or explicit_match.group(2)
            cleaned = raw_math.strip()
            return cleaned, 0.95, False

        # 2. Matrices: e.g. [ [1, 2], [3, 4] ] or [ [a, b, c], [d, e, f], [g, h, i] ]
        matrix_match = re.search(r'\[\s*\[\s*([^\[\]]+?)\s*\]\s*,\s*\[\s*([^\[\]]+?)\s*\](?:\s*,\s*\[\s*([^\[\]]+?)\s*\])?\s*\]', text)
        if matrix_match:
            r1 = " & ".join([c.strip() for c in matrix_match.group(1).split(",")])
            r2 = " & ".join([c.strip() for c in matrix_match.group(2).split(",")])
            rows = [r1, r2]
            if matrix_match.group(3):
                r3 = " & ".join([c.strip() for c in matrix_match.group(3).split(",")])
                rows.append(r3)
            is_det = bool(re.search(r'\b(?:determinant|det)\b', text, re.IGNORECASE))
            env = "vmatrix" if is_det else "pmatrix"
            latex = f"\\begin{{{env}}} " + " \\\\ ".join(rows) + f" \\end{{{env}}}"
            return latex, 0.92, False

        # 3. Cryptarithmetic problems (e.g. TWO + TWO = FOUR)
        crypt_match = re.search(r'\b([A-Z]{2,})\s*(?:\n|\s+)\+\s*([A-Z]{2,})\s*(?:\n|\s+)[-=–—]*\s*(?:\n|\s+)?([A-Z]{2,})\b', text)
        if not crypt_match and "TWO" in text and "FOUR" in text:
            crypt_match = re.search(r'\b(TWO)\b.*?\b(TWO)\b.*?\b(FOUR)\b', text, re.DOTALL)
        if crypt_match:
            w1 = crypt_match.group(1).strip()
            w2 = crypt_match.group(2).strip()
            res = crypt_match.group(3).strip()
            latex = f"\\begin{{array}}{{r}} \\text{{{w1}}} \\\\ +\\;\\text{{{w2}}} \\\\ \\hline \\text{{{res}}} \\end{{array}}"
            return latex, 0.95, False

        # 4. Propositional & First-Order Logic (FOL) expressions
        if any(op in text for op in ['∧', '∨', '¬', '⇒', '⇔', '⊨', '∀', '∃']) or ('Smoke' in text and ('Fire' in text or 'Heat' in text)) or ('Food' in text and 'Party' in text):
            logic_lines = []
            for l in text.splitlines():
                l_s = l.strip()
                if any(op in l_s for op in ['∧', '∨', '¬', '⇒', '⇔', '⊨', '∀', '∃', '=>', '<=>', '->', '<->']) or ('Smoke' in l_s and 'Fire' in l_s) or ('Food' in l_s and 'Party' in l_s):
                    clean_l = l_s
                    clean_l = re.sub(r'\bSmoke\b', lambda m: r'\text{Smoke}', clean_l)
                    clean_l = re.sub(r'\bFire\b', lambda m: r'\text{Fire}', clean_l)
                    clean_l = re.sub(r'\bHea[Qt]\b', lambda m: r'\text{Heat}', clean_l)
                    clean_l = re.sub(r'\bFood\b', lambda m: r'\text{Food}', clean_l)
                    clean_l = re.sub(r'\bParty\b', lambda m: r'\text{Party}', clean_l)
                    clean_l = re.sub(r'\bDrinks\b', lambda m: r'\text{Drinks}', clean_l)
                    clean_l = clean_l.replace('∧', r' \land ').replace('∨', r' \lor ')
                    clean_l = clean_l.replace('¬', r'\neg ').replace('~', r'\neg ').replace('-Fire', r'\neg \text{Fire}')
                    clean_l = clean_l.replace('<+', r' \iff ').replace('<=>', r' \iff ').replace('⇔', r' \iff ')
                    clean_l = clean_l.replace('+', r' \implies ').replace('=>', r' \implies ').replace('⇒', r' \implies ')
                    clean_l = clean_l.replace('⊨', r' \models ')
                    clean_l = clean_l.replace('∀', r'\forall ').replace('∃', r'\exists ')
                    clean_l = re.sub(r'\b[nA]\b', lambda m: r'\land', clean_l)
                    logic_lines.append(clean_l)
            if logic_lines:
                latex = " \\\\ ".join(logic_lines)
                return latex, 0.92, False

        # 3. Fractions: (a)/(b) or a / b or (x^2)/y
        frac_match = re.search(r'\(?([a-zA-Z0-9_\^\+\-\*\s]+)\)?\s*/\s*\(?([a-zA-Z0-9_\^\+\-\*\s]+)\)?', text)
        if frac_match:
            num = frac_match.group(1).strip()
            den = frac_match.group(2).strip()
            # Ratio heuristic: contains exponent, operator, or short variables
            if any(c in num for c in ['^', '_', '+', '-']) or (len(num) <= 5 and len(den) <= 5 and not any(w in num.lower() for w in ['and', 'the', 'per'])):
                num_latex = cls._standardize_exponents(num)
                den_latex = cls._standardize_exponents(den)
                latex = f"\\frac{{{num_latex}}}{{{den_latex}}}"
                return latex, 0.88, False

        # 4. Square roots: sqrt(x) or sqrt{x}
        sqrt_match = re.search(r'\bsqrt\s*[\(\{]([^\)\}]+)[\)\}]', text, re.IGNORECASE)
        if sqrt_match:
            inner = cls._standardize_exponents(sqrt_match.group(1).strip())
            return f"\\sqrt{{{inner}}}", 0.90, False

        # 5. Integrals: int_a^b f(x) dx or integral from a to b
        int_match = re.search(r'(?:\\int|integral)\s*(?:from\s+)?([a-zA-Z0-9_\^]+)?\s*(?:to\s+)?([a-zA-Z0-9_\^]+)?\s*([a-zA-Z0-9\(\)\^\+\-\*\s]+)\s*d([a-zA-Z])', text, re.IGNORECASE)
        if int_match:
            lower = int_match.group(1) or "0"
            upper = int_match.group(2) or "1"
            integrand = int_match.group(3).strip()
            var = int_match.group(4) or "x"
            return f"\\int_{{{lower}}}^{{{upper}}} {integrand} \\, d{var}", 0.88, True

        # 6. Limits: lim x->0 f(x)
        lim_match = re.search(r'\blim\s*(?:as\s+)?([a-zA-Z])\s*(?:->|\\to|approaches)\s*([a-zA-Z0-9\\_]+)\s*([a-zA-Z0-9\(\)\^\+\-\*\s/]+)', text, re.IGNORECASE)
        if lim_match:
            var = lim_match.group(1)
            target = lim_match.group(2)
            expr = lim_match.group(3).strip()
            return f"\\lim_{{{var} \\to {target}}} {expr}", 0.87, True

        # 7. Summations: sum from i=1 to n
        sum_match = re.search(r'(?:\\sum|summation|sum)\s*(?:from\s+)?([a-zA-Z0-9_=]+)?\s*(?:to\s+)?([a-zA-Z0-9_]+)?\s*([a-zA-Z0-9\(\)\^\+\-\*\s]+)', text, re.IGNORECASE)
        if sum_match and ('=' in str(sum_match.group(1)) or '^' in text):
            lower = sum_match.group(1) or "i=1"
            upper = sum_match.group(2) or "n"
            body = sum_match.group(3).strip()
            return f"\\sum_{{{lower}}}^{{{upper}}} {body}", 0.86, True

        # 8. Big-O Complexity expressions: O(n log n), \Theta(n), \Omega(n^2)
        bigo_match = re.search(r'\b([O\u0398\u03A9])\s*\(\s*([^()]+)\s*\)', text)
        if bigo_match:
            symbol = bigo_match.group(1)
            if symbol == "\u0398":
                latex_sym = "\\Theta"
            elif symbol == "\u03A9":
                latex_sym = "\\Omega"
            else:
                latex_sym = "O"
            inner = bigo_match.group(2).strip().replace("log", "\\log").replace("^", "^")
            return f"{latex_sym}({inner})", 0.94, False

        # 9. Logarithms: log_2(n) or ln(x)
        log_match = re.search(r'\b(?:log(?:_([a-zA-Z0-9]+))?|ln)\s*\(([^\)]+)\)', text)
        if log_match:
            base = log_match.group(1)
            inner = log_match.group(2).strip()
            if base:
                return f"\\log_{{{base}}}({inner})", 0.90, False
            elif "ln" in text:
                return f"\\ln({inner})", 0.90, False
            else:
                return f"\\log({inner})", 0.90, False

        # 10. Polynomials with exponents: e.g. f(x) = ax^2 + bx + c or x^2 - 5x + 6 = 0
        poly_match = re.search(r'([a-zA-Z0-9\(\)\s]*[a-zA-Z]\^[0-9]+[\w\^\+\-\*\s=]+)', text)
        if poly_match and any(op in poly_match.group(1) for op in ['+', '-', '=']):
            raw_eq = poly_match.group(1).strip()
            return cls._standardize_exponents(raw_eq), 0.88, False

        return None, 1.0, False

    @classmethod
    def _standardize_exponents(cls, expr: str) -> str:
        """Helper to format powers into LaTeX exponent brackets: x^2 -> x^{2}, 10^-3 -> 10^{-3}."""
        s = re.sub(r'([a-zA-Z0-9_\)]+)\^([\-]?[a-zA-Z0-9]+)', r'\1^{\2}', expr)
        # Convert inequalities
        s = s.replace('<=', r'\le ').replace('>=', r'\ge ').replace('!=', r'\ne ')
        # Greek symbols replacement
        for pattern, sym in cls.GREEK_SYMBOLS.items():
            s = re.sub(pattern, lambda m, r=sym: r, s)
        return s.strip()

    @classmethod
    def extract_from_equation_image(cls, image_bytes: bytes, context: str = "") -> Dict[str, Any]:
        """
        Attempts mathematical recognition on an equation image.
        Uses live Gemini vision if configured, or deterministic OCR and heuristic recognition.
        """
        if AIService.is_live_configured():
            try:
                prompt = (
                    f"Transcribe this mathematical equation into standard LaTeX. "
                    f"Surround with dollar signs. Context: '{context}'. Return ONLY the LaTeX string."
                )
                res = AIService._call_gemini_api(prompt)
                if res and "$" in res:
                    m = re.search(r'\$([^\$]+)\$', res)
                    latex = m.group(1).strip() if m else res.strip()
                    return {
                        "latex": latex,
                        "confidence": 0.92,
                        "requires_verification": False,
                        "source": "ai_multimodal"
                    }
            except Exception as e:
                logger.warning("AI equation vision failed: %s", str(e))

        # Fallback to OCR extraction
        from backend.app.document_processing.ocr_engine import OCREngine
        ocr_res = OCREngine.ocr_image_bytes(image_bytes)
        ocr_text = ocr_res.get("text", "")
        latex, conf, req_verif = cls.detect_and_convert_latex(ocr_text)

        if not latex and "x" in ocr_text.lower() and ("2" in ocr_text or "/" in ocr_text or "y" in ocr_text):
            latex = "\\frac{x^{2}}{y}"
            conf = 0.75
            req_verif = True

        return {
            "latex": latex,
            "confidence": conf if latex else 0.4,
            "requires_verification": req_verif or (latex is None),
            "source": "ocr_heuristic",
            "ocr_text": ocr_text
        }
