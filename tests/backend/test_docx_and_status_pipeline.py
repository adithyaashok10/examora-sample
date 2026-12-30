import io
import uuid
import docx
from docx.shared import Inches
from PIL import Image, ImageDraw
import pymupdf
from fastapi.testclient import TestClient

from backend.app.main import app

client = TestClient(app)


def _faculty_headers() -> dict:
    res = client.post(
        "/api/auth/login",
        json={"email": "faculty@examora.edu", "password": "Faculty@123456"},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_draft_exam(headers: dict, title: str) -> int:
    res = client.post(
        "/api/exams",
        headers=headers,
        json={
            "title": title,
            "subject": "CST401",
            "duration_minutes": 90,
            "total_marks": 50.0,
            "passing_marks": 20.0,
        },
    )
    assert res.status_code == 201
    return res.json()["id"]


def _make_diagram_png_bytes(color=(20, 90, 210), size=(240, 160)) -> bytes:
    img = Image.new("RGB", size, (255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, size[0] - 20, size[1] - 20], outline=color, width=5)
    draw.line([20, size[1] // 2, size[0] - 20, size[1] // 2], fill=(210, 40, 40), width=4)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _build_pdf_with_diagram_and_duplicate() -> bytes:
    doc = pymupdf.open()
    page1 = doc.new_page(width=595, height=842)
    page1.insert_text((50, 45), "APJ Abdul Kalam Technological University", fontsize=12)
    page1.insert_text((50, 65), "Course Code: CST401 | Maximum Marks: 50", fontsize=10)
    page1.insert_text((50, 85), "Answer all questions.", fontsize=10)
    page1.insert_text((50, 130), "1. Analyze the circuit diagram shown below and compute $x^2 / y$. [5 marks]", fontsize=11)
    diagram = _make_diagram_png_bytes()
    page1.insert_image(pymupdf.Rect(50, 150, 290, 310), stream=diagram)
    page1.insert_text((50, 350), "2. Which traversal uses a queue?", fontsize=11)
    page1.insert_text((60, 370), "(A) DFS  (B) BFS  (C) Postorder  (D) Inorder", fontsize=11)

    page2 = doc.new_page(width=595, height=842)
    page2.insert_text((50, 45), "APJ Abdul Kalam Technological University", fontsize=12)
    # Duplicate diagram image inserted on page 2 to verify deduplication
    page2.insert_image(pymupdf.Rect(50, 80, 290, 240), stream=diagram)
    page2.insert_text((50, 270), "3. Compare time complexity of merge sort and quick sort. [4 marks]", fontsize=11)

    data = doc.tobytes()
    doc.close()
    return data


def _build_docx_with_table_and_images() -> bytes:
    document = docx.Document()
    document.add_paragraph("Department of Computer Science")
    document.add_paragraph("Course Code: CS305")
    document.add_paragraph("Answer all questions.")
    document.add_paragraph("1. Inspect the state diagram shown below and compute \\frac{x^2}{y}. [6 marks]")

    diagram = _make_diagram_png_bytes(color=(0, 130, 80))
    document.add_picture(io.BytesIO(diagram), width=Inches(2.5))
    # Insert duplicate image to verify SHA256/dHash deduplication in DOCX extraction
    document.add_picture(io.BytesIO(diagram), width=Inches(2.5))

    document.add_paragraph("2. Use the truth table below to derive the Boolean function. [4 marks]")
    tbl = document.add_table(rows=3, cols=3)
    tbl.rows[0].cells[0].text = "A"
    tbl.rows[0].cells[1].text = "B"
    tbl.rows[0].cells[2].text = "Y"
    tbl.rows[1].cells[0].text = "0"
    tbl.rows[1].cells[1].text = "1"
    tbl.rows[1].cells[2].text = "1"
    tbl.rows[2].cells[0].text = "1"
    tbl.rows[2].cells[1].text = "1"
    tbl.rows[2].cells[2].text = "0"

    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def test_async_pdf_upload_status_polling_and_deduplication():
    headers = _faculty_headers()
    exam_id = _create_draft_exam(headers, f"Async PDF Pipeline {uuid.uuid4().hex[:6]}")
    pdf_bytes = _build_pdf_with_diagram_and_duplicate()

    up = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"exam_id": str(exam_id), "async_process": "true"},
        files={"file": ("sample_exam.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]

    status_res = client.get(f"/api/documents/{doc_id}/status", headers=headers)
    assert status_res.status_code == 200
    status_data = status_res.json()
    assert status_data["extraction_status"] == "completed"
    assert status_data["processing_progress"] == 100
    assert status_data["total_pages"] == 2
    assert status_data["images_extracted_count"] == 1  # duplicate deduplicated

    list_res = client.get(f"/api/documents/exam/{exam_id}", headers=headers)
    assert list_res.status_code == 200
    assert any(d["document_id"] == doc_id for d in list_res.json())

    ext = client.get(f"/api/documents/{doc_id}/extracted-content", headers=headers)
    assert ext.status_code == 200
    ext_data = ext.json()
    qs = ext_data["questions"]
    assert len(qs) >= 3
    assert qs[0]["question_number"] == 1
    assert any(q.get("image_found") for q in qs)
    assert any(len(q.get("options", [])) >= 4 for q in qs)


def test_docx_embedded_images_dedup_table_and_selective_import():
    headers = _faculty_headers()
    exam_id = _create_draft_exam(headers, f"DOCX Pipeline {uuid.uuid4().hex[:6]}")
    docx_bytes = _build_docx_with_table_and_images()

    up = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"exam_id": str(exam_id)},
        files={
            "file": (
                "exam_paper.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]

    ext = client.get(f"/api/documents/{doc_id}/extracted-content", headers=headers)
    assert ext.status_code == 200
    data = ext.json()
    assert data["images_extracted_count"] == 1  # duplicate deduplicated cleanly
    qs = data["questions"]
    assert len(qs) >= 2
    assert any(q.get("image_url") for q in qs)
    assert any(q.get("table_data") for q in qs)

    # Reject Q2 and import only Q1
    approved = [qs[0]]
    approved[0]["is_verified"] = True
    imp = client.post(f"/api/documents/{doc_id}/apply-to-exam", headers=headers, json=approved)
    assert imp.status_code == 200
    assert imp.json()["added_count"] == 1


def test_document_upload_surfaces_validation_and_corrupt_errors():
    headers = _faculty_headers()
    exam_id = _create_draft_exam(headers, f"Error Handling {uuid.uuid4().hex[:6]}")

    bad_ext = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"exam_id": str(exam_id)},
        files={"file": ("notes.exe", b"MZ\x90\x00", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    empty_pdf = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"exam_id": str(exam_id)},
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty_pdf.status_code == 400

    corrupt_pdf = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"exam_id": str(exam_id)},
        files={"file": ("corrupt.pdf", b"not-a-valid-pdf", "application/pdf")},
    )
    assert corrupt_pdf.status_code == 201
    up_json = corrupt_pdf.json()
    assert up_json["extraction_status"] == "failed"
    assert up_json["error_message"]

    st_res = client.get(f"/api/documents/{up_json['document_id']}/status", headers=headers)
    assert st_res.status_code == 200
    assert st_res.json()["extraction_status"] == "failed"
    assert st_res.json()["error_message"]
