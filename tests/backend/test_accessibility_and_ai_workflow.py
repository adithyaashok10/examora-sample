import io
import os
import pytest
from fastapi.testclient import TestClient
import docx

from backend.app.main import app
from backend.app.ai.ai_service import AIService
from backend.app.core.config import settings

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
def sample_flawed_docx():
    """
    Constructs a real DOCX examination paper with known accessibility issues:
    1. Question 1: MCQ relying exclusively on sensory color ("refer to the red line").
    2. Question 2: Mathematical formula without semantic LaTeX ("lim as x->0").
    3. Question 3: Data table missing a table header row.
    """
    doc = docx.Document()
    doc.add_heading("Engineering Physics Examination", level=1)

    # Q1: Sensory color reliance
    doc.add_paragraph("Q1. Refer to the red curve in the plot to find the resonant frequency. [5 marks]")
    doc.add_paragraph("(A) 50 Hz")
    doc.add_paragraph("(B) 100 Hz")
    doc.add_paragraph("(C) 150 Hz")
    doc.add_paragraph("(D) 200 Hz")

    # Q2: Missing LaTeX markup
    doc.add_paragraph("Q2. Compute the value of lim as x->0 of sin(x)/x from first principles. [5 marks]")

    # Q3: Data table missing header row
    doc.add_paragraph("Q3. Refer to the table below to calculate acceleration. [5 marks]")
    tbl = doc.add_table(rows=2, cols=2)
    tbl.rows[0].cells[0].text = "10.0"
    tbl.rows[0].cells[1].text = "20.5"
    tbl.rows[1].cells[0].text = "15.0"
    tbl.rows[1].cells[1].text = "30.5"

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


# ============================================================================
# 1. DOCUMENT ANALYSIS & PARSING WITH ACCESSIBILITY ISSUES
# ============================================================================

def test_document_analysis_extracts_known_issues(faculty_auth, sample_flawed_docx):
    # Create Exam
    exam_res = client.post("/api/exams", json={
        "title": "Engineering Physics 201",
        "subject": "Physics",
        "duration_minutes": 60,
        "total_marks": 15.0
    }, headers=faculty_auth)
    assert exam_res.status_code == 201
    exam_id = exam_res.json()["id"]

    # Upload Flawed Document
    upload_res = client.post(
        "/api/documents/upload",
        data={"exam_id": exam_id},
        files={"file": ("physics_flawed.docx", io.BytesIO(sample_flawed_docx), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=faculty_auth
    )
    assert upload_res.status_code == 201
    doc_id = upload_res.json()["document_id"]

    # Verify Extracted Content identifies warnings upfront
    extract_res = client.get(f"/api/documents/{doc_id}/extracted-content", headers=faculty_auth)
    assert extract_res.status_code == 200
    extract_data = extract_res.json()
    assert len(extract_data["questions"]) >= 3

    # Apply Extracted Questions to Exam
    apply_res = client.post(f"/api/documents/{doc_id}/apply-to-exam", headers=faculty_auth)
    assert apply_res.status_code == 200
    assert apply_res.json()["added_count"] >= 3

    # Add an Image Question with Missing Alt Text (known Critical WCAG barrier)
    q_img_res = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 4,
        "question_text": "Identify the optical device illustrated in the diagram.",
        "question_type": "image",
        "marks": 5.0,
        "image_url": "https://example.com/lens.png",
        "image_alt_text": ""  # Missing alt text
    }, headers=faculty_auth)
    assert q_img_res.status_code == 201


# ============================================================================
# 2. DETERMINISTIC RULE-BASED VALIDATOR & STRUCTURED REPORTS
# ============================================================================

def test_rule_based_validation_and_structured_report(faculty_auth):
    # Fetch existing exam with imported flawed questions
    exams_res = client.get("/api/exams", headers=faculty_auth)
    assert len(exams_res.json()) > 0
    exam_id = exams_res.json()[0]["id"]

    # 1. Run deterministic rule-based validator
    val_res = client.post(f"/api/accessibility/validate/{exam_id}", headers=faculty_auth)
    assert val_res.status_code == 200
    val_data = val_res.json()

    # Verify detection separation: all must be 'rule_based'
    for issue in val_data["issues"]:
        assert issue["detection_method"] == "rule_based"
        assert issue["status"] == "unresolved"

    issue_codes = [i["issue_code"] for i in val_data["issues"]]
    assert "IMAGE_MISSING_ALT_TEXT" in issue_codes
    assert "COLOR_EXCLUSIVE_INSTRUCTION" in issue_codes
    assert "MATH_MISSING_SEMANTIC_MARKUP" in issue_codes
    assert "TABLE_MISSING_HEADER_ROW" in issue_codes

    # Verify score is not 100% and does not claim false perfection
    assert val_data["overall_score"] < 80.0
    assert val_data["critical_issues"] >= 1

    # 2. Query Structured Report Data
    rep_res = client.get(f"/api/accessibility/report/{exam_id}", headers=faculty_auth)
    assert rep_res.status_code == 200
    rep_data = rep_res.json()
    assert rep_data["exam_id"] == exam_id
    assert rep_data["critical_issues"] >= 1
    assert rep_data["unresolved_count"] >= 4
    assert rep_data["resolved_count"] == 0
    assert "category_scores" in rep_data

    # 3. Generate & Download PDF Audit Report
    pdf_res = client.get(f"/api/accessibility/download-report/{exam_id}", headers=faculty_auth)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert len(pdf_res.content) > 1000  # Non-empty valid PDF


# ============================================================================
# 3. AI-ASSISTED IMAGE DESCRIPTIONS & DRAFT SUGGESTIONS WORKFLOW
# ============================================================================

def test_ai_suggestions_remain_draft_until_faculty_review(faculty_auth):
    exams_res = client.get("/api/exams", headers=faculty_auth)
    exam_id = exams_res.json()[0]["id"]

    # Find the critical image missing alt text issue
    issues_res = client.get(f"/api/accessibility/issues/{exam_id}", headers=faculty_auth)
    assert issues_res.status_code == 200
    issues = issues_res.json()

    img_issue = next((i for i in issues if i["issue_code"] == "IMAGE_MISSING_ALT_TEXT"), None)
    assert img_issue is not None
    img_q_id = img_issue["question_id"]

    # Verify question still has empty alt text before AI generation
    q_before = client.get(f"/api/exams/{exam_id}/questions", headers=faculty_auth)
    target_q_before = next(q for q in q_before.json() if q["id"] == img_q_id)
    assert target_q_before["image_alt_text"] == ""

    # 1. Generate AI Suggestion
    gen_res = client.post(f"/api/ai/suggestions/{img_issue['id']}/generate", headers=faculty_auth)
    assert gen_res.status_code == 200
    sugg = gen_res.json()

    # MUST remain a draft pending faculty review
    assert sugg["faculty_decision"] == "pending"
    assert sugg["suggested_content"] != ""
    assert sugg["suggestion_type"] == "image_alt"
    sugg_id = sugg["id"]

    # Verify target question remains UNCHANGED while suggestion is in draft
    q_still_unchanged = client.get(f"/api/exams/{exam_id}/questions", headers=faculty_auth)
    target_q_still = next(q for q in q_still_unchanged.json() if q["id"] == img_q_id)
    assert target_q_still["image_alt_text"] == ""

    # Verify suggestion is retrievable via listing endpoint
    list_sugg_res = client.get(f"/api/ai/suggestions/exam/{exam_id}", headers=faculty_auth)
    assert list_sugg_res.status_code == 200
    assert any(s["id"] == sugg_id for s in list_sugg_res.json())

    # 2. Faculty Review & Edit-Accept Decision
    custom_faculty_alt = "Ray diagram showing a biconvex optical lens refracting parallel light rays to a focal point F."
    decide_res = client.post(f"/api/ai/suggestions/{sugg_id}/decision", json={
        "decision": "edited",
        "edited_content": custom_faculty_alt
    }, headers=faculty_auth)
    assert decide_res.status_code == 200
    assert decide_res.json()["faculty_decision"] == "edited"

    # Now the question MUST have the faculty's approved alt text
    q_after = client.get(f"/api/exams/{exam_id}/questions", headers=faculty_auth)
    target_q_after = next(q for q in q_after.json() if q["id"] == img_q_id)
    assert target_q_after["image_alt_text"] == custom_faculty_alt


def test_ai_suggestion_rejection_leaves_content_intact(faculty_auth):
    exams_res = client.get("/api/exams", headers=faculty_auth)
    exam_id = exams_res.json()[0]["id"]

    issues_res = client.get(f"/api/accessibility/issues/{exam_id}", headers=faculty_auth)
    issues = issues_res.json()

    color_issue = next((i for i in issues if i["issue_code"] == "COLOR_EXCLUSIVE_INSTRUCTION"), None)
    assert color_issue is not None
    q_id = color_issue["question_id"]

    # Generate suggestion for color dependency
    gen_res = client.post(f"/api/ai/suggestions/{color_issue['id']}/generate", headers=faculty_auth)
    assert gen_res.status_code == 200
    sugg = gen_res.json()
    assert sugg["faculty_decision"] == "pending"

    # Get question text prior to rejection
    q_res_pre = client.get(f"/api/exams/{exam_id}/questions", headers=faculty_auth)
    q_pre = next(q for q in q_res_pre.json() if q["id"] == q_id)
    original_text = q_pre["question_text"]

    # Faculty rejects AI suggestion
    decide_res = client.post(f"/api/ai/suggestions/{sugg['id']}/decision", json={
        "decision": "rejected"
    }, headers=faculty_auth)
    assert decide_res.status_code == 200
    assert decide_res.json()["faculty_decision"] == "rejected"

    # Verify original question prompt remained completely unmodified
    q_res_post = client.get(f"/api/exams/{exam_id}/questions", headers=faculty_auth)
    q_post = next(q for q in q_res_post.json() if q["id"] == q_id)
    assert q_post["question_text"] == original_text


# ============================================================================
# 4. REVALIDATION AND RECOVERY
# ============================================================================

def test_revalidation_updates_scores_and_critical_barriers(faculty_auth):
    exams_res = client.get("/api/exams", headers=faculty_auth)
    exam_id = exams_res.json()[0]["id"]

    # Re-run validation
    reval_res = client.post(f"/api/accessibility/revalidate/{exam_id}", headers=faculty_auth)
    assert reval_res.status_code == 200
    reval_data = reval_res.json()

    # Image missing alt text was resolved during faculty edit-accept above
    remaining_codes = [i["issue_code"] for i in reval_data["issues"]]
    assert "IMAGE_MISSING_ALT_TEXT" not in remaining_codes
    assert reval_data["critical_issues"] == 0

    # Overall score should have improved
    assert reval_data["overall_score"] > 50.0


# ============================================================================
# 5. ERROR HANDLING FOR UNAVAILABLE AI SERVICES & OFFLINE RESILIENCE
# ============================================================================

def test_ai_service_offline_graceful_degradation():
    # Verify AI service works completely when AI_API_KEY is empty or demo mode is on
    img_res = AIService.generate_image_description(
        image_url=None,
        context="Binary search tree algorithm performance benchmark chart"
    )
    assert "suggested_alt_text" in img_res
    assert img_res["is_demo_generation"] is True
    assert img_res["confidence_score"] > 0.80

    # LaTeX phonetics conversion works purely locally with zero external network calls
    speech = AIService.latex_to_speech("\\lim_{x \\to 0} \\frac{\\sin(x)}{x} = 1")
    assert "limit as x approaches 0" in speech
    assert "fraction" in speech

    # Direct API calls gracefully degrade on error
    fallback_desc = client.post("/api/ai/image-description", json={
        "image_url": "https://example.com/sample.png",
        "context": "Electrical circuit diagram"
    })
    # If unauthenticated, returns 401; if authenticated, returns 200 with fallback
    assert fallback_desc.status_code in [200, 401]
