import io
import os
import pytest
from fastapi.testclient import TestClient
import docx

from backend.app.main import app
from backend.app.database.session import SessionLocal
from backend.app.models.models import User, Exam, Question, QuestionOption, AccessibilityIssue, IssueSeverity

client = TestClient(app)


@pytest.fixture(scope="module")
def faculty_auth():
    res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def student_auth():
    res = client.post("/api/auth/login", json={
        "email": "blind.student@examora.edu",
        "password": "Student@123456"
    })
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def admin_auth():
    res = client.post("/api/auth/login", json={
        "email": "admin@examora.edu",
        "password": "Admin@123456"
    })
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ==========================================
# 1. DATABASE & AUTHENTICATION TESTS
# ==========================================

def test_user_registration_duplicate_prevention():
    payload = {
        "email": "faculty@examora.edu",
        "full_name": "Duplicate Faculty",
        "password": "Password@123",
        "role": "faculty"
    }
    res = client.post("/api/auth/register", json=payload)
    assert res.status_code == 400
    assert "already exists" in res.json()["detail"]


def test_auth_me_endpoint_and_token_validation(faculty_auth):
    # Valid token
    res = client.get("/api/auth/me", headers=faculty_auth)
    assert res.status_code == 200
    user_data = res.json()
    assert user_data["email"] == "faculty@examora.edu"
    assert user_data["role"] == "faculty"

    # Missing token
    unauth_res = client.get("/api/auth/me")
    assert unauth_res.status_code == 401

    # Invalid token
    bad_res = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid_token_xyz"})
    assert bad_res.status_code == 401


def test_login_invalid_credentials():
    res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "WrongPassword999!"
    })
    assert res.status_code == 401
    assert "Incorrect email or password" in res.json()["detail"]


# ==========================================
# 2. ROLE-BASED AUTHORIZATION TESTS
# ==========================================

def test_rbac_student_forbidden_from_faculty_endpoints(student_auth):
    # Student cannot create exams
    exam_payload = {
        "title": "Unauthorized Exam Attempt",
        "subject": "CS",
        "duration_minutes": 60,
        "total_marks": 50.0
    }
    res = client.post("/api/exams", json=exam_payload, headers=student_auth)
    assert res.status_code == 403
    assert "Operation not permitted" in res.json()["detail"]


def test_rbac_student_forbidden_from_admin_endpoints(student_auth):
    res = client.get("/api/admin/users", headers=student_auth)
    assert res.status_code == 403


def test_rbac_faculty_cannot_access_other_faculty_exam(faculty_auth):
    # Register a second faculty member
    f2_email = "faculty2.test@examora.edu"
    client.post("/api/auth/register", json={
        "email": f2_email,
        "full_name": "Prof. Charles Xavier",
        "password": "FacultyPassword@123",
        "role": "faculty"
    })
    f2_login = client.post("/api/auth/login", json={
        "email": f2_email,
        "password": "FacultyPassword@123"
    })
    f2_token = f2_login.json()["access_token"]
    f2_headers = {"Authorization": f"Bearer {f2_token}"}

    # Faculty 2 creates an exam
    create_res = client.post("/api/exams", json={
        "title": "Quantum Computing 301",
        "subject": "Physics",
        "duration_minutes": 90,
        "total_marks": 100.0
    }, headers=f2_headers)
    assert create_res.status_code == 201
    f2_exam_id = create_res.json()["id"]

    # Original faculty attempts to access Faculty 2's exam
    unauth_access = client.get(f"/api/exams/{f2_exam_id}", headers=faculty_auth)
    assert unauth_access.status_code == 403

    # Original faculty attempts to delete Faculty 2's exam
    unauth_delete = client.delete(f"/api/exams/{f2_exam_id}", headers=faculty_auth)
    assert unauth_delete.status_code == 403


# ==========================================
# 3. QUESTION-PAPER UPLOAD & DOCUMENT PROCESSING
# ==========================================

def test_document_upload_validation_errors(faculty_auth):
    # Create an exam first
    exam_res = client.post("/api/exams", json={
        "title": "Document Pipeline Test Exam",
        "subject": "Data Science",
        "duration_minutes": 45,
        "total_marks": 20.0
    }, headers=faculty_auth)
    exam_id = exam_res.json()["id"]

    # 1. Invalid file extension (.exe)
    invalid_file = io.BytesIO(b"binary content")
    res1 = client.post(
        "/api/documents/upload",
        data={"exam_id": exam_id},
        files={"file": ("malicious.exe", invalid_file, "application/octet-stream")},
        headers=faculty_auth
    )
    assert res1.status_code == 400
    assert "Unsupported file format" in res1.json()["detail"]

    # 2. Empty file (0 bytes)
    empty_file = io.BytesIO(b"")
    res2 = client.post(
        "/api/documents/upload",
        data={"exam_id": exam_id},
        files={"file": ("empty.docx", empty_file, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=faculty_auth
    )
    assert res2.status_code == 400
    assert "empty" in res2.json()["detail"]

    # 3. Upload to non-existent exam
    valid_pdf = io.BytesIO(b"%PDF-1.4 dummy pdf content")
    res3 = client.post(
        "/api/documents/upload",
        data={"exam_id": 999999},
        files={"file": ("questions.pdf", valid_pdf, "application/pdf")},
        headers=faculty_auth
    )
    assert res3.status_code == 404


def test_document_upload_and_extraction_pipeline(faculty_auth):
    # 1. Create an exam
    exam_res = client.post("/api/exams", json={
        "title": "Operating Systems Midterm",
        "subject": "Computer Science",
        "duration_minutes": 60,
        "total_marks": 25.0
    }, headers=faculty_auth)
    assert exam_res.status_code == 201
    exam_id = exam_res.json()["id"]

    # 2. Generate a real DOCX test document with headings and formatted questions
    doc = docx.Document()
    doc.add_heading("Operating Systems Midterm Exam", level=1)
    doc.add_paragraph("Q1. What is the primary purpose of a CPU scheduler? [5 marks]")
    doc.add_paragraph("(A) Manage hardware interrupts")
    doc.add_paragraph("(B) Allocate CPU time slices to active processes")
    doc.add_paragraph("(C) Render graphics on display")
    doc.add_paragraph("(D) Compress disk storage")

    doc.add_paragraph("Q2. Explain the difference between preemptive and non-preemptive scheduling. [10 marks]")

    docx_buffer = io.BytesIO()
    doc.save(docx_buffer)
    docx_bytes = docx_buffer.getvalue()

    # 3. Upload document
    upload_res = client.post(
        "/api/documents/upload",
        data={"exam_id": exam_id},
        files={"file": ("os_midterm.docx", io.BytesIO(docx_bytes), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=faculty_auth
    )
    assert upload_res.status_code == 201
    upload_data = upload_res.json()
    doc_id = upload_data["document_id"]
    assert upload_data["extraction_status"] == "completed"
    assert upload_data["extracted_questions_count"] >= 2

    # 4. Fetch extracted content
    extract_res = client.get(f"/api/documents/{doc_id}/extracted-content", headers=faculty_auth)
    assert extract_res.status_code == 200
    extract_data = extract_res.json()
    assert len(extract_data["questions"]) >= 2
    q1 = extract_data["questions"][0]
    assert q1["question_type"] == "mcq"
    assert len(q1["options"]) == 4
    assert q1["marks"] == 5.0

    # 5. Apply extracted questions to exam in database
    apply_res = client.post(f"/api/documents/{doc_id}/apply-to-exam", headers=faculty_auth)
    assert apply_res.status_code == 200
    assert apply_res.json()["added_count"] >= 2

    # Verify questions now exist on exam in DB
    q_res = client.get(f"/api/exams/{exam_id}/questions", headers=faculty_auth)
    assert q_res.status_code == 200
    saved_questions = q_res.json()
    assert len(saved_questions) >= 2


# ==========================================
# 4. ACCESSIBILITY VALIDATION RULES ENGINE
# ==========================================

def test_accessibility_rules_comprehensive(faculty_auth):
    # 1. Create fresh exam
    exam_res = client.post("/api/exams", json={
        "title": "Advanced Physics & Circuit Analysis",
        "subject": "Physics",
        "duration_minutes": 60,
        "total_marks": 30.0
    }, headers=faculty_auth)
    exam_id = exam_res.json()["id"]

    # Publication attempt before any questions added -> 400
    pub_empty = client.post(f"/api/exams/{exam_id}/publish", headers=faculty_auth)
    assert pub_empty.status_code == 400
    assert "0 questions" in pub_empty.json()["detail"]

    # Question with Missing Alt Text (WCAG 1.1.1 - CRITICAL)
    q1 = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 1,
        "question_text": "Determine the equivalent resistance for the circuit schematic shown below.",
        "question_type": "image",
        "marks": 5.0,
        "image_url": "https://example.com/circuit.png",
        "image_alt_text": ""
    }, headers=faculty_auth)
    assert q1.status_code == 201
    q1_id = q1.json()["id"]

    # Question with Sensory / Color Dependency (WCAG 1.4.1 - HIGH/CRITICAL)
    q2 = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 2,
        "question_text": "Click the green circle in the diagram to identify the active voltage regulator.",
        "question_type": "mcq",
        "marks": 5.0,
        "options": [
            {"option_label": "A", "option_text": "Green component", "is_correct": True},
            {"option_label": "B", "option_text": "Red component", "is_correct": False}
        ]
    }, headers=faculty_auth)
    assert q2.status_code == 201

    # Question with Unmarked Math Expression (WCAG 1.3.1 - HIGH)
    q3 = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 3,
        "question_text": "Evaluate the limit lim as x->0 of sin(x)/x without using L'Hopital's rule.",
        "question_type": "mathematical",
        "marks": 5.0,
        "latex_content": None  # Missing LaTeX formatting
    }, headers=faculty_auth)
    assert q3.status_code == 201

    # Question with Table Missing Header Row (WCAG 1.3.1 - HIGH)
    q4 = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 4,
        "question_text": "Refer to the data table below to calculate the average acceleration.",
        "question_type": "descriptive",
        "marks": 5.0,
        "table_data": {
            "has_header_row": False,
            "headers": [],
            "rows": [["1.0", "9.8"], ["2.0", "19.6"]]
        }
    }, headers=faculty_auth)
    assert q4.status_code == 201

    # Attempt publication BEFORE running validation audit -> 400
    pub_unval = client.post(f"/api/exams/{exam_id}/publish", headers=faculty_auth)
    assert pub_unval.status_code == 400
    assert "must undergo accessibility validation" in pub_unval.json()["detail"]

    # 2. Run Accessibility Validator
    val_res = client.post(f"/api/accessibility/validate/{exam_id}", headers=faculty_auth)
    assert val_res.status_code == 200
    val_data = val_res.json()

    # Verify detected issues
    issue_codes = [i["issue_code"] for i in val_data["issues"]]
    assert "IMAGE_MISSING_ALT_TEXT" in issue_codes
    assert "COLOR_EXCLUSIVE_INSTRUCTION" in issue_codes
    assert "MATH_MISSING_SEMANTIC_MARKUP" in issue_codes
    assert "TABLE_MISSING_HEADER_ROW" in issue_codes

    assert val_data["critical_issues"] >= 1
    assert val_data["overall_score"] < 80.0

    # 3. Verify publication is BLOCKED because of critical issue
    pub_blocked = client.post(f"/api/exams/{exam_id}/publish", headers=faculty_auth)
    assert pub_blocked.status_code == 400
    assert "Critical accessibility barrier" in pub_blocked.json()["detail"]

    # 4. Fix the critical issue (add meaningful alt text to Q1)
    update_q1 = client.put(f"/api/questions/{q1_id}", json={
        "image_alt_text": "Schematic diagram of three resistors connected in parallel with a 12V DC power source."
    }, headers=faculty_auth)
    assert update_q1.status_code == 200

    # Re-validate
    reval_res = client.post(f"/api/accessibility/revalidate/{exam_id}", headers=faculty_auth)
    assert reval_res.status_code == 200
    reval_data = reval_res.json()
    assert reval_data["critical_issues"] == 0

    # 5. Now publish should SUCCEED
    pub_success = client.post(f"/api/exams/{exam_id}/publish", headers=faculty_auth)
    assert pub_success.status_code == 200
    assert pub_success.json()["status"] == "published"
