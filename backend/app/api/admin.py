from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List

from backend.app.database.session import get_db
from backend.app.models.models import (
    User, UserRole, Exam, ExamStatus, StudentSubmission, AuditLog
)
from backend.app.schemas.schemas import (
    AdminDashboardStats, UserResponse, AuditLogResponse, StudentCategorizationUpdate
)
from backend.app.security.deps import require_admin, log_audit_action
from backend.app.api.exams import _clean_course_list

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/dashboard", response_model=AdminDashboardStats)
def get_admin_dashboard_metrics(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    total_users = db.query(User).count()
    student_count = db.query(User).filter(User.role == UserRole.STUDENT).count()
    faculty_count = db.query(User).filter(User.role == UserRole.FACULTY).count()
    admin_count = db.query(User).filter(User.role == UserRole.ADMIN).count()

    total_exams = db.query(Exam).count()
    published_exams = db.query(Exam).filter(Exam.status == ExamStatus.PUBLISHED).count()
    draft_exams = db.query(Exam).filter(Exam.status == ExamStatus.DRAFT).count()
    total_submissions = db.query(StudentSubmission).count()

    avg_score_res = db.query(func.avg(Exam.accessibility_score)).scalar()
    avg_score = round(float(avg_score_res or 0.0), 1)

    return AdminDashboardStats(
        total_users=total_users,
        student_count=student_count,
        faculty_count=faculty_count,
        admin_count=admin_count,
        total_exams=total_exams,
        published_exams=published_exams,
        draft_exams=draft_exams,
        total_submissions=total_submissions,
        avg_accessibility_score=avg_score,
        system_status="operational"
    )


@router.get("/users", response_model=List[UserResponse])
def get_all_users(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    users = db.query(User).order_by(User.id.asc()).all()
    return users


@router.put("/users/{user_id}/role", response_model=UserResponse)
def update_user_role(
    user_id: int,
    new_role: str,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    if new_role not in [UserRole.STUDENT, UserRole.FACULTY, UserRole.ADMIN]:
        raise HTTPException(status_code=400, detail="Invalid role specified")

    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    old_role = target_user.role
    target_user.role = new_role
    db.commit()
    db.refresh(target_user)

    log_audit_action(
        db, current_user.id, "CHANGE_USER_ROLE", "user", str(target_user.id),
        {"old_role": old_role, "new_role": new_role}
    )
    return target_user


@router.put("/users/{user_id}/academic-profile", response_model=UserResponse)
def update_user_academic_profile(
    user_id: int,
    payload: StudentCategorizationUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    cleaned_courses = _clean_course_list(payload.enrolled_courses)

    target_user.enrolled_courses = cleaned_courses
    target_user.academic_year = (payload.academic_year or "").strip() or None
    target_user.semester = (payload.semester or "").strip() or None
    db.commit()
    db.refresh(target_user)

    log_audit_action(
        db, current_user.id, "UPDATE_STUDENT_CATEGORIZATION", "user", str(target_user.id),
        {
            "enrolled_courses": cleaned_courses,
            "academic_year": target_user.academic_year,
            "semester": target_user.semester,
        }
    )
    return target_user


@router.get("/audit-logs", response_model=List[AuditLogResponse])
def get_audit_logs(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()
    return logs
