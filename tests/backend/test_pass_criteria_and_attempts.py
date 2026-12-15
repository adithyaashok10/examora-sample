import uuid
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def _login(email: str, password: str):
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _register_and_login_student():
    email = f"attempt.student.{uuid.uuid4().hex[:6]}@examora.edu"
    reg = client.post("/api/auth/register", json={
        "email": email,
        "full_name": "Attempt Test Student",
        "password": "Student@1234",
        "role": "student"
    })
    assert reg.status_code == 201
    return _login(email, "Student@1234")


def _setup_validated_two_mcq_exam(faculty_headers, payload: dict):
    """Create a 10-mark exam with two 5-mark MCQs, validate, and publish it."""
    create_res = client.post("/api/exams", json=payload, headers=faculty_headers)
    assert create_res.status_code == 201, create_res.text
    exam_id = create_res.json()["id"]

    options_by_q = {}
    for q_num in (1, 2):
        q_res = client.post(f"/api/exams/{exam_id}/questions", json={
            "question_number": q_num,
            "question_text": f"Accessible Question {q_num}: Choose the true statement.",
            "question_type": "mcq",
            "marks": 5.0,
            "options": [
                {"option_label": "A", "option_text": "Correct choice", "is_correct": True},
                {"option_label": "B", "option_text": "Incorrect choice", "is_correct": False},
            ],
        }, headers=faculty_headers)
        assert q_res.status_code == 201
        options_by_q[q_res.json()["id"]] = q_res.json()["options"]

    val_res = client.post(f"/api/accessibility/validate/{exam_id}", headers=faculty_headers)
    assert val_res.status_code == 200
    pub_res = client.post(f"/api/exams/{exam_id}/publish", headers=faculty_headers)
    assert pub_res.status_code == 200
    return exam_id, options_by_q


def test_pass_grade_and_pass_mark_evaluation():
    faculty_headers = _login("faculty@examora.edu", "Faculty@123456")
    student_headers = _register_and_login_student()

    # Invalid values rejected
    bad_grade = client.post("/api/exams", json={
        "title": "Invalid Grade Exam",
        "subject": "CS",
        "duration_minutes": 30,
        "total_marks": 10.0,
        "passing_marks": 5.0,
        "pass_grade": "Z",
        "max_attempts": 1
    }, headers=faculty_headers)
    assert bad_grade.status_code == 422

    bad_attempts = client.post("/api/exams", json={
        "title": "Invalid Attempts Exam",
        "subject": "CS",
        "duration_minutes": 30,
        "total_marks": 10.0,
        "passing_marks": 5.0,
        "max_attempts": 0
    }, headers=faculty_headers)
    assert bad_attempts.status_code == 422

    # Create exam requiring Pass Grade A (>= 80%), max 2 attempts
    exam_id, _ = _setup_validated_two_mcq_exam(faculty_headers, {
        "title": f"Grade Pass Exam {uuid.uuid4().hex[:5]}",
        "subject": "Computer Science",
        "duration_minutes": 30,
        "total_marks": 10.0,
        "passing_marks": 8.0,
        "pass_grade": "A",
        "max_attempts": 2,
    })

    try:
        # Attempt 1: Answer 1 of 2 correctly -> 5/10 = 50% (Grade C) -> should NOT pass Grade A requirement
        start_1 = client.post(f"/api/exams/{exam_id}/start", headers=student_headers)
        assert start_1.status_code == 200
        sub_1 = start_1.json()["submission_id"]
        qs_1 = client.get(f"/api/submissions/{sub_1}/exam", headers=student_headers).json()["questions"]

        # Q1 correct (opt 0), Q2 wrong (opt 1)
        client.put(f"/api/submissions/{sub_1}/answers", json={
            "question_id": qs_1[0]["id"],
            "selected_option_id": qs_1[0]["options"][0]["id"]
        }, headers=student_headers)
        client.put(f"/api/submissions/{sub_1}/answers", json={
            "question_id": qs_1[1]["id"],
            "selected_option_id": qs_1[1]["options"][1]["id"]
        }, headers=student_headers)

        submit_1 = client.post(f"/api/submissions/{sub_1}/submit", json={"confirm_submission": True}, headers=student_headers)
        assert submit_1.status_code == 200
        s1_data = submit_1.json()
        assert s1_data["marks_obtained"] == 5.0
        assert s1_data["grade"] == "C"
        assert s1_data["is_passed"] is False

        # Attempt 2: Answer both correctly -> 10/10 = 100% (Grade A) -> passes Grade A
        start_2 = client.post(f"/api/exams/{exam_id}/start", headers=student_headers)
        assert start_2.status_code == 200
        sub_2 = start_2.json()["submission_id"]
        qs_2 = client.get(f"/api/submissions/{sub_2}/exam", headers=student_headers).json()["questions"]
        for q in qs_2:
            client.put(f"/api/submissions/{sub_2}/answers", json={
                "question_id": q["id"],
                "selected_option_id": q["options"][0]["id"]
            }, headers=student_headers)

        submit_2 = client.post(f"/api/submissions/{sub_2}/submit", json={"confirm_submission": True}, headers=student_headers)
        assert submit_2.status_code == 200
        s2_data = submit_2.json()
        assert s2_data["marks_obtained"] == 10.0
        assert s2_data["grade"] == "A"
        assert s2_data["is_passed"] is True

        # Switch exam to Pass by Marks (passing_marks = 5.0, pass_grade = None)
        upd = client.put(f"/api/exams/{exam_id}", json={
            "pass_grade": None,
            "passing_marks": 5.0
        }, headers=faculty_headers)
        assert upd.status_code == 200
        assert upd.json()["pass_grade"] is None
        assert upd.json()["passing_marks"] == 5.0

        # Student results now reflect passing_marks=5.0 -> 5.0 marks attempt is passed
        results = client.get("/api/student/results", headers=student_headers).json()
        attempt_1_res = next(r for r in results if r["result_id"] == sub_1)
        assert attempt_1_res["is_passed"] is True
    finally:
        client.delete(f"/api/exams/{exam_id}", headers=faculty_headers)


def test_student_attempt_limit_enforcement():
    faculty_headers = _login("faculty@examora.edu", "Faculty@123456")
    student_headers = _register_and_login_student()

    exam_id, _ = _setup_validated_two_mcq_exam(faculty_headers, {
        "title": f"Multi Attempt Exam {uuid.uuid4().hex[:5]}",
        "subject": "Algorithms",
        "duration_minutes": 30,
        "total_marks": 10.0,
        "passing_marks": 4.0,
        "max_attempts": 2,
    })

    try:
        # Check initial availability
        avail_0 = client.get("/api/student/exams", headers=student_headers).json()
        exam_card_0 = next(e for e in avail_0 if e["id"] == exam_id)
        assert exam_card_0["max_attempts"] == 2
        assert exam_card_0["attempts_used"] == 0
        assert exam_card_0["remaining_attempts"] == 2
        assert exam_card_0["can_attempt"] is True

        # Start Attempt 1
        s1 = client.post(f"/api/exams/{exam_id}/start", headers=student_headers)
        assert s1.status_code == 200
        assert s1.json()["attempt_number"] == 1
        assert s1.json()["max_attempts"] == 2
        sub_1 = s1.json()["submission_id"]

        # Calling start again while Attempt 1 is IN_PROGRESS resumes it (does not consume Attempt 2)
        s1_resume = client.post(f"/api/exams/{exam_id}/start", headers=student_headers)
        assert s1_resume.status_code == 200
        assert s1_resume.json()["submission_id"] == sub_1
        assert s1_resume.json()["attempt_number"] == 1

        # Submit Attempt 1
        assert client.post(f"/api/submissions/{sub_1}/submit", json={"confirm_submission": True}, headers=student_headers).status_code == 200

        # Check remaining attempts = 1
        avail_1 = client.get("/api/student/exams", headers=student_headers).json()
        exam_card_1 = next(e for e in avail_1 if e["id"] == exam_id)
        assert exam_card_1["attempts_used"] == 1
        assert exam_card_1["remaining_attempts"] == 1
        assert exam_card_1["can_attempt"] is True

        # Start and Submit Attempt 2
        s2 = client.post(f"/api/exams/{exam_id}/start", headers=student_headers)
        assert s2.status_code == 200
        assert s2.json()["attempt_number"] == 2
        sub_2 = s2.json()["submission_id"]
        assert sub_2 != sub_1
        assert client.post(f"/api/submissions/{sub_2}/submit", json={"confirm_submission": True}, headers=student_headers).status_code == 200

        # Attempt 3 MUST be rejected by backend
        s3 = client.post(f"/api/exams/{exam_id}/start", headers=student_headers)
        assert s3.status_code == 400
        assert "attempt limit reached" in s3.json()["detail"].lower()

        # Student card shows 0 remaining attempts and can_attempt=False
        avail_2 = client.get("/api/student/exams", headers=student_headers).json()
        exam_card_2 = next(e for e in avail_2 if e["id"] == exam_id)
        assert exam_card_2["attempts_used"] == 2
        assert exam_card_2["remaining_attempts"] == 0
        assert exam_card_2["can_attempt"] is False
    finally:
        client.delete(f"/api/exams/{exam_id}", headers=faculty_headers)
