import uuid
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def _login_faculty():
    res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_exam(headers, title: str):
    res = client.post("/api/exams", json={
        "title": title,
        "subject": "Computer Science",
        "description": "Bulk action test exam",
        "duration_minutes": 45,
        "total_marks": 20.0,
        "passing_marks": 8.0,
    }, headers=headers)
    assert res.status_code == 201
    return res.json()["id"]


def _add_accessible_question(headers, exam_id: int):
    res = client.post(f"/api/exams/{exam_id}/questions", json={
        "question_number": 1,
        "question_text": "What is the worst-case time complexity of binary search on a sorted array?",
        "question_type": "mcq",
        "marks": 5.0,
        "options": [
            {"option_label": "A", "option_text": "O(log n)", "is_correct": True},
            {"option_label": "B", "option_text": "O(n^2)", "is_correct": False},
        ],
    }, headers=headers)
    assert res.status_code == 201


def test_bulk_publish_and_bulk_delete_exams():
    headers = _login_faculty()
    suffix = uuid.uuid4().hex[:6]

    # 1. Validated draft exam -> should publish
    valid_exam_1 = _create_exam(headers, f"Bulk Valid Exam 1 {suffix}")
    _add_accessible_question(headers, valid_exam_1)
    val_1 = client.post(f"/api/accessibility/validate/{valid_exam_1}", headers=headers)
    assert val_1.status_code == 200

    # 2. Second validated draft exam -> should publish
    valid_exam_2 = _create_exam(headers, f"Bulk Valid Exam 2 {suffix}")
    _add_accessible_question(headers, valid_exam_2)
    val_2 = client.post(f"/api/accessibility/validate/{valid_exam_2}", headers=headers)
    assert val_2.status_code == 200

    # 3. Unvalidated draft exam -> should appear in failed list
    unvalidated_exam = _create_exam(headers, f"Bulk Unvalidated Exam {suffix}")
    _add_accessible_question(headers, unvalidated_exam)

    # Empty selection rejected
    empty_res = client.post("/api/exams/bulk-publish", json={"exam_ids": []}, headers=headers)
    assert empty_res.status_code == 400

    # Bulk publish all three together
    pub_res = client.post(
        "/api/exams/bulk-publish",
        json={"exam_ids": [valid_exam_1, valid_exam_2, unvalidated_exam]},
        headers=headers,
    )
    assert pub_res.status_code == 200
    pub_data = pub_res.json()
    assert set(pub_data["succeeded_ids"]) == {valid_exam_1, valid_exam_2}
    assert pub_data["skipped_ids"] == []
    assert len(pub_data["failed"]) == 1
    assert pub_data["failed"][0]["exam_id"] == unvalidated_exam

    # Calling bulk-publish again on valid_exam_1 skips it cleanly
    repub_res = client.post(
        "/api/exams/bulk-publish",
        json={"exam_ids": [valid_exam_1]},
        headers=headers,
    )
    assert repub_res.status_code == 200
    assert repub_res.json()["skipped_ids"] == [valid_exam_1]
    assert repub_res.json()["succeeded_ids"] == []

    # Verify statuses via GET /exams/{id}
    assert client.get(f"/api/exams/{valid_exam_1}", headers=headers).json()["status"] == "published"
    assert client.get(f"/api/exams/{valid_exam_2}", headers=headers).json()["status"] == "published"
    assert client.get(f"/api/exams/{unvalidated_exam}", headers=headers).json()["status"] == "draft"

    # Bulk delete all three exams together
    del_res = client.post(
        "/api/exams/bulk-delete",
        json={"exam_ids": [valid_exam_1, valid_exam_2, unvalidated_exam]},
        headers=headers,
    )
    assert del_res.status_code == 200
    del_data = del_res.json()
    assert set(del_data["succeeded_ids"]) == {valid_exam_1, valid_exam_2, unvalidated_exam}
    assert del_data["failed"] == []

    # Verify deletion
    for eid in (valid_exam_1, valid_exam_2, unvalidated_exam):
        assert client.get(f"/api/exams/{eid}", headers=headers).status_code == 404


def test_bulk_actions_enforce_faculty_ownership():
    headers_owner = _login_faculty()
    other_email = f"other.faculty.{uuid.uuid4().hex[:6]}@examora.edu"
    reg = client.post("/api/auth/register", json={
        "email": other_email,
        "full_name": "Other Faculty",
        "password": "Password@1234",
        "role": "faculty",
    })
    assert reg.status_code == 201
    login_other = client.post("/api/auth/login", json={
        "email": other_email,
        "password": "Password@1234",
    })
    assert login_other.status_code == 200
    headers_other = {"Authorization": f"Bearer {login_other.json()['access_token']}"}

    owner_exam_id = _create_exam(headers_owner, "Owner Protected Exam")
    try:
        unauth_del = client.post(
            "/api/exams/bulk-delete",
            json={"exam_ids": [owner_exam_id]},
            headers=headers_other,
        )
        assert unauth_del.status_code == 403
        # Exam still exists
        assert client.get(f"/api/exams/{owner_exam_id}", headers=headers_owner).status_code == 200
    finally:
        client.delete(f"/api/exams/{owner_exam_id}", headers=headers_owner)
