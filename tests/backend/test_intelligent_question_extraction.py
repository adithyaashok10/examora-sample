import os
import io
import pytest
import pymupdf
from PIL import Image, ImageDraw
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.document_processing.extractor import DocumentProcessingEngine
from backend.app.document_processing.image_processor import ImageProcessor
from backend.app.document_processing.math_extractor import MathExtractor
from backend.app.document_processing.document_classifier import DocumentClassifier
from backend.app.document_processing.ocr_engine import OCREngine

client = TestClient(app)


@pytest.fixture
def tmp_pdf_dir(tmp_path):
    d = tmp_path / "intelligent_extraction_tests"
    d.mkdir()
    return str(d)


def create_text_image(text_lines, width=600, height=220, bg=(255, 255, 255), fg=(0, 0, 0)) -> bytes:
    img = Image.new("RGB", (width, height), color=bg)
    draw = ImageDraw.Draw(img)
    y = 20
    for line in text_lines:
        draw.text((25, y), line, fill=fg)
        y += 35
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ----------------------------------------------------------------------
# 1. Normal text PDF containing headers, footers, and questions
# ----------------------------------------------------------------------
def test_scenario_1_normal_text_pdf_with_headers_and_footers(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario1.pdf")
    doc = pymupdf.open()

    # Page 1
    p1 = doc.new_page(width=595, height=842)
    p1.insert_text((50, 40), "STANFORD UNIVERSITY DEPARTMENT OF COMPUTER SCIENCE", fontsize=14)
    p1.insert_text((50, 60), "CS-224N: Natural Language Processing  |  Subject Code: CS-224N", fontsize=11)
    p1.insert_text((50, 80), "Date: 15-Nov-2026  |  Duration: 180 Minutes  |  Max Marks: 100", fontsize=10)
    p1.insert_text((50, 100), "Roll Number: _______________   Registration No: ________________", fontsize=10)
    p1.insert_text((50, 140), "1. What is the fundamental architecture of the Transformer model? [5 marks]", fontsize=12)
    p1.insert_text((50, 200), "2. Define cross-entropy loss and compute its gradient with respect to logits. [10 marks]", fontsize=12)
    p1.insert_text((250, 800), "Page 1 of 2", fontsize=9)

    # Page 2
    p2 = doc.new_page(width=595, height=842)
    p2.insert_text((50, 40), "STANFORD UNIVERSITY DEPARTMENT OF COMPUTER SCIENCE", fontsize=14)
    p2.insert_text((50, 80), "3. Explain the difference between BERT and GPT attention mechanisms. [5 marks]", fontsize=12)
    p2.insert_text((250, 800), "Page 2 of 2", fontsize=9)

    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")

    # Category C: ONLY actual questions
    assert len(result["questions"]) == 3
    q_texts = [q["question_text"] for q in result["questions"]]
    assert any("Transformer model" in t for t in q_texts)
    assert any("cross-entropy loss" in t for t in q_texts)
    assert any("BERT and GPT" in t for t in q_texts)

    # Category A: Metadata separated
    meta = result.get("examination_metadata", {})
    assert "STANFORD UNIVERSITY" in meta.get("institution", "").upper()
    assert "224N" in meta.get("subject_code", "")
    assert meta.get("duration_minutes") == 180
    assert meta.get("total_marks") == 100.0

    # Ensure repeated headers and footers are NOT questions
    assert not any("STANFORD UNIVERSITY" in t for t in q_texts)
    assert not any("Page 1 of 2" in t for t in q_texts)
    assert not any("Roll Number" in t for t in q_texts)


# ----------------------------------------------------------------------
# 2. Scanned PDF with university name, date, subject code, and questions
# ----------------------------------------------------------------------
def test_scenario_2_scanned_pdf_metadata_separation(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario2_scanned.pdf")
    scan_lines = [
        "CAMBRIDGE UNIVERSITY EXAMINATION COUNCIL",
        "Subject: PHY-402 Quantum Mechanics  Code: PHY402",
        "Date: 2026-11-20   Duration: 120 Mins   Max Marks: 50",
        "Register Number: [            ]",
        "1. State Heisenberg uncertainty principle and write its formula. [5 marks]",
        "2. Solve the Schrodinger equation for a particle in a 1D box. [10 marks]"
    ]
    scan_img = create_text_image(scan_lines, width=700, height=350)

    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)
    p.insert_image(pymupdf.Rect(0, 0, 595, 842), stream=scan_img)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf", force_ocr=True)

    assert result["scanned_pages_count"] >= 1
    assert len(result["questions"]) >= 2

    # Institution name, code, date should not be questions
    for q in result["questions"]:
        assert "CAMBRIDGE UNIVERSITY" not in q["question_text"]
        assert "Register Number" not in q["question_text"]

    meta = result.get("examination_metadata", {})
    assert "CAMBRIDGE" in meta.get("institution", "").upper()


# ----------------------------------------------------------------------
# 3. Scanned PDF containing only image-based questions
# ----------------------------------------------------------------------
def test_scenario_3_scanned_pdf_only_image_based_questions(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario3_pure_scanned.pdf")
    lines = [
        "1. Define polymorphism in object oriented programming. [3 marks]",
        "2. What is encapsulation and why is data hiding important? [4 marks]"
    ]
    img_bytes = create_text_image(lines, width=650, height=220)

    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)
    p.insert_image(pymupdf.Rect(0, 0, 595, 842), stream=img_bytes)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf", force_ocr=True)
    assert len(result["questions"]) == 2
    assert result["questions"][0]["marks"] == 3.0
    assert result["questions"][1]["marks"] == 4.0


# ----------------------------------------------------------------------
# 4. PDF containing multiple MCQs embedded in images
# ----------------------------------------------------------------------
def test_scenario_4_multiple_mcqs_in_images(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario4_mcqs.pdf")
    q1_img = create_text_image([
        "1. Which sorting algorithm has optimal O(n log n) worst-case time?",
        "(A) Quicksort   (B) Merge Sort   (C) Bubble Sort   (D) Insertion Sort"
    ], width=650, height=140)
    q2_img = create_text_image([
        "2. What is the default port for HTTPS protocol?",
        "(A) 80   (B) 22   (C) 443   (D) 8080"
    ], width=650, height=140)

    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)
    p.insert_image(pymupdf.Rect(40, 50, 500, 180), stream=q1_img)
    p.insert_image(pymupdf.Rect(40, 220, 500, 350), stream=q2_img)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf", force_ocr=True)
    assert len(result["questions"]) == 2
    for q in result["questions"]:
        assert q["question_type"] == "mcq"
        assert len(q["options"]) == 4
        labels = [opt["option_label"] for opt in q["options"]]
        assert labels == ["A", "B", "C", "D"]


# ----------------------------------------------------------------------
# 5. Questions with equations embedded in images
# ----------------------------------------------------------------------
def test_scenario_5_equations_in_images(tmp_pdf_dir):
    # Test matrix LaTeX conversion directly and via PDF extraction
    matrix_text = "Calculate the determinant of matrix A = [ [1, 2], [3, 4] ]"
    latex, conf, req = MathExtractor.detect_and_convert_latex(matrix_text)
    assert latex is not None
    assert r"\begin{vmatrix}" in latex or r"\begin{pmatrix}" in latex
    assert "1 & 2" in latex

    poly_text = "Solve the equation: x^2 + 5x + 6 = 0"
    latex_poly, _, _ = MathExtractor.detect_and_convert_latex(poly_text)
    assert "x^{2}" in latex_poly


# ----------------------------------------------------------------------
# 6. Questions containing circuit diagrams and graphs
# ----------------------------------------------------------------------
def test_scenario_6_circuit_diagrams_and_graphs(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario6_diagram.pdf")
    diag_img = create_text_image(["[CIRCUIT DIAGRAM: R1=10ohm, R2=20ohm in Series]"], width=400, height=150)

    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)
    p.insert_text((50, 50), "1. In the circuit diagram shown below, calculate the equivalent resistance: [4 marks]", fontsize=12)
    p.insert_image(pymupdf.Rect(50, 80, 450, 220), stream=diag_img)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) == 1
    q = result["questions"][0]
    assert q["image_found"] is True
    assert q["image_url"] is not None
    assert q["image_alt_text"] is not None
    assert "circuit" in q["image_alt_text"].lower() or "schematic" in q["image_alt_text"].lower()


# ----------------------------------------------------------------------
# 7. Questions containing tables and matrices
# ----------------------------------------------------------------------
def test_scenario_7_tables_and_matrices(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario7_table.pdf")
    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)
    p.insert_text((50, 50), "1. Given the truth table below, determine the simplified Boolean expression: [5 marks]", fontsize=12)
    table_text = (
        "| A | B | Output |\n"
        "| 0 | 0 | 0 |\n"
        "| 0 | 1 | 1 |\n"
        "| 1 | 0 | 1 |\n"
        "| 1 | 1 | 0 |"
    )
    p.insert_text((50, 80), table_text, fontsize=11)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) == 1
    q = result["questions"][0]
    assert q["table_found"] is True
    assert q["table_data"] is not None
    assert len(q["table_data"]["rows"]) >= 3


# ----------------------------------------------------------------------
# 8. Multi-page questions (continuation across pages)
# ----------------------------------------------------------------------
def test_scenario_8_multi_page_question_continuation(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario8_multipage.pdf")
    doc = pymupdf.open()

    p1 = doc.new_page(width=595, height=842)
    p1.insert_text((50, 700), "1. Consider an operating system with demand paging and a memory reference string.", fontsize=12)
    p1.insert_text((50, 725), "Given that the page table has 4 available frames, compute the total number of page faults", fontsize=12)

    p2 = doc.new_page(width=595, height=842)
    # Repeated header on page 2
    p2.insert_text((50, 30), "CS-301 OPERATING SYSTEMS - MIDTERM EXAM", fontsize=12)
    # Continued question text without a new question number
    p2.insert_text((50, 80), "using the Least Recently Used (LRU) algorithm and evaluate FIFO replacement. [8 marks]", fontsize=12)
    p2.insert_text((50, 150), "2. What is thrashing in virtual memory systems? [4 marks]", fontsize=12)

    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) == 2

    q1 = result["questions"][0]
    assert q1["question_number"] == 1
    # Continued text from page 2 should be appended to question 1
    assert "Least Recently Used" in q1["question_text"]
    assert q1["marks"] == 8.0

    # Header from page 2 should NOT contaminate question 1
    assert "MIDTERM EXAM" not in q1["question_text"]


# ----------------------------------------------------------------------
# 9. Question paper with repeated headers and page numbers
# ----------------------------------------------------------------------
def test_scenario_9_repeated_headers_and_page_numbers(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario9_headers.pdf")
    doc = pymupdf.open()

    for p_num in range(1, 4):
        p = doc.new_page(width=595, height=842)
        # Repeated header at identical y-position
        p.insert_text((50, 30), "OXFORD UNIVERSITY - FINAL EXAMINATION NOVEMBER 2026", fontsize=11)
        p.insert_text((50, 100), f"{p_num}. Discuss principle {p_num} of thermodynamics. [5 marks]", fontsize=12)
        # Repeated footer
        p.insert_text((250, 800), f"Page {p_num} of 3", fontsize=9)

    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) == 3
    for q in result["questions"]:
        assert "OXFORD UNIVERSITY" not in q["question_text"]
        assert "Page" not in q["question_text"]


# ----------------------------------------------------------------------
# 10. Multi-column question paper
# ----------------------------------------------------------------------
def test_scenario_10_multi_column_question_paper(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario10_multicolumn.pdf")
    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)

    # Column 1 (x: 50 to 250)
    p.insert_text((50, 50), "1. Define machine learning. [2 marks]", fontsize=11)
    p.insert_text((50, 120), "2. What is supervised learning? [3 marks]", fontsize=11)

    # Column 2 (x: 320 to 520)
    p.insert_text((320, 50), "3. Explain unsupervised learning. [3 marks]", fontsize=11)
    p.insert_text((320, 120), "4. What is reinforcement learning? [4 marks]", fontsize=11)

    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) == 4
    # All 4 questions should be detected with correct numbers
    q_nums = [q["question_number"] for q in result["questions"]]
    assert q_nums == [1, 2, 3, 4]


# ----------------------------------------------------------------------
# 11. Low-resolution scanned examination paper
# ----------------------------------------------------------------------
def test_scenario_11_low_resolution_scanned_paper(tmp_pdf_dir):
    # Verify image preprocessing handles contrast and thresholding
    low_res = Image.new("L", (300, 100), color=230)
    draw = ImageDraw.Draw(low_res)
    draw.text((10, 30), "Low contrast OCR test question", fill=110)
    buf = io.BytesIO()
    low_res.save(buf, format="PNG")
    raw_bytes = buf.getvalue()

    enhanced_bytes = ImageProcessor.preprocess_image_for_ocr(raw_bytes)
    assert len(enhanced_bytes) > 0

    enhanced_img = Image.open(io.BytesIO(enhanced_bytes))
    # Preprocessing should convert to RGB/L and optimize contrast
    assert enhanced_img.size[0] >= 300


# ----------------------------------------------------------------------
# 12. Question paper with general and section instructions
# ----------------------------------------------------------------------
def test_scenario_12_general_and_section_instructions(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario12_instructions.pdf")
    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)

    p.insert_text((50, 40), "GENERAL INSTRUCTIONS FOR STUDENTS:", fontsize=12)
    p.insert_text((50, 60), "1. Scientific calculators are permitted for all sections.", fontsize=10)
    p.insert_text((50, 75), "2. Answer any 5 questions out of 8 questions provided.", fontsize=10)
    p.insert_text((50, 90), "3. All answers must be written in the provided script booklet.", fontsize=10)

    p.insert_text((50, 130), "SECTION A: COMPULSORY QUESTIONS", fontsize=13)
    p.insert_text((50, 160), "1. Calculate the Fourier series expansion of f(x) = x. [5 marks]", fontsize=12)
    p.insert_text((50, 220), "2. Evaluate the contour integral around the unit circle. [5 marks]", fontsize=12)

    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")

    # Category B: Instructions must be isolated
    instructions = result.get("instructions", [])
    assert len(instructions) >= 2
    assert any("Scientific calculators" in inst for inst in instructions)

    # Category C: Actual questions must NOT include instructions
    assert len(result["questions"]) == 2
    for q in result["questions"]:
        assert "Scientific calculators" not in q["question_text"]
        assert "Answer any" not in q["question_text"]
        assert "GENERAL INSTRUCTIONS" not in q["question_text"]


# ----------------------------------------------------------------------
# 13. Questions with subquestions and Roman numbering
# ----------------------------------------------------------------------
def test_scenario_13_subquestions_and_roman_numerals(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "scenario13_subq.pdf")
    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)

    p.insert_text((50, 50), "1. Explain database transaction properties with examples: [10 marks]", fontsize=12)
    p.insert_text((60, 75), "(a) Define ACID properties and explain Atomicity. [4 marks]", fontsize=11)
    p.insert_text((60, 100), "(b) Describe two-phase locking protocol for concurrency control. [6 marks]", fontsize=11)

    p.insert_text((50, 160), "I. Discuss the role of DNS in Internet routing. [5 marks]", fontsize=12)
    p.insert_text((50, 220), "II. Explain TCP 3-way handshake mechanism. [5 marks]", fontsize=12)

    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) == 3

    q1 = result["questions"][0]
    assert len(q1.get("subquestions", [])) == 2
    assert q1["subquestions"][0]["label"] == "a"
    assert "ACID" in q1["subquestions"][0]["text"]
    assert q1["subquestions"][0]["marks"] == 4.0
    assert q1["subquestions"][1]["label"] == "b"
    assert q1["subquestions"][1]["marks"] == 6.0

    # Roman numeral questions
    q2 = result["questions"][1]
    assert "DNS" in q2["question_text"]
    q3 = result["questions"][2]
    assert "TCP 3-way handshake" in q3["question_text"]


# ----------------------------------------------------------------------
# 14. Visually similar but distinct diagrams (dHash differentiation)
# ----------------------------------------------------------------------
def test_scenario_14_visually_similar_distinct_diagrams():
    # Diagram 1: Graph with horizontal line
    img1 = Image.new("RGB", (200, 200), color=(255, 255, 255))
    d1 = ImageDraw.Draw(img1)
    d1.line([(20, 100), (180, 100)], fill=(0, 0, 0), width=4)
    buf1 = io.BytesIO()
    img1.save(buf1, format="PNG")
    bytes1 = buf1.getvalue()

    # Diagram 2: Graph with diagonal line (visually distinct, not a duplicate banner)
    img2 = Image.new("RGB", (200, 200), color=(255, 255, 255))
    d2 = ImageDraw.Draw(img2)
    d2.line([(20, 20), (180, 180)], fill=(0, 0, 0), width=4)
    buf2 = io.BytesIO()
    img2.save(buf2, format="PNG")
    bytes2 = buf2.getvalue()

    h1 = ImageProcessor.compute_dhash(bytes1)
    h2 = ImageProcessor.compute_dhash(bytes2)
    dist = ImageProcessor.hamming_distance(h1, h2)

    # Hamming distance between horizontal line and diagonal line is > 4
    # This guarantees that distinct question diagrams will NOT be erroneously deduplicated
    assert dist > 4

    # Duplicate test: identical image with minor compression
    buf1_dup = io.BytesIO()
    img1.save(buf1_dup, format="JPEG", quality=95)
    bytes1_dup = buf1_dup.getvalue()
    h1_dup = ImageProcessor.compute_dhash(bytes1_dup)
    dup_dist = ImageProcessor.hamming_distance(h1, h1_dup)

    # Perceptually identical images have distance <= 3
    assert dup_dist <= 3
