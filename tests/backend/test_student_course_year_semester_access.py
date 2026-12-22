import uuid
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def _login(email: str, password: str):
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _register_student(suffix: str, courses, year, semester):
    email = f"cat.student.{suffix}@examora.edu"
    res = client.post("/api/auth/register", json={
        "email": email,
        "full_name": f"Student {suffix}",
        "password": "Student@1234",
        "role": "student",
        "enrolled_courses": courses,
        "academic_year": year,
        "semester": semester,
    })
    assert res.status_code == 201, res.text
    return res.json()["id"], _login(email, "Student@1234")


def test_exam_restricted_by_course_year_and_semester():
    faculty_headers = _login("faculty@examora.edu", "Faculty@123456")
    tag = uuid.uuid4().hex[:6]

    # Student 1: matches Course + Year + Semester
    s1_id, s1_headers = _register_student(f"match_{tag}", ["Computer Science", "Mathematics"], "3rd Year", "Semester 5")
    # Student 2: wrong course, same year & semester
    _, s2_headers = _register_student(f"wrongcourse_{tag}", ["Physics"], "3rd Year", "Semester 5")
    # Student 3: same course, different year & semester
    _, s3_headers = _register_student(f"wrongyear_{tag}", ["Computer Science"], "2nd Year", "Semester 3")
    # Student 4: uncategorized student
    s4_id, s4_headers = _register_student(f"uncat_{tag}", [], None, None)

    # Create and publish exam specifically for Computer Science, 3rd Year, Semester 5
    create_res = client.post("/api/exams", json={
        "title": f"CS305 Targeted Exam {tag}",
        "subject": "Computer Science",
        "duration_minutes": 45,
        "total_marks": 10.0,
        "passing_marks": 4.0,
        "target_course": "Computer Science",
        "target_year": "3rd Year",
        "target_semester": "Semester 5",
        "restrict_by_enrollment": True,
    }, headers=faculty_headers)
    assert create_res.status_code == 201, create_res.text
    exam_id = create_res.json()["id"]

    try:
        q_res = client.post(f"/api/exams/{exam_id}/questions", json={
            "question_number": 1,
            "question_text": "Explain dynamic programming memoization.",
            "question_type": "descriptive",
            "marks": 10.0,
        }, headers=faculty_headers)
        assert q_res.status_code == 201

        assert client.post(f"/api/accessibility/validate/{exam_id}", headers=faculty_headers).status_code == 200
        assert client.post(f"/api/exams/{exam_id}/publish", headers=faculty_headers).status_code == 200

        # Faculty directory preview returns matching student 1 and excludes students 2, 3, 4
        dir_res = client.get(
            "/api/exams/students/directory",
            params={"course": "Computer Science", "year": "3rd Year", "semester": "Semester 5"},
            headers=faculty_headers
        )
        assert dir_res.status_code == 200
        dir_ids = {u["id"] for u in dir_res.json()}
        assert s1_id in dir_ids
        assert s4_id not in dir_ids

        # Only Student 1 sees the published exam
        s1_exam_ids = [e["id"] for e in client.get("/api/student/exams", headers=s1_headers).json()]
        s2_exam_ids = [e["id"] for e in client.get("/api/student/exams", headers=s2_headers).json()]
        s3_exam_ids = [e["id"] for e in client.get("/api/student/exams", headers=s3_headers).json()]
        s4_exam_ids = [e["id"] for e in client.get("/api/student/exams", headers=s4_headers).json()]

        assert exam_id in s1_exam_ids
        assert exam_id not in s2_exam_ids
        assert exam_id not in s3_exam_ids
        assert exam_id not in s4_exam_ids

        # Direct start enforcement: Student 1 allowed (200), others blocked (403)
        assert client.post(f"/api/exams/{exam_id}/start", headers=s1_headers).status_code == 200
        assert client.post(f"/api/exams/{exam_id}/start", headers=s2_headers).status_code == 403
        assert client.post(f"/api/exams/{exam_id}/start", headers=s3_headers).status_code == 403
        assert client.post(f"/api/exams/{exam_id}/start", headers=s4_headers).status_code == 403

        # Faculty categorizes Student 4 into Computer Science / 3rd Year / Semester 5
        cat_res = client.put(f"/api/exams/students/{s4_id}/categorization", json={
            "enrolled_courses": ["Computer Science"],
            "academic_year": "3rd Year",
            "semester": "Semester 5",
        }, headers=faculty_headers)
        assert cat_res.status_code == 200

        # Now Student 4 sees and can start the exam
        s4_exam_ids_after = [e["id"] for e in client.get("/api/student/exams", headers=s4_headers).json()]
        assert exam_id in s4_exam_ids_after
        assert client.post(f"/api/exams/{exam_id}/start", headers=s4_headers).status_code == 200
    finally:
        client.delete(f"/api/exams/{exam_id}", headers=faculty_headers)
