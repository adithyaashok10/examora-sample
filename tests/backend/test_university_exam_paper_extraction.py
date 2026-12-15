import os
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.document_processing.extractor import DocumentProcessingEngine
from backend.app.document_processing.math_extractor import MathExtractor
from backend.app.document_processing.table_extractor import TableExtractor

client = TestClient(app)

CST401_PDF_PATH = os.path.join(
    os.path.dirname(__file__),
    "..", "..", "backend", "uploads", "a6de651b66494c91b0bc5ebeac031a53_CST401 ARTIFICIAL INTELLIGENCE, DECEMBER 2022.pdf"
)


@pytest.fixture
def auth_faculty_headers():
    login_res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    token = login_res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_cst401_file_exists():
    assert os.path.exists(CST401_PDF_PATH), f"Target PDF not found at {CST401_PDF_PATH}"


def test_cst401_complete_question_extraction():
    result = DocumentProcessingEngine.process_file(CST401_PDF_PATH, "pdf")
    questions = result["questions"]
    meta = result.get("examination_metadata", {})
    instrs = result.get("instructions", [])

    # 1. Total questions count
    assert len(questions) == 20, f"Expected 20 questions, got {len(questions)}"

    # 2. Metadata separation & extraction
    assert meta.get("course_code") == "CST401"
    assert "ARTIFICIAL INTELLIGENCE" in meta.get("course_name", "").upper()
    assert meta.get("total_marks") == 100.0
    assert meta.get("duration_minutes") == 180

    # 3. Part A validation (Q1 - Q10, 3 marks each)
    for q_idx in range(10):
        q = questions[q_idx]
        assert q["question_number"] == q_idx + 1
        assert q["part"] == "PART A"
        assert q["marks"] == 3.0
        assert q["is_or_alternative"] is False

    # 4. Part B validation (Q11 - Q20, 14 marks each, module organization)
    expected_modules = {
        11: "Module I", 12: "Module I",
        13: "Module II", 14: "Module II",
        15: "Module III", 16: "Module III",
        17: "Module IV", 18: "Module IV",
        19: "Module V", 20: "Module V"
    }

    for q_idx in range(10, 20):
        q = questions[q_idx]
        q_num = q["question_number"]
        assert q["part"] == "PART B"
        assert q["marks"] == 14.0
        assert q["module"] == expected_modules[q_num]
        
        # Check OR alternatives (even numbered questions in Part B: 12, 14, 16, 18, 20)
        if q_num in [12, 14, 16, 18, 20]:
            assert q["is_or_alternative"] is True
            assert q.get("alternative_group") is not None
        else:
            assert q["is_or_alternative"] is False

    # 5. Multi-page question reconstruction (Q12 spans Page 1 and Page 2)
    q12 = next(q for q in questions if q["question_number"] == 12)
    assert 1 in q12["pages"] and 2 in q12["pages"], f"Q12 should span pages 1 and 2, got {q12['pages']}"
    assert len(q12["subquestions"]) == 2
    sub_labels_12 = [s["label"] for s in q12["subquestions"]]
    assert "a" in sub_labels_12 and "b" in sub_labels_12

    # 6. Cryptarithmetic and mathematical expression recognition (Q16)
    q16 = next(q for q in questions if q["question_number"] == 16)
    assert q16.get("latex_content") is not None
    assert "TWO" in q16["latex_content"] and "FOUR" in q16["latex_content"]
    assert r"\begin{array}" in q16["latex_content"]

    # 7. Logic expressions & operators (Q17 and Q18)
    q17 = next(q for q in questions if q["question_number"] == 17)
    q18 = next(q for q in questions if q["question_number"] == 18)
    assert q17.get("latex_content") is not None
    assert q18.get("latex_content") is not None
    assert any(sym in (q17.get("latex_content") or "") for sym in [r"\land", r"\lor", r"\neg", r"\implies"])
    assert q17["pages"] == [2], f"Q17 should be strictly on page 2, got {q17['pages']}"
    assert q18["pages"] == [3], f"Q18 should be strictly on page 3, got {q18['pages']}"

    # 8. Dataset Table Extraction (Q19)
    q19 = next(q for q in questions if q["question_number"] == 19)
    assert q19.get("table_found") is True
    assert q19.get("table_data") is not None
    tbl = q19["table_data"]
    assert "A1" in tbl["headers"] and "A2" in tbl["headers"] and "Output y" in tbl["headers"]
    assert len(tbl["rows"]) == 5  # x1 through x5
    assert tbl.get("markdown") is not None

    # 9. Stamp, Watermark, and Header removal verification
    forbidden_artifacts = [
        "APJ ABDUL", "ktunotes", "1000cst401122202", "1u)0cstflr",
        "JYOTHI ENGG", "Downloaded from", "Page 1 of 3", "Page 2 of 3",
        "p,ffir n"
    ]
    for q in questions:
        for artifact in forbidden_artifacts:
            assert artifact.lower() not in q["question_text"].lower(), (
                f"Question {q['question_number']} contained unwanted artifact '{artifact}': {q['question_text']}"
            )


def test_cst401_end_to_end_api_import(auth_faculty_headers):
    # Create test exam
    create_exam_res = client.post("/api/exams", json={
        "title": "Artificial Intelligence Semester Exam",
        "subject": "CST401 Artificial Intelligence",
        "duration_minutes": 180,
        "total_marks": 100.0,
        "passing_marks": 40.0
    }, headers=auth_faculty_headers)
    assert create_exam_res.status_code == 201
    exam_id = create_exam_res.json()["id"]

    # Upload CST401 PDF
    with open(CST401_PDF_PATH, "rb") as f:
        pdf_bytes = f.read()

    upload_res = client.post(
        "/api/documents/upload",
        data={"exam_id": str(exam_id)},
        files={"file": ("CST401_AI_DEC_2022.pdf", pdf_bytes, "application/pdf")},
        headers=auth_faculty_headers
    )
    assert upload_res.status_code == 201
    doc_id = upload_res.json()["document_id"]

    # Retrieve extracted content
    content_res = client.get(f"/api/documents/{doc_id}/extracted-content", headers=auth_faculty_headers)
    assert content_res.status_code == 200
    content_data = content_res.json()
    assert content_data["total_questions"] == 20
    assert content_data["examination_metadata"]["course_code"] == "CST401"

    # Verify structured attributes in API response
    api_qs = content_data["questions"]
    assert api_qs[0]["part"] == "PART A"
    assert api_qs[10]["part"] == "PART B"
    assert api_qs[10]["module"] == "Module I"
    assert api_qs[11]["is_or_alternative"] is True
    assert api_qs[18]["table_data"] is not None

    # Apply extracted content to exam
    apply_res = client.post(f"/api/documents/{doc_id}/apply-to-exam", json=api_qs, headers=auth_faculty_headers)
    assert apply_res.status_code == 200
    assert apply_res.json()["added_count"] == 20

    # Verify exam now has 20 questions
    exam_details = client.get(f"/api/exams/{exam_id}", headers=auth_faculty_headers).json()
    assert exam_details["questions_count"] == 20
