import pytest
import datetime
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.database.session import SessionLocal
from backend.app.models.models import (
    User, Exam, ExamStatus, Question, QuestionType, QuestionOption,
    StudentSubmission, SubmissionStatus, Result, AccessibilityProfile
)
from backend.app.security.password import get_password_hash

client = TestClient(app)


@pytest.fixture(scope="module")
def exam_setup():
    """Setup dedicated test faculty, students, and exams for the examination workflow."""
    db = SessionLocal()

    # 1. Create or get test faculty
    faculty = db.query(User).filter(User.email == "workflow.faculty@examora.edu").first()
    if not faculty:
        faculty = User(
            email="workflow.faculty@examora.edu",
            full_name="Prof. Alan Turing",
            hashed_password=get_password_hash("Faculty@123456"),
            role="faculty",
            is_active=True
        )
        db.add(faculty)
        db.commit()
        db.refresh(faculty)

    # 2. Create Student A
    student_a = db.query(User).filter(User.email == "student.alpha@examora.edu").first()
    if not student_a:
        student_a = User(
            email="student.alpha@examora.edu",
            full_name="Alpha Student",
            hashed_password=get_password_hash("Student@123456"),
            role="student",
            is_active=True
        )
        db.add(student_a)
        db.commit()
        db.refresh(student_a)

        prof_a = AccessibilityProfile(
            user_id=student_a.id,
            category="blind",
            font_size="large",
            theme="high-contrast",
            high_contrast=True,
            tts_opt=True,
            timer_announcement=True
        )
        db.add(prof_a)
        db.commit()

    # 3. Create Student B (for cross-student authorization testing)
    student_b = db.query(User).filter(User.email == "student.beta@examora.edu").first()
    if not student_b:
        student_b = User(
            email="student.beta@examora.edu",
            full_name="Beta Student",
            hashed_password=get_password_hash("Student@123456"),
            role="student",
            is_active=True
        )
        db.add(student_b)
        db.commit()
        db.refresh(student_b)

        prof_b = AccessibilityProfile(
            user_id=student_b.id,
            category="low_vision",
            font_size="x-large",
            theme="yellow-black",
            zoom_level=1.25,
            reading_ruler=True
        )
        db.add(prof_b)
        db.commit()

    # 4. Create Published Exam with multiple question types
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    exam = db.query(Exam).filter(Exam.title == "CS500: Advanced Accessible Computing").first()
    if not exam:
        exam = Exam(
            title="CS500: Advanced Accessible Computing",
            subject="Computer Science",
            description="Official examination evaluating accessible systems design and algorithm complexity.",
            faculty_id=faculty.id,
            duration_minutes=60,
            total_marks=20.0,
            passing_marks=8.0,
            status=ExamStatus.PUBLISHED,
            accessibility_score=98.0,
            start_time=now - datetime.timedelta(hours=2),
            end_time=now + datetime.timedelta(days=10)
        )
        db.add(exam)
        db.commit()
        db.refresh(exam)

        # Question 1: MCQ (5 marks) - Correct answer is Option A
        q1 = Question(
            exam_id=exam.id,
            question_number=1,
            question_text="Which WCAG 2.2 Level AA guideline mandates a minimum contrast ratio of 4.5:1 for normal body text?",
            question_type=QuestionType.MCQ,
            marks=5.0,
            correct_answer="A",
            explanation="WCAG 1.4.3 Contrast (Minimum) requires at least 4.5:1."
        )
        db.add(q1)
        db.commit()
        db.refresh(q1)

        opt1_a = QuestionOption(question_id=q1.id, option_label="A", option_text="WCAG 1.4.3 Contrast (Minimum)", is_correct=True)
        opt1_b = QuestionOption(question_id=q1.id, option_label="B", option_text="WCAG 2.4.7 Focus Visible", is_correct=False)
        opt1_c = QuestionOption(question_id=q1.id, option_label="C", option_text="WCAG 2.1.1 Keyboard", is_correct=False)
        db.add_all([opt1_a, opt1_b, opt1_c])

        # Question 2: Mathematical with LaTeX (5 marks)
        q2 = Question(
            exam_id=exam.id,
            question_number=2,
            question_text="Derive the asymptotic closed form of the recurrence:",
            question_type=QuestionType.MATHEMATICAL,
            marks=5.0,
            latex_content="T(n) = 4T\\left(\\frac{n}{2}\\right) + O(n^2)",
            explanation="Case 2 of Master Theorem applies: Theta(n^2 log n)."
        )
        db.add(q2)

        # Question 3: Descriptive (5 marks)
        q3 = Question(
            exam_id=exam.id,
            question_number=3,
            question_text="Detail how a screen reader interprets ARIA live regions and aria-describedby attributes.",
            question_type=QuestionType.DESCRIPTIVE,
            marks=5.0
        )
        db.add(q3)

        # Question 4: Programming (5 marks)
        q4 = Question(
            exam_id=exam.id,
            question_number=4,
            question_text="Implement a Python generator function `def fibonacci_gen():` that yields Fibonacci numbers.",
            question_type=QuestionType.PROGRAMMING,
            marks=5.0
        )
        db.add(q4)
        db.commit()
        db.refresh(exam)
    else:
        exam.start_time = now - datetime.timedelta(hours=2)
        exam.end_time = now + datetime.timedelta(days=10)
        exam.status = ExamStatus.PUBLISHED
        db.commit()

    # 5. Create Draft Exam (should NOT be accessible to students)
    draft_exam = db.query(Exam).filter(Exam.title == "CS999: Secret Draft Exam").first()
    if not draft_exam:
        draft_exam = Exam(
            title="CS999: Secret Draft Exam",
            subject="Computer Science",
            description="Unpublished assessment draft.",
            faculty_id=faculty.id,
            duration_minutes=30,
            total_marks=10.0,
            passing_marks=4.0,
            status=ExamStatus.DRAFT
        )
        db.add(draft_exam)
        db.commit()
        db.refresh(draft_exam)
    else:
        draft_exam.status = ExamStatus.DRAFT
        db.commit()

    # 6. Create Expired Exam (window concluded)
    expired_exam = db.query(Exam).filter(Exam.title == "CS100: Expired Examination").first()
    if not expired_exam:
        expired_exam = Exam(
            title="CS100: Expired Examination",
            subject="Computer Science",
            description="Past assessment whose window has elapsed.",
            faculty_id=faculty.id,
            duration_minutes=30,
            total_marks=10.0,
            passing_marks=4.0,
            status=ExamStatus.PUBLISHED,
            start_time=now - datetime.timedelta(days=5),
            end_time=now - datetime.timedelta(days=1)
        )
        db.add(expired_exam)
        db.commit()
        db.refresh(expired_exam)
    else:
        expired_exam.start_time = now - datetime.timedelta(days=5)
        expired_exam.end_time = now - datetime.timedelta(days=1)
        expired_exam.status = ExamStatus.PUBLISHED
        db.commit()

    exam_id = exam.id
    draft_exam_id = draft_exam.id
    expired_exam_id = expired_exam.id

    # Clean up existing submissions and associated results/answers
    existing_subs = db.query(StudentSubmission).filter(
        StudentSubmission.exam_id.in_([exam_id, draft_exam_id, expired_exam_id]),
        StudentSubmission.student_id.in_([student_a.id, student_b.id])
    ).all()
    for s in existing_subs:
        db.delete(s)
    db.commit()

    db.close()

    return {
        "faculty_email": "workflow.faculty@examora.edu",
        "student_a_email": "student.alpha@examora.edu",
        "student_b_email": "student.beta@examora.edu",
        "password": "Student@123456",
        "exam_id": exam_id,
        "draft_exam_id": draft_exam_id,
        "expired_exam_id": expired_exam_id
    }


def get_auth_token(email: str, password: str = "Student@123456") -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, f"Login failed for {email}: {res.text}"
    return res.json()["access_token"]


def test_available_examinations_filtering(exam_setup):
    """Students should only receive published examinations; drafts must remain hidden."""
    token = get_auth_token(exam_setup["student_a_email"])
    headers = {"Authorization": f"Bearer {token}"}

    res = client.get("/api/student/exams", headers=headers)
    assert res.status_code == 200
    exams = res.json()
    exam_ids = [e["id"] for e in exams]

    # Published exam is present
    assert exam_setup["exam_id"] in exam_ids
    # Draft exam is excluded
    assert exam_setup["draft_exam_id"] not in exam_ids


def test_student_accessibility_profile_retrieval_and_update(exam_setup):
    """Student accessibility profile is accurately retrieved from PostgreSQL and can be updated."""
    token = get_auth_token(exam_setup["student_a_email"])
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Retrieve profile
    res = client.get("/api/student/profile", headers=headers)
    assert res.status_code == 200
    prof = res.json()
    assert prof["category"] == "blind"
    assert prof["high_contrast"] is True
    assert prof["tts_opt"] is True

    # 2. Update accommodations in PostgreSQL
    update_res = client.put("/api/student/profile", json={
        "category": "blind",
        "font_size": "xx-large",
        "font_spacing": "wide",
        "theme": "high-contrast",
        "high_contrast": True,
        "zoom_level": 1.5,
        "screen_reader_opt": True,
        "keyboard_nav_opt": True,
        "tts_opt": True,
        "reading_ruler": False,
        "timer_announcement": True,
        "timer_interval_minutes": 5,
        "color_blindness_type": "none"
    }, headers=headers)
    assert update_res.status_code == 200
    updated_prof = update_res.json()
    assert updated_prof["font_size"] == "xx-large"
    assert updated_prof["font_spacing"] == "wide"
    assert updated_prof["zoom_level"] == 1.5


def test_examination_window_deadline_enforcement(exam_setup):
    """Exam with closed schedule window cannot be started."""
    token = get_auth_token(exam_setup["student_a_email"])
    headers = {"Authorization": f"Bearer {token}"}

    res = client.post(f"/api/exams/{exam_setup['expired_exam_id']}/start", headers=headers)
    assert res.status_code == 400
    assert "concluded" in res.json()["detail"].lower()


def test_full_examination_taking_autosave_and_submission(exam_setup):
    """Test starting exam, answer key protection, auto-saving responses, and submission."""
    token_a = get_auth_token(exam_setup["student_a_email"])
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # 1. Start exam
    start_res = client.post(f"/api/exams/{exam_setup['exam_id']}/start", headers=headers_a)
    assert start_res.status_code == 200
    sub_data = start_res.json()
    submission_id = sub_data["submission_id"]
    assert sub_data["remaining_seconds"] > 0
    assert sub_data["duration_minutes"] == 60

    # 2. Fetch exam content and verify answer keys are NOT exposed
    exam_res = client.get(f"/api/submissions/{submission_id}/exam", headers=headers_a)
    assert exam_res.status_code == 200
    content = exam_res.json()
    questions = content["questions"]
    assert len(questions) == 4

    # Security check: verify no correct_answer or is_correct leaks
    for q in questions:
        assert "correct_answer" not in q
        assert "explanation" not in q
        for opt in q["options"]:
            assert "is_correct" not in opt
            assert "explanation" not in opt

    q_mcq = next(q for q in questions if q["question_type"] == "mcq")
    q_math = next(q for q in questions if q["question_type"] == "mathematical")
    q_desc = next(q for q in questions if q["question_type"] == "descriptive")
    q_code = next(q for q in questions if q["question_type"] == "programming")

    # Verify math content is present for accessible KaTeX rendering
    assert q_math["latex_content"] is not None

    # 3. Auto-save MCQ Answer
    # Choose option A (which is correct)
    correct_opt = q_mcq["options"][0]
    save_mcq = client.put(f"/api/submissions/{submission_id}/answers", json={
        "question_id": q_mcq["id"],
        "selected_option_id": correct_opt["id"]
    }, headers=headers_a)
    assert save_mcq.status_code == 200
    assert save_mcq.json()["status"] == "saved"

    # 4. Auto-save Math response
    save_math = client.put(f"/api/submissions/{submission_id}/answers", json={
        "question_id": q_math["id"],
        "text_response": "Using Master Theorem Case 2: a = 4, b = 2, f(n) = O(n^2), n^(log_2 4) = n^2. Result is Theta(n^2 log n)."
    }, headers=headers_a)
    assert save_math.status_code == 200

    # 5. Auto-save Descriptive response
    save_desc = client.put(f"/api/submissions/{submission_id}/answers", json={
        "question_id": q_desc["id"],
        "text_response": "ARIA live regions announce dynamic DOM updates politely or assertively without moving focus."
    }, headers=headers_a)
    assert save_desc.status_code == 200

    # 6. Auto-save Programming response
    save_code = client.put(f"/api/submissions/{submission_id}/answers", json={
        "question_id": q_code["id"],
        "code_response": "def fibonacci_gen():\n    a, b = 0, 1\n    while True:\n        yield a\n        a, b = b, a + b\n"
    }, headers=headers_a)
    assert save_code.status_code == 200

    # 7. Answer Recovery check: Fetching exam content returns saved responses
    reload_res = client.get(f"/api/submissions/{submission_id}/exam", headers=headers_a)
    assert reload_res.status_code == 200
    reloaded_questions = reload_res.json()["questions"]
    reloaded_mcq = next(q for q in reloaded_questions if q["id"] == q_mcq["id"])
    assert reloaded_mcq["saved_answer"] is not None
    assert reloaded_mcq["saved_answer"]["selected_option_id"] == correct_opt["id"]

    # 8. Final Submission
    submit_res = client.post(f"/api/submissions/{submission_id}/submit", json={"confirm_submission": True}, headers=headers_a)
    assert submit_res.status_code == 200
    submit_data = submit_res.json()
    assert submit_data["marks_obtained"] >= 5.0  # MCQ auto-evaluated

    # 9. Verify exam questions endpoint is now blocked after submission
    post_submit_res = client.get(f"/api/submissions/{submission_id}/exam", headers=headers_a)
    assert post_submit_res.status_code == 400
    assert "already been submitted" in post_submit_res.json()["detail"].lower()

    # 10. Verify duplicate start attempt is blocked
    restart_res = client.post(f"/api/exams/{exam_setup['exam_id']}/start", headers=headers_a)
    assert restart_res.status_code == 400
    assert "already submitted" in restart_res.json()["detail"].lower()

    # 11. Retrieve detailed official scorecard review
    review_res = client.get(f"/api/submissions/{submission_id}/result", headers=headers_a)
    assert review_res.status_code == 200
    review = review_res.json()
    assert review["submission_id"] == submission_id
    assert len(review["answers"]) == 4
    mcq_review = next(a for a in review["answers"] if a["question_id"] == q_mcq["id"])
    assert mcq_review["is_evaluated"] is True
    assert mcq_review["marks_awarded"] == 5.0

    # 12. Student Results List endpoint returns student's official record
    results_list = client.get("/api/student/results", headers=headers_a)
    assert results_list.status_code == 200
    records = results_list.json()
    assert any(r["result_id"] == submission_id for r in records)


def test_cross_student_unauthorized_access_prevention(exam_setup):
    """Student B cannot view, modify, or submit Student A's examination data."""
    token_a = get_auth_token(exam_setup["student_a_email"])
    token_b = get_auth_token(exam_setup["student_b_email"])

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Student A has an existing submission from the previous test
    results_a = client.get("/api/student/results", headers=headers_a).json()
    assert len(results_a) > 0
    sub_a_id = results_a[0]["result_id"]

    # 1. Student B tries to access Student A's submission content
    access_attempt = client.get(f"/api/submissions/{sub_a_id}/exam", headers=headers_b)
    assert access_attempt.status_code == 403

    # 2. Student B tries to save answers to Student A's submission
    save_attempt = client.put(f"/api/submissions/{sub_a_id}/answers", json={
        "question_id": 1,
        "text_response": "Malicious override"
    }, headers=headers_b)
    assert save_attempt.status_code == 403

    # 3. Student B tries to submit Student A's exam
    submit_attempt = client.post(f"/api/submissions/{sub_a_id}/submit", json={"confirm_submission": True}, headers=headers_b)
    assert submit_attempt.status_code == 403

    # 4. Student B tries to view Student A's detailed result scorecard
    result_attempt = client.get(f"/api/submissions/{sub_a_id}/result", headers=headers_b)
    assert result_attempt.status_code == 403

    # 5. Student B's own results list should not contain Student A's data
    results_b = client.get("/api/student/results", headers=headers_b).json()
    assert not any(r["result_id"] == sub_a_id for r in results_b)


def test_question_boundary_and_option_integrity(exam_setup):
    """Students cannot save answers to questions from other exams or submit invalid options."""
    token_b = get_auth_token(exam_setup["student_b_email"])
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Start fresh session for Student B
    start_res = client.post(f"/api/exams/{exam_setup['exam_id']}/start", headers=headers_b)
    assert start_res.status_code == 200
    sub_b_id = start_res.json()["submission_id"]

    # 1. Attempt to save answer for non-existent question or question from another exam
    bad_q_res = client.put(f"/api/submissions/{sub_b_id}/answers", json={
        "question_id": 999999,
        "text_response": "Invalid question"
    }, headers=headers_b)
    assert bad_q_res.status_code == 400
    assert "does not belong to this examination" in bad_q_res.json()["detail"].lower()

    # 2. Student cannot access faculty questions endpoint (which has answer keys)
    faculty_q_attempt = client.get(f"/api/exams/{exam_setup['exam_id']}/questions", headers=headers_b)
    assert faculty_q_attempt.status_code == 403
