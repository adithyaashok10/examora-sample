import uuid
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.ai.ai_service import AIService
from backend.app.models.models import Exam, Question, QuestionOption, QuestionType
from backend.app.validators.rule_based_validator import (
    RuleBasedAccessibilityValidator,
    compute_wcag_contrast_ratio,
)

client = TestClient(app)


def _faculty_headers():
    res = client.post(
        "/api/auth/login",
        json={"email": "faculty@examora.edu", "password": "Faculty@123456"},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_latex_to_structural_mathml_and_auto_persistence():
    mathml = AIService.latex_to_mathml(r"\frac{x^2 + y_1}{\sqrt{n}} \le \alpha")
    assert "<math " in mathml
    assert "<mfrac>" in mathml
    assert "<msup>" in mathml
    assert "<msub>" in mathml
    assert "<msqrt>" in mathml
    assert "≤" in mathml
    assert "α" in mathml

    headers = _faculty_headers()
    exam_res = client.post(
        "/api/exams",
        json={
            "title": "MATH401: Accessible Symbolic Math Audit",
            "subject": "Mathematics",
            "duration_minutes": 60,
            "total_marks": 20.0,
            "passing_marks": 8.0,
        },
        headers=headers,
    )
    assert exam_res.status_code == 201
    exam_id = exam_res.json()["id"]

    q_res = client.post(
        f"/api/exams/{exam_id}/questions",
        json={
            "question_number": 1,
            "question_text": "Evaluate the rational expression shown.",
            "question_type": "mathematical",
            "marks": 5.0,
            "latex_content": r"\frac{x^2}{\sqrt{y}}",
        },
        headers=headers,
    )
    assert q_res.status_code == 201
    q_data = q_res.json()
    assert q_data["mathml_content"]
    assert "<mfrac>" in q_data["mathml_content"]
    assert "<msqrt>" in q_data["mathml_content"]

    upd_res = client.put(
        f"/api/questions/{q_data['id']}",
        json={"latex_content": r"\sum_{i=1}^{n} i^2"},
        headers=headers,
    )
    assert upd_res.status_code == 200
    assert "<msubsup>" in (upd_res.json()["mathml_content"] or "")


def test_nlp_readability_contrast_and_option_color_validation():
    assert compute_wcag_contrast_ratio("#000000", "#FFFFFF") == 21.0
    low_ratio = compute_wcag_contrast_ratio("#999999", "#FFFFFF")
    assert low_ratio is not None and low_ratio < 4.5

    dense_text = (
        "Notwithstanding the fundamental epistemological presuppositions underpinning algorithmic "
        "computational complexity methodologies, it is imperative that students should utilize "
        "asymptotically deterministic mathematical formalizations prior to instantiating comparative "
        "benchmarks across multidimensional heterogeneous architectural paradigms."
    )
    metrics = AIService.analyze_readability(dense_text)
    assert metrics["flesch_kincaid_grade"] > 16.0
    assert metrics["readability_level"] == "complex"

    readability_fix = AIService.improve_readability(dense_text)
    assert "readability_before" in readability_fix
    assert "readability_after" in readability_fix
    assert "students must" in readability_fix["suggested_text"].lower()

    fake_exam = Exam(id=999, title="CS501: Color & Readability Benchmark", subject="CS", faculty_id=1)
    q1 = Question(
        id=901,
        exam_id=999,
        question_number=1,
        question_text=dense_text,
        question_type=QuestionType.MCQ,
        marks=2.0,
        options=[
            QuestionOption(option_label="A", option_text="The red curve shown above", is_correct=True),
            QuestionOption(option_label="B", option_text="The green bar", is_correct=False),
        ],
    )
    val = RuleBasedAccessibilityValidator.validate_exam(
        fake_exam,
        [q1],
        document_metadata={"color_pairs": [{"fg": "#A0A0A0", "bg": "#FFFFFF", "required_ratio": 4.5, "page": 1}]},
    )
    codes = {i["issue_code"] for i in val["issues"]}
    assert "HIGH_READING_COMPLEXITY" in codes
    assert "COLOR_EXCLUSIVE_OPTION" in codes
    assert "WCAG_COLOR_CONTRAST_BELOW_THRESHOLD" in codes


def test_validation_history_and_accessibility_analytics_endpoints():
    headers = _faculty_headers()
    exam_res = client.post(
        "/api/exams",
        json={
            "title": "ENG305: Validation History & Analytics Test",
            "subject": "Engineering",
            "duration_minutes": 30,
            "total_marks": 10.0,
            "passing_marks": 4.0,
        },
        headers=headers,
    )
    assert exam_res.status_code == 201
    exam_id = exam_res.json()["id"]

    client.post(
        f"/api/exams/{exam_id}/questions",
        json={
            "question_number": 1,
            "question_text": "Describe the binary tree depicted in the image.",
            "question_type": "image",
            "image_url": "/uploads/test_diagram.png",
            "marks": 5.0,
        },
        headers=headers,
    )

    v1 = client.post(f"/api/accessibility/validate/{exam_id}", headers=headers)
    assert v1.status_code == 200
    assert v1.json()["critical_issues"] >= 1

    # Remediate and re-check history
    rem = client.post(f"/api/accessibility/remediate/{exam_id}", headers=headers)
    assert rem.status_code == 200
    assert rem.json()["score_after"] >= rem.json()["score_before"]

    report_res = client.get(f"/api/accessibility/report/{exam_id}", headers=headers)
    assert report_res.status_code == 200
    report = report_res.json()
    assert len(report["validation_history"]) >= 2
    assert "passed_checks" in report
    assert "failed_checks" in report

    analytics_res = client.get("/api/accessibility/analytics", headers=headers)
    assert analytics_res.status_code == 200
    analytics = analytics_res.json()
    assert analytics["total_exams"] >= 1
    assert analytics["validated_exams"] >= 1
    assert isinstance(analytics["category_averages"], dict)
    assert isinstance(analytics["top_issue_codes"], list)
    assert isinstance(analytics["exam_performance"], list)


def test_faculty_student_directory_exposes_accessibility_and_voice_preferences():
    # Register a fresh student account cleanly on every run, enable blind mode + voiceToTextEnabled
    uniq_email = f"vtt_student_{uuid.uuid4().hex[:8]}@examora.edu"
    reg = client.post(
        "/api/auth/register",
        json={
            "email": uniq_email,
            "full_name": "VTT Test Student",
            "password": "Password@123",
            "role": "student",
            "enrolled_courses": ["Computer Science"],
            "academic_year": "3rd Year",
            "semester": "Semester 6",
        },
    )
    assert reg.status_code in (200, 201)
    stu_login = client.post(
        "/api/auth/login",
        json={"email": uniq_email, "password": "Password@123"},
    )
    assert stu_login.status_code == 200
    stu_headers = {"Authorization": f"Bearer {stu_login.json()['access_token']}"}

    prof_res = client.put(
        "/api/student/profile",
        json={
            "category": "blind",
            "font_size": "large",
            "font_spacing": "normal",
            "theme": "high-contrast",
            "zoom_level": 1.0,
            "high_contrast": True,
            "screen_reader_opt": True,
            "keyboard_nav_opt": True,
            "tts_opt": True,
            "reading_ruler": False,
            "timer_announcement": True,
            "timer_interval_minutes": 5,
            "color_blindness_type": "none",
            "custom_preferences": {"voiceToTextEnabled": True},
        },
        headers=stu_headers,
    )
    assert prof_res.status_code == 200

    fac_headers = _faculty_headers()
    dir_res = client.get("/api/exams/students/directory", headers=fac_headers)
    assert dir_res.status_code == 200
    students = dir_res.json()
    assert any(
        s.get("accessibility_category") == "blind" and s.get("voice_to_text_enabled") is True
        for s in students
    )

