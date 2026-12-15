import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_health_check():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["platform"] == "Examora"


def test_auth_registration_and_login():
    # 1. Register student
    reg_payload = {
        "email": "test.newstudent@examora.edu",
        "full_name": "Test New Student",
        "password": "SecurePassword@123",
        "role": "student"
    }
    reg_res = client.post("/api/auth/register", json=reg_payload)
    assert reg_res.status_code in [201, 400]  # 201 or 400 if already exists

    # 2. Login
    login_payload = {
        "email": "test.newstudent@examora.edu",
        "password": "SecurePassword@123"
    }
    login_res = client.post("/api/auth/login", json=login_payload)
    assert login_res.status_code == 200
    token_data = login_res.json()
    assert "access_token" == token_data["token_type"] or "access_token" in token_data
    assert token_data["role"] == "student"


def test_prevent_admin_self_assignment():
    admin_reg = {
        "email": "hacker@examora.edu",
        "full_name": "Hacker User",
        "password": "Password123!",
        "role": "admin"
    }
    res = client.post("/api/auth/register", json=admin_reg)
    assert res.status_code == 403


def test_faculty_workflow_and_accessibility_validation():
    # Login as seeded faculty
    fac_login = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    assert fac_login.status_code == 200
    fac_token = fac_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {fac_token}"}

    # 1. Create new exam with accessibility flaws
    exam_payload = {
        "title": "Bio101: Cell Biology & Genetics Test",
        "subject": "Biology",
        "description": "Evaluation of cellular structure and organelles",
        "duration_minutes": 30,
        "total_marks": 20.0,
        "passing_marks": 8.0
    }
    create_res = client.post("/api/exams", json=exam_payload, headers=headers)
    assert create_res.status_code == 201
    exam_id = create_res.json()["id"]

    # 2. Add Question with Missing Alt Text (accessibility barrier)
    q1_res = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 1,
        "question_text": "Identify the cell organelle responsible for ATP synthesis shown in the micrograph below.",
        "question_type": "image",
        "marks": 5.0,
        "image_url": "https://example.com/mitochondria.jpg",
        "image_alt_text": ""  # Intentional accessibility flaw
    }, headers=headers)
    assert q1_res.status_code == 201

    # 3. Add Question with sensory color dependency
    q2_res = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 2,
        "question_text": "Select the red bar in the chart to identify the highest protein concentration.",
        "question_type": "mcq",
        "marks": 5.0,
        "options": [
            {"option_label": "A", "option_text": "Option A", "is_correct": True},
            {"option_label": "B", "option_text": "Option B", "is_correct": False}
        ]
    }, headers=headers)
    assert q2_res.status_code == 201

    # 4. Run rule-based accessibility validator
    val_res = client.post(f"/api/accessibility/validate/{exam_id}", headers=headers)
    assert val_res.status_code == 200
    val_data = val_res.json()
    assert val_data["critical_issues"] >= 1  # Should catch missing alt text
    assert len(val_data["issues"]) >= 2

    # 5. Verify publication is blocked when critical barriers exist
    pub_attempt = client.post(f"/api/exams/{exam_id}/publish", headers=headers)
    assert pub_attempt.status_code == 400
    assert "Critical accessibility barrier" in pub_attempt.json()["detail"]


def test_student_adaptive_profile_retrieval():
    # Login as low-vision student
    s_login = client.post("/api/auth/login", json={
        "email": "lowvision.student@examora.edu",
        "password": "Student@123456"
    })
    assert s_login.status_code == 200
    s_token = s_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {s_token}"}

    # Retrieve profile
    prof_res = client.get("/api/student/profile", headers=headers)
    assert prof_res.status_code == 200
    prof_data = prof_res.json()
    assert prof_data["category"] == "low_vision"
    assert prof_data["theme"] == "yellow-black"
    assert prof_data["reading_ruler"] is True


def test_student_exam_taking_and_deadline():
    # 1. Login as student
    s_login = client.post("/api/auth/login", json={
        "email": "blind.student@examora.edu",
        "password": "Student@123456"
    })
    assert s_login.status_code == 200
    s_token = s_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {s_token}"}

    # 2. Get available exams
    exams_res = client.get("/api/student/exams", headers=headers)
    assert exams_res.status_code == 200
    exams = exams_res.json()
    assert len(exams) > 0
    exam_id = exams[0]["id"]

    # 3. Start examination
    start_res = client.post(f"/api/exams/{exam_id}/start", headers=headers)
    assert start_res.status_code in [200, 400]
    if start_res.status_code == 200:
        sub_data = start_res.json()
        sub_id = sub_data["submission_id"]
        assert sub_data["remaining_seconds"] > 0

        # 4. Fetch questions
        exam_content = client.get(f"/api/submissions/{sub_id}/exam", headers=headers)
        assert exam_content.status_code == 200
        q_list = exam_content.json()["questions"]
        assert len(q_list) > 0
        q_id = q_list[0]["id"]

        # 5. Save an answer
        save_res = client.put(f"/api/submissions/{sub_id}/answers", json={
            "question_id": q_id,
            "text_response": "Searching worst case takes linear time O(n)."
        }, headers=headers)
        assert save_res.status_code == 200
        assert save_res.json()["status"] == "saved"
