import os
import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_accessibility_validation_engine_full_workflow():
    # 1. Faculty Login
    login_res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create Examination
    exam_res = client.post("/api/exams", json={
        "title": "PHYS201: Modern Mechanics Evaluation",
        "subject": "Physics",
        "description": "Evaluation of gravitational fields and celestial mechanics",
        "duration_minutes": 45,
        "total_marks": 30.0,
        "passing_marks": 12.0
    }, headers=headers)
    assert exam_res.status_code == 201
    exam_id = exam_res.json()["id"]

    # 3. Upload Sample Inaccessible Document (DOCX processing)
    sample_path = "tests/samples/sample_inaccessible_exam.docx"
    assert os.path.exists(sample_path)

    with open(sample_path, "rb") as f:
        upload_res = client.post(
            "/api/documents/upload",
            data={"exam_id": exam_id},
            files={"file": ("sample_inaccessible_exam.docx", f, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            headers=headers
        )
    assert upload_res.status_code == 201
    doc_id = upload_res.json()["document_id"]
    assert upload_res.json()["extraction_status"] == "completed"

    # 4. Inquire Extracted Content & Verify Segmentation
    extract_res = client.get(f"/api/documents/{doc_id}/extracted-content", headers=headers)
    assert extract_res.status_code == 200
    extracted_data = extract_res.json()
    assert extracted_data["total_questions"] >= 2
    assert extracted_data["confidence_score"] > 0.5

    # 5. Import Extracted Content to Exam
    import_res = client.post(f"/api/documents/{doc_id}/apply-to-exam", headers=headers)
    assert import_res.status_code == 200
    assert import_res.json()["added_count"] >= 2

    # 6. Add Question with Image Missing Alt-Text (Critical barrier)
    img_q = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 3,
        "question_text": "Observe the particle collision micrograph and estimate particle momentum.",
        "question_type": "image",
        "marks": 6.0,
        "image_url": "https://example.com/cern_bubble_chamber.png",
        "image_alt_text": ""  # Missing alt text!
    }, headers=headers)
    assert img_q.status_code == 201
    q3_id = img_q.json()["id"]

    # 7. Add Question with Table lacking header row
    tbl_q = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 4,
        "question_text": "Analyze the experimental measurements in the matrix below:",
        "question_type": "descriptive",
        "marks": 5.0,
        "table_data": {
            "headers": [],  # Missing headers!
            "rows": [["10.5", "20.2"], ["30.1", "40.8"]]
        }
    }, headers=headers)
    assert tbl_q.status_code == 201

    # 8. Run Accessibility Validation Engine
    val_res = client.post(f"/api/accessibility/validate/{exam_id}", headers=headers)
    assert val_res.status_code == 200
    val_data = val_res.json()

    # Assert Rule-based and Category detections
    assert val_data["critical_issues"] >= 1  # Catches missing alt text
    assert val_data["high_issues"] >= 1      # Catches color dependency & table header
    assert len(val_data["issues"]) >= 3
    assert "images" in val_data["category_scores"]
    assert "color_contrast" in val_data["category_scores"]
    assert "tables" in val_data["category_scores"]
    assert "mathematics" in val_data["category_scores"]
    initial_score = val_data["overall_score"]
    assert initial_score < 90.0  # Real score reflects detected barriers

    # Find the critical image issue
    img_issue = next(i for i in val_data["issues"] if i["issue_code"] == "IMAGE_MISSING_ALT_TEXT")
    assert img_issue["severity"] == "critical"
    assert img_issue["detection_method"] == "rule_based"
    assert img_issue["status"] == "unresolved"

    # 9. Verify Publication Gate: Must block publishing with critical issues
    blocked_pub = client.post(f"/api/exams/{exam_id}/publish", headers=headers)
    assert blocked_pub.status_code == 400
    assert "Critical accessibility barrier" in blocked_pub.json()["detail"]

    # 10. AI Assistant Suggestion Generation
    ai_res = client.post(f"/api/ai/suggestions/{img_issue['id']}/generate", headers=headers)
    assert ai_res.status_code == 200
    ai_sugg = ai_res.json()
    assert ai_sugg["confidence_score"] > 0.8
    assert len(ai_sugg["suggested_content"]) > 10
    sugg_id = ai_sugg["id"]

    # 11. Faculty Accepts AI Suggestion
    decide_res = client.post(f"/api/ai/suggestions/{sugg_id}/decision", json={
        "decision": "accepted"
    }, headers=headers)
    assert decide_res.status_code == 200
    assert decide_res.json()["faculty_decision"] == "accepted"

    # 12. Faculty Resolves Color Dependency Issue Manually
    color_issue = next((i for i in val_data["issues"] if i["issue_code"] == "COLOR_EXCLUSIVE_INSTRUCTION"), None)
    if color_issue:
        res_color = client.post(f"/api/accessibility/issues/{color_issue['id']}/resolve", json={
            "status": "resolved"
        }, headers=headers)
        assert res_color.status_code == 200

    # 13. Re-validate after corrections
    reval_res = client.post(f"/api/accessibility/revalidate/{exam_id}", headers=headers)
    assert reval_res.status_code == 200
    reval_data = reval_res.json()
    new_score = reval_data["overall_score"]
    # Score must increase after critical and color barriers were mitigated!
    assert new_score >= initial_score
    assert reval_data["critical_issues"] == 0

    # 14. Report Generation: On-screen and PDF download
    report_res = client.get(f"/api/accessibility/report/{exam_id}", headers=headers)
    assert report_res.status_code == 200
    rep_data = report_res.json()
    assert rep_data["exam_title"] == "PHYS201: Modern Mechanics Evaluation"
    assert rep_data["critical_issues"] == 0

    pdf_res = client.get(f"/api/accessibility/download-report/{exam_id}", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert len(pdf_res.content) > 1000  # Valid binary PDF stream generated

    # 15. Publish now succeeds
    pub_res = client.post(f"/api/exams/{exam_id}/publish", headers=headers)
    assert pub_res.status_code == 200
    assert pub_res.json()["status"] == "published"


def test_pdf_processing_and_accessibility_validation_workflow():
    # 1. Faculty Login
    login_res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    assert login_res.status_code == 200
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # 2. Create Examination
    exam_res = client.post("/api/exams", json={
        "title": "MECH101: Thermodynamics & Energy",
        "subject": "Mechanical Engineering",
        "duration_minutes": 60,
        "total_marks": 25.0,
        "passing_marks": 10.0
    }, headers=headers)
    assert exam_res.status_code == 201
    exam_id = exam_res.json()["id"]

    # 3. Upload Sample Inaccessible PDF
    pdf_path = "tests/samples/sample_inaccessible_exam.pdf"
    assert os.path.exists(pdf_path)

    with open(pdf_path, "rb") as f:
        upload_res = client.post(
            "/api/documents/upload",
            data={"exam_id": exam_id},
            files={"file": ("sample_inaccessible_exam.pdf", f, "application/pdf")},
            headers=headers
        )
    assert upload_res.status_code == 201
    doc_id = upload_res.json()["document_id"]
    assert upload_res.json()["extraction_status"] == "completed"

    # 4. Inquire Extracted Content & Verify Segmentation
    extract_res = client.get(f"/api/documents/{doc_id}/extracted-content", headers=headers)
    assert extract_res.status_code == 200
    extracted_data = extract_res.json()
    assert extracted_data["total_questions"] >= 2
    assert extracted_data["confidence_score"] >= 0.8
    assert extracted_data["requires_manual_verification"] is True

    # 5. Import Extracted Content with Faculty Verification
    verified_qs = extracted_data["questions"]
    # Faculty verifies and refines question 1 marks
    verified_qs[0]["marks"] = 5.0
    import_res = client.post(
        f"/api/documents/{doc_id}/apply-to-exam",
        json=verified_qs,
        headers=headers
    )
    assert import_res.status_code == 200
    assert import_res.json()["added_count"] >= 2

    # 6. Run Accessibility Validation Engine
    val_res = client.post(f"/api/accessibility/validate/{exam_id}", headers=headers)
    assert val_res.status_code == 200
    val_data = val_res.json()

    # Verify real measured color contrast, heading hierarchy, and color dependency
    issue_codes = [i["issue_code"] for i in val_data["issues"]]
    assert "INSUFFICIENT_MEASURED_COLOR_CONTRAST" in issue_codes
    assert "COLOR_EXCLUSIVE_INSTRUCTION" in issue_codes
    assert "DOCUMENT_TABLE_MISSING_HEADERS" in issue_codes or "HEADING_HIERARCHY_MISSING_H1" in issue_codes

    contrast_issue = next(i for i in val_data["issues"] if i["issue_code"] == "INSUFFICIENT_MEASURED_COLOR_CONTRAST")
    assert contrast_issue["detection_method"] == "rule_based"
    assert "contrast ratio" in contrast_issue["description"].lower()

    # 7. AI Suggestion Generation for Color Instruction
    color_issue = next(i for i in val_data["issues"] if i["issue_code"] == "COLOR_EXCLUSIVE_INSTRUCTION")
    ai_res = client.post(f"/api/ai/suggestions/{color_issue['id']}/generate", headers=headers)
    assert ai_res.status_code == 200
    ai_sugg = ai_res.json()
    assert ai_sugg["confidence_score"] > 0.7
    sugg_id = ai_sugg["id"]

    # 8. Faculty Edits and Applies AI Suggestion
    decide_res = client.post(f"/api/ai/suggestions/{sugg_id}/decision", json={
        "decision": "edited",
        "edited_content": "Look at the schematic and select Option A (marked with solid line and circle) that represents the isothermal expansion stage."
    }, headers=headers)
    assert decide_res.status_code == 200
    assert decide_res.json()["faculty_decision"] == "edited"

    # 9. Faculty resolves document contrast note
    res_contrast = client.post(f"/api/accessibility/issues/{contrast_issue['id']}/resolve", json={
        "status": "resolved"
    }, headers=headers)
    assert res_contrast.status_code == 200

    # 10. Re-validate after corrections
    reval_res = client.post(f"/api/accessibility/revalidate/{exam_id}", headers=headers)
    assert reval_res.status_code == 200
    reval_data = reval_res.json()
    assert reval_data["overall_score"] >= val_data["overall_score"]

    # 11. Generate PDF Compliance Report
    pdf_res = client.get(f"/api/accessibility/download-report/{exam_id}", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert len(pdf_res.content) > 1000


def test_accessible_pdf_processing():
    login_res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    exam_res = client.post("/api/exams", json={
        "title": "ENGR101: Introduction to Mechanics Final Examination",
        "subject": "Engineering",
        "duration_minutes": 90,
        "total_marks": 50.0,
        "passing_marks": 20.0
    }, headers=headers)
    exam_id = exam_res.json()["id"]

    pdf_path = "tests/samples/sample_accessible_exam.pdf"
    assert os.path.exists(pdf_path)

    with open(pdf_path, "rb") as f:
        upload_res = client.post(
            "/api/documents/upload",
            data={"exam_id": exam_id},
            files={"file": ("sample_accessible_exam.pdf", f, "application/pdf")},
            headers=headers
        )
    assert upload_res.status_code == 201
    doc_id = upload_res.json()["document_id"]

    # Apply extracted content
    import_res = client.post(f"/api/documents/{doc_id}/apply-to-exam", headers=headers)
    assert import_res.status_code == 200

    # Validate
    val_res = client.post(f"/api/accessibility/validate/{exam_id}", headers=headers)
    assert val_res.status_code == 200
    val_data = val_res.json()

    # Accessible document should have 0 critical issues and high score
    assert val_data["critical_issues"] == 0
    assert val_data["overall_score"] >= 80.0

