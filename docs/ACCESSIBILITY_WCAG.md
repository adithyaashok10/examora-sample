# Examora Accessibility Engine & WCAG 2.2 Conformance Guide

Examora is designed around **WCAG 2.2 Level AA** accessibility principles and **WAI-ARIA** authoring practices to guarantee equitable academic evaluations for students with visual impairments.

---

## 1. Supported Visual Disability Profiles

### Profile A: Blind Mode
- **Screen Reader Compatibility:** Strict semantic hierarchy (`<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`, `<h1>`-`<h3>`, `role="radiogroup"`, `role="math"`).
- **Mathematical Speech Rendering:** Equations formatted in LaTeX are rendered with hidden speech-synthesized descriptive text (e.g. `aria-label="T of n equals 2 times T of n over 2 plus Big-O of n"`).
- **Keyboard Navigation:** 100% of the interface is operable without a mouse. Skip link (`#main-content`) is available on every screen.
- **Audio Announcements:** Timer milestones (10m, 5m, 1m) and accommodation switches are spoken via Web Speech API.

### Profile B: Low Vision Mode
- **Font Scaling:** 4-tier CSS variables scaling typography up to 175% (`1.875rem`) with proportionate line-heights without horizontal clipping.
- **High-Contrast Themes:**
  - Pure High-Contrast (Black `#000000` background with pure white text and yellow focus rings).
  - Yellow-on-Black (High luminance contrast favored by low-vision clinical guidelines).
- **Interactive Reading Ruler:** Mouse-following horizontal guideline providing visual focus and line tracking.
- **Visible Focus Rings:** 3px thick high-contrast focus rings (`outline: 3px solid #0284c7; outline-offset: 3px`) conforming to WCAG 2.4.11 / 2.4.13.

### Profile C: Color Blind Mode
- **Sensory & Color Dependency Elimination:** Questions cannot rely exclusively on color (e.g. "Select the red curve").
- **Dual Coding:** All charts and options use dual identifiers (letters, dashed vs solid lines, hatch patterns, or geometric shapes).
- **Accommodations for Protanopia, Deuteranopia, and Tritanopia:** Visual markers remain distinguishable in grayscale.

---

## 2. Deterministic Accessibility Validation Rules

The validation engine evaluates 8 distinct WCAG categories:

| Category | Checks Evaluated | WCAG 2.2 Guideline | Severity |
| :--- | :--- | :--- | :--- |
| **Images** | Missing alt text, placeholder descriptions (`"img"`, `"pic"`), missing diagram structure | WCAG 1.1.1 Non-text Content | Critical / High |
| **Mathematics** | Raw ASCII equations lacking LaTeX or MathML semantic speech markup | WCAG 1.3.1 Info & Relationships, 4.1.2 Name, Role, Value | High |
| **Tables** | Data tables lacking header `<th>` rows or missing row associations | WCAG 1.3.1 Info and Relationships | High |
| **Color Contrast** | Prompts instructing students to identify items solely by chromatic color | WCAG 1.4.1 Use of Color | High |
| **Headings & Structure** | Missing page H1 titles, non-sequential question numbering | WCAG 2.4.2 Page Titled, 1.3.2 Meaningful Sequence | Critical / Medium |
| **Keyboard** | Interactive controls without keyboard bindings or inadequate MCQ option counts | WCAG 2.1.1 Keyboard, 4.1.2 Name, Role, Value | High |
| **Links** | Ambiguous anchor wording (`"click here"`, `"read more"`) | WCAG 2.4.4 Link Purpose | Medium |
| **Readability** | Run-on sentences without punctuation (>60 words) | WCAG 3.1.5 Reading Level | Low / Info |

---

## 3. Scoring Engine Formula

The accessibility score is calculated using category weights and severity penalties:

$$S_{\text{raw}} = \sum_{c=1}^{N} \left(\frac{\text{Passed Checks}_c}{\text{Total Checks}_c}\right) \times W_c$$

Where weights are distributed:
- Images: 20%
- Mathematics: 15%
- Color Contrast: 15%
- Document Headings: 15%
- Tables: 10%
- Keyboard Navigation: 10%
- Text Readability: 10%
- Hyperlinks: 5%

### Severity Penalties
A penalty is deducted from the raw score based on unmitigated issues:
$$\text{Penalty} = (12 \times N_{\text{critical}}) + (6 \times N_{\text{high}}) + (2.5 \times N_{\text{medium}}) + (1 \times N_{\text{low}})$$
$$\text{Final Score} = \max\left(0, \min\left(100, S_{\text{raw}} - 0.4 \times \text{Penalty}\right)\right)$$

### Publication Gate Rule
An examination **cannot be published** if any **Critical** severity barrier remains unresolved, preventing inaccessible assessments from reaching vulnerable students.
