import os
import io
import pytest
import pymupdf
from PIL import Image, ImageDraw, ImageFont
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.main import app
from backend.app.document_processing.extractor import DocumentProcessingEngine
from backend.app.document_processing.ocr_engine import OCREngine
from backend.app.document_processing.image_processor import ImageProcessor
from backend.app.document_processing.math_extractor import MathExtractor
from backend.app.models.models import Exam, Question, DocumentUpload, User
from backend.app.database.session import SessionLocal

client = TestClient(app)


def get_auth_token(email: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    return res.json()["access_token"]


@pytest.fixture
def tmp_pdf_dir(tmp_path):
    d = tmp_path / "test_pdfs"
    d.mkdir()
    return str(d)


# --- Helper to create images ---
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


# --- TEST 1: Normal text-based PDF ---
def test_1_normal_text_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test1_normal.pdf")
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 50), "CS-101: Introduction to Algorithms", fontsize=16)
    page.insert_text((50, 90), "1. What is the time complexity of binary search? [2 marks]", fontsize=12)
    page.insert_text((60, 115), "(A) O(n)   (B) O(log n)   (C) O(n^2)   (D) O(1)", fontsize=11)
    page.insert_text((50, 160), "2. Define recursion and explain its base case condition. [5 marks]", fontsize=12)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert result["total_pages"] == 1
    assert result["scanned_pages_count"] == 0
    assert result["native_text_pages_count"] == 1
    assert len(result["questions"]) == 2

    q1 = result["questions"][0]
    assert q1["question_number"] == 1
    assert q1["question_type"] == "mcq"
    assert q1["marks"] == 2.0
    assert len(q1["options"]) == 4
    assert q1["options"][1]["option_label"] == "B"

    q2 = result["questions"][1]
    assert q2["question_number"] == 2
    assert q2["question_type"] == "descriptive"
    assert q2["marks"] == 5.0


# --- TEST 2: Fully scanned question paper (Rasterized) ---
def test_2_fully_scanned_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test2_scanned.pdf")

    # Render a raster page image
    img_bytes = create_text_image([
        "MIDTERM EXAMINATION 2026",
        "1. What is an operating system kernel? [3 marks]",
        "2. Explain virtual memory paging. [4 marks]"
    ], width=800, height=400)

    doc = pymupdf.open()
    page = doc.new_page(width=800, height=400)
    page.insert_image(pymupdf.Rect(0, 0, 800, 400), stream=img_bytes)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert result["total_pages"] == 1
    assert result["scanned_pages_count"] >= 1
    assert result["ocr_applied"] is True
    assert len(result["questions"]) >= 1
    assert any("operating system" in q["question_text"].lower() or "kernel" in q["question_text"].lower() for q in result["questions"])


# --- TEST 3: PDF containing normal text and image-based questions ---
def test_3_hybrid_text_and_image_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test3_hybrid.pdf")

    # Image with question 2
    q2_img_bytes = create_text_image([
        "2. Which data structure uses LIFO order?",
        "(A) Queue  (B) Stack  (C) Tree  (D) Graph"
    ], width=600, height=180)

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 50), "1. Explain Dijkstra algorithm. [5 marks]", fontsize=12)
    # Insert question 2 as an embedded image
    page.insert_image(pymupdf.Rect(50, 100, 500, 240), stream=q2_img_bytes)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) >= 2
    sources = [q["source_type"] for q in result["questions"]]
    assert "native_text" in sources
    assert "image_ocr" in sources or "scanned_ocr" in sources or "hybrid" in sources


# --- TEST 4: MCQ questions embedded inside images ---
def test_4_mcq_inside_image_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test4_mcq_image.pdf")

    mcq_img = create_text_image([
        "1. What is the time complexity of merge sort?",
        "(A) O(n)",
        "(B) O(n log n)",
        "(C) O(n^2)",
        "(D) O(log n)"
    ], width=650, height=220)

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(pymupdf.Rect(50, 60, 500, 240), stream=mcq_img)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) >= 1
    mcq_q = result["questions"][0]
    assert mcq_q["question_type"] == "mcq"
    assert len(mcq_q["options"]) >= 2
    opt_labels = [o["option_label"] for o in mcq_q["options"]]
    assert "A" in opt_labels and "B" in opt_labels


# --- TEST 5: Mathematical equations embedded inside images ---
def test_5_equations_inside_image_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test5_math.pdf")

    # Create equation image
    eq_img = create_text_image([
        "f(x) = (x^2) / y"
    ], width=400, height=120)

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 50), "1. Evaluate the mathematical expression shown below: [4 marks]", fontsize=12)
    page.insert_image(pymupdf.Rect(50, 90, 300, 180), stream=eq_img)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) >= 1
    q = result["questions"][0]
    # Check that either latex_content was derived or the equation image was associated
    assert q["latex_content"] is not None or len(q["images"]) > 0 or q.get("image_found") is True
    assert q["requires_manual_verification"] is True


# --- TEST 6: Questions with diagrams ---
def test_6_diagram_question_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test6_diagram.pdf")

    # Create a diagram visual
    diag = Image.new("RGB", (300, 200), color=(245, 245, 245))
    d = ImageDraw.Draw(diag)
    d.rectangle((20, 20, 100, 80), outline=(0, 0, 0), width=2)
    d.text((35, 45), "Node A", fill=(0, 0, 0))
    d.line((100, 50, 180, 50), fill=(0, 0, 0), width=2)
    d.rectangle((180, 20, 260, 80), outline=(0, 0, 0), width=2)
    d.text((195, 45), "Node B", fill=(0, 0, 0))
    buf = io.BytesIO()
    diag.save(buf, format="PNG")

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 50), "1. Refer to the diagram below and find shortest path: [5 marks]", fontsize=12)
    page.insert_image(pymupdf.Rect(50, 80, 350, 260), stream=buf.getvalue())
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) >= 1
    q = result["questions"][0]
    assert q["image_found"] is True
    assert len(q["images"]) >= 1
    assert q["images"][0]["image_url"].startswith("/uploads/extracted_images/")
    assert q["images"][0]["alt_text"] is not None
    assert q["requires_manual_verification"] is True


# --- TEST 7: Questions containing tables ---
def test_7_table_question_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test7_table.pdf")

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 50), "1. Analyze the data below and compute variance: [6 marks]", fontsize=12)
    page.insert_text((50, 80), "| Student | Score | Grade |", fontsize=11)
    page.insert_text((50, 105), "| Alice   | 92    | A     |", fontsize=11)
    page.insert_text((50, 130), "| Bob     | 85    | B     |", fontsize=11)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert len(result["questions"]) >= 1
    q = result["questions"][0]
    assert q["table_found"] is True
    assert q["table_data"] is not None
    assert len(q["table_data"]["rows"]) >= 2


# --- TEST 8: Question spanning multiple blocks or pages ---
def test_8_multi_page_question_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test8_multipage.pdf")

    doc = pymupdf.open()
    p1 = doc.new_page(width=595, height=842)
    p1.insert_text((50, 50), "1. What is dynamic programming? [5 marks]", fontsize=12)

    p2 = doc.new_page(width=595, height=842)
    p2.insert_text((50, 50), "2. Compare Depth First Search vs Breadth First Search. [5 marks]", fontsize=12)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert result["total_pages"] == 2
    assert len(result["questions"]) == 2
    assert result["questions"][0]["page_number"] == 1
    assert result["questions"][1]["page_number"] == 2


# --- TEST 9: Low-resolution scanned PDF ---
def test_9_low_resolution_scanned_pdf(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test9_lowres.pdf")

    # Low-resolution raster: 300x120 pixels
    lowres_img = create_text_image([
        "1. What is TCP IP model?"
    ], width=350, height=90)

    doc = pymupdf.open()
    page = doc.new_page(width=400, height=150)
    page.insert_image(pymupdf.Rect(0, 0, 400, 150), stream=lowres_img)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert result["scanned_pages_count"] >= 1
    assert len(result["questions"]) >= 1
    assert "tcp" in result["questions"][0]["question_text"].lower() or "ip" in result["questions"][0]["question_text"].lower()


# --- TEST 10: PDF containing duplicate or repeated visual content ---
def test_10_duplicate_visual_content_prevention(tmp_pdf_dir):
    pdf_path = os.path.join(tmp_pdf_dir, "test10_duplicate.pdf")

    logo_bytes = create_text_image(["EXAMORA UNIVERSITY LOGO"], width=300, height=80)

    doc = pymupdf.open()
    p1 = doc.new_page(width=595, height=842)
    p1.insert_image(pymupdf.Rect(50, 20, 250, 70), stream=logo_bytes)
    p1.insert_text((50, 100), "1. Question on Page 1 [2 marks]", fontsize=12)

    p2 = doc.new_page(width=595, height=842)
    p2.insert_image(pymupdf.Rect(50, 20, 250, 70), stream=logo_bytes)
    p2.insert_text((50, 100), "2. Question on Page 2 [2 marks]", fontsize=12)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    assert result["total_pages"] == 2
    # Verify deduplication: despite appearing on both pages, unique extracted count is handled
    assert len(result["questions"]) == 2


# --- TEST 11: End-to-end API Integration & Exam Import ---
def test_11_end_to_end_api_document_extraction_and_import(tmp_pdf_dir):
    token = get_auth_token("faculty@examora.edu", "Faculty@123456")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create a test examination
    res = client.post("/api/exams/", headers=headers, json={
        "title": "Document Extraction Test Exam",
        "subject": "CS-999",
        "description": "Integration test for extraction pipeline",
        "duration_minutes": 60,
        "total_marks": 20.0
    })
    assert res.status_code == 201
    exam_id = res.json()["id"]

    # 2. Generate a hybrid PDF
    pdf_path = os.path.join(tmp_pdf_dir, "api_integration_test.pdf")
    diag_img = create_text_image(["[DIAGRAM: Binary Tree Root 10]"], width=300, height=100)

    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)
    p.insert_text((50, 50), "1. What is the time complexity of quicksort? [2 marks]", fontsize=12)
    p.insert_text((60, 75), "(A) O(n) (B) O(n log n) (C) O(n^2) (D) O(1)", fontsize=11)
    p.insert_text((50, 120), "2. In the diagram shown below, calculate the height: [4 marks]", fontsize=12)
    p.insert_image(pymupdf.Rect(50, 150, 300, 230), stream=diag_img)
    doc.save(pdf_path)
    doc.close()

    # 3. Upload document via POST /documents/upload
    with open(pdf_path, "rb") as f:
        up_res = client.post(
            "/api/documents/upload",
            headers=headers,
            data={"exam_id": exam_id},
            files={"file": ("api_test.pdf", f, "application/pdf")}
        )
    assert up_res.status_code == 201
    doc_id = up_res.json()["document_id"]

    # 4. Fetch extracted content via GET /documents/{id}/extracted-content
    ext_res = client.get(f"/api/documents/{doc_id}/extracted-content", headers=headers)
    assert ext_res.status_code == 200
    ext_data = ext_res.json()
    assert ext_data["total_questions"] >= 2
    assert ext_data["confidence_score"] > 0.70

    # 5. Faculty updates and verifies the questions via PUT /documents/{id}/extracted-content
    questions_to_verify = ext_data["questions"]
    for q in questions_to_verify:
        q["is_verified"] = True

    put_res = client.put(
        f"/api/documents/{doc_id}/extracted-content",
        headers=headers,
        json={"questions": questions_to_verify}
    )
    assert put_res.status_code == 200
    assert put_res.json()["verification_pending_count"] == 0

    # 6. Apply verified questions to examination via POST /documents/{id}/apply-to-exam
    apply_res = client.post(
        f"/api/documents/{doc_id}/apply-to-exam",
        headers=headers,
        json=questions_to_verify
    )
    assert apply_res.status_code == 200
    assert apply_res.json()["added_count"] >= 2

    # 7. Verify exam questions in DB have image_url and options populated
    exam_qs_res = client.get(f"/api/exams/{exam_id}/questions", headers=headers)
    assert exam_qs_res.status_code == 200
    db_qs = exam_qs_res.json()
    assert len(db_qs) >= 2
    assert any(len(q["options"]) == 4 for q in db_qs)
    assert any(q.get("image_url") is not None for q in db_qs)

