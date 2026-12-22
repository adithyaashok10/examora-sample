import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from backend.app.database.session import get_db
from backend.app.models.models import (
    User, AccessibilityProfile, Exam, ExamStatus, StudentSubmission, Result, SubmissionStatus
)
from backend.app.schemas.schemas import (
    AccessibilityProfileUpdate, AccessibilityProfileResponse,
    ExamResponse, StudentResultDetail
)
from backend.app.security.deps import get_current_user, require_student, log_audit_action
from backend.app.api.submissions import compute_grade_and_pass
from backend.app.api.exams import is_student_eligible_for_exam

router = APIRouter(prefix="/student", tags=["Student"])


@router.get("/profile", response_model=AccessibilityProfileResponse)
def get_student_accessibility_profile(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    profile = db.query(AccessibilityProfile).filter(AccessibilityProfile.user_id == current_user.id).first()
    if not profile:
        profile = AccessibilityProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


@router.put("/profile", response_model=AccessibilityProfileResponse)
def update_student_accessibility_profile(
    profile_in: AccessibilityProfileUpdate,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    profile = db.query(AccessibilityProfile).filter(AccessibilityProfile.user_id == current_user.id).first()
    if not profile:
        profile = AccessibilityProfile(user_id=current_user.id)
        db.add(profile)

    for field, value in profile_in.model_dump().items():
        setattr(profile, field, value)

    db.commit()
    db.refresh(profile)
    log_audit_action(db, current_user.id, "UPDATE_PROFILE", "accessibility_profile", str(profile.id), {"category": profile.category})
    return profile


@router.get("/exams", response_model=List[ExamResponse])
def get_available_exams_for_student(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    # Retrieve exams that are PUBLISHED
    exams = db.query(Exam).filter(Exam.status == ExamStatus.PUBLISHED).order_by(Exam.created_at.desc()).all()
    student_subs = (
        db.query(StudentSubmission)
        .filter(StudentSubmission.student_id == current_user.id)
        .all()
    )
    subs_by_exam = {}
    for s in student_subs:
        subs_by_exam.setdefault(s.exam_id, []).append(s)

    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    results = []
    for e in exams:
        eligible, _ = is_student_eligible_for_exam(current_user, e)
        if not eligible:
            continue

        item = ExamResponse.model_validate(e)
        item.questions_count = len(e.questions)

        exam_subs = subs_by_exam.get(e.id, [])
        attempts_used = 0
        has_active = False
        for s in exam_subs:
            if s.status == SubmissionStatus.IN_PROGRESS and now <= s.end_time_deadline:
                has_active = True
            else:
                attempts_used += 1

        allowed_attempts = max(1, e.max_attempts or 1)
        remaining_attempts = max(0, allowed_attempts - attempts_used)
        within_window = not (
            (e.start_time and now < e.start_time) or
            (e.end_time and now > e.end_time)
        )

        item.max_attempts = allowed_attempts
        item.attempts_used = attempts_used
        item.remaining_attempts = remaining_attempts
        item.has_in_progress_attempt = has_active
        item.can_attempt = within_window and (has_active or attempts_used < allowed_attempts)
        results.append(item)
    return results


@router.get("/results", response_model=List[StudentResultDetail])
def get_student_exam_results(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    # Only return student's own verified results
    submissions = (
        db.query(StudentSubmission)
        .filter(StudentSubmission.student_id == current_user.id)
        .order_by(StudentSubmission.created_at.desc())
        .all()
    )

    results_list = []
    for s in submissions:
        exam = s.exam
        marks_obtained = s.total_score if s.total_score is not None else 0.0
        pct, grade, is_passed = compute_grade_and_pass(marks_obtained, exam)

        results_list.append(StudentResultDetail(
            result_id=s.id,
            exam_id=exam.id,
            exam_title=exam.title,
            subject=exam.subject,
            total_marks=exam.total_marks,
            marks_obtained=marks_obtained,
            percentage=pct,
            grade=grade,
            status=s.status,
            is_passed=is_passed,
            submission_time=s.submitted_at or s.end_time_deadline
        ))

    return results_list
