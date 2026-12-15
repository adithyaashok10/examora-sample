from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
import datetime

from backend.app.database.session import get_db
from backend.app.models.models import (
    User, Exam, ExamStatus, Question, QuestionOption,
    AccessibilityIssue, AISuggestion, IssueSeverity
)
from backend.app.schemas.schemas import (
    ExamCreate, ExamUpdate, ExamResponse,
    BulkExamActionRequest, BulkExamFailureItem, BulkExamActionResponse
)
from backend.app.security.deps import require_faculty, log_audit_action

router = APIRouter(prefix="/exams", tags=["Examinations"])


def _has_exam_access(exam: Exam, current_user: User) -> bool:
    return current_user.role == "admin" or exam.faculty_id == current_user.id


def _get_publish_blocker(exam: Exam, db: Session) -> str | None:
    """Return a human-readable error if the exam cannot be published yet."""
    if len(exam.questions) == 0:
        return "Cannot publish an examination with 0 questions."

    if not exam.last_validated_at:
        return (
            "Cannot publish examination: The exam must undergo accessibility validation "
            "before publishing. Please run the validation audit."
        )

    unresolved_critical = db.query(AccessibilityIssue).filter(
        AccessibilityIssue.exam_id == exam.id,
        AccessibilityIssue.severity == IssueSeverity.CRITICAL,
        AccessibilityIssue.status == "unresolved"
    ).count()
    if unresolved_critical > 0:
        return (
            f"Cannot publish examination: {unresolved_critical} Critical accessibility "
            "barrier(s) remain unresolved. Please review and resolve them first."
        )

    return None


def _delete_exam_record(exam: Exam, db: Session) -> None:
    """Delete any detached AI suggestions tied to the exam, then delete the exam."""
    db.query(AISuggestion).filter(AISuggestion.exam_id == exam.id).delete(synchronize_session=False)
    db.delete(exam)


@router.post("", response_model=ExamResponse, status_code=status.HTTP_201_CREATED)
def create_exam(
    exam_in: ExamCreate,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    new_exam = Exam(
        title=exam_in.title,
        subject=exam_in.subject,
        description=exam_in.description or "",
        faculty_id=current_user.id,
        duration_minutes=exam_in.duration_minutes,
        total_marks=exam_in.total_marks,
        passing_marks=exam_in.passing_marks,
        pass_grade=exam_in.pass_grade,
        max_attempts=exam_in.max_attempts,
        status=ExamStatus.DRAFT,
        start_time=exam_in.start_time,
        end_time=exam_in.end_time
    )
    db.add(new_exam)
    db.commit()
    db.refresh(new_exam)
    
    log_audit_action(db, current_user.id, "CREATE_EXAM", "exam", str(new_exam.id), {"title": new_exam.title})
    res = ExamResponse.model_validate(new_exam)
    res.questions_count = 0
    return res


@router.get("", response_model=List[ExamResponse])
def get_faculty_exams(
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    if current_user.role == "admin":
        exams = db.query(Exam).order_by(Exam.created_at.desc()).all()
    else:
        exams = db.query(Exam).filter(Exam.faculty_id == current_user.id).order_by(Exam.created_at.desc()).all()

    results = []
    for e in exams:
        item = ExamResponse.model_validate(e)
        item.questions_count = len(e.questions)
        results.append(item)
    return results


@router.post("/bulk-delete", response_model=BulkExamActionResponse)
def bulk_delete_exams(
    payload: BulkExamActionRequest,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    unique_ids = list(dict.fromkeys(payload.exam_ids))
    if not unique_ids:
        raise HTTPException(status_code=400, detail="No examinations selected.")

    exams_by_id = {
        e.id: e for e in db.query(Exam).filter(Exam.id.in_(unique_ids)).all()
    }

    succeeded_ids: List[int] = []
    failed: List[BulkExamFailureItem] = []

    for exam_id in unique_ids:
        exam = exams_by_id.get(exam_id)
        if not exam:
            failed.append(BulkExamFailureItem(exam_id=exam_id, reason="Exam not found"))
            continue
        if not _has_exam_access(exam, current_user):
            failed.append(BulkExamFailureItem(exam_id=exam_id, title=exam.title, reason="Unauthorized"))
            continue

        _delete_exam_record(exam, db)
        succeeded_ids.append(exam_id)

    if succeeded_ids:
        db.commit()
        log_audit_action(
            db, current_user.id, "BULK_DELETE_EXAMS", "exam",
            ",".join(str(i) for i in succeeded_ids),
            {"deleted_count": len(succeeded_ids), "failed_count": len(failed)}
        )
    elif failed and all(item.reason == "Unauthorized" for item in failed):
        raise HTTPException(status_code=403, detail="Unauthorized to delete selected examinations")

    msg = f"Deleted {len(succeeded_ids)} examination(s)."
    if failed:
        msg += f" {len(failed)} failed."
    return BulkExamActionResponse(succeeded_ids=succeeded_ids, failed=failed, message=msg)


@router.post("/bulk-publish", response_model=BulkExamActionResponse)
def bulk_publish_exams(
    payload: BulkExamActionRequest,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    unique_ids = list(dict.fromkeys(payload.exam_ids))
    if not unique_ids:
        raise HTTPException(status_code=400, detail="No examinations selected.")

    exams_by_id = {
        e.id: e for e in db.query(Exam).filter(Exam.id.in_(unique_ids)).all()
    }

    succeeded_ids: List[int] = []
    skipped_ids: List[int] = []
    failed: List[BulkExamFailureItem] = []
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)

    for exam_id in unique_ids:
        exam = exams_by_id.get(exam_id)
        if not exam:
            failed.append(BulkExamFailureItem(exam_id=exam_id, reason="Exam not found"))
            continue
        if not _has_exam_access(exam, current_user):
            failed.append(BulkExamFailureItem(exam_id=exam_id, title=exam.title, reason="Unauthorized"))
            continue
        if exam.status == ExamStatus.PUBLISHED:
            skipped_ids.append(exam_id)
            continue

        blocker = _get_publish_blocker(exam, db)
        if blocker:
            failed.append(BulkExamFailureItem(exam_id=exam_id, title=exam.title, reason=blocker))
            continue

        exam.status = ExamStatus.PUBLISHED
        exam.updated_at = now
        succeeded_ids.append(exam_id)

    if succeeded_ids:
        db.commit()
        log_audit_action(
            db, current_user.id, "BULK_PUBLISH_EXAMS", "exam",
            ",".join(str(i) for i in succeeded_ids),
            {"published_count": len(succeeded_ids), "skipped_count": len(skipped_ids), "failed_count": len(failed)}
        )
    elif failed and all(item.reason == "Unauthorized" for item in failed):
        raise HTTPException(status_code=403, detail="Unauthorized to publish selected examinations")

    parts = [f"Published {len(succeeded_ids)} examination(s)."]
    if skipped_ids:
        parts.append(f"{len(skipped_ids)} already published.")
    if failed:
        parts.append(f"{len(failed)} could not be published.")
    return BulkExamActionResponse(
        succeeded_ids=succeeded_ids,
        skipped_ids=skipped_ids,
        failed=failed,
        message=" ".join(parts)
    )


@router.get("/{exam_id}", response_model=ExamResponse)
def get_exam_details(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    
    # Check faculty ownership or admin
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized access to this examination")

    item = ExamResponse.model_validate(exam)
    item.questions_count = len(exam.questions)
    return item


@router.put("/{exam_id}", response_model=ExamResponse)
def update_exam(
    exam_id: int,
    exam_in: ExamUpdate,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    for field, value in exam_in.model_dump(exclude_unset=True).items():
        setattr(exam, field, value)

    db.commit()
    db.refresh(exam)
    log_audit_action(db, current_user.id, "UPDATE_EXAM", "exam", str(exam.id))
    
    res = ExamResponse.model_validate(exam)
    res.questions_count = len(exam.questions)
    return res


@router.delete("/{exam_id}", status_code=status.HTTP_200_OK)
def delete_exam(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    if not _has_exam_access(exam, current_user):
        raise HTTPException(status_code=403, detail="Unauthorized")

    _delete_exam_record(exam, db)
    db.commit()
    log_audit_action(db, current_user.id, "DELETE_EXAM", "exam", str(exam_id))
    return {"message": "Examination deleted successfully"}


@router.post("/{exam_id}/publish", response_model=ExamResponse)
def publish_exam(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    if not _has_exam_access(exam, current_user):
        raise HTTPException(status_code=403, detail="Unauthorized")

    blocker = _get_publish_blocker(exam, db)
    if blocker:
        raise HTTPException(status_code=400, detail=blocker)

    exam.status = ExamStatus.PUBLISHED
    exam.updated_at = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(exam)

    log_audit_action(db, current_user.id, "PUBLISH_EXAM", "exam", str(exam.id))
    res = ExamResponse.model_validate(exam)
    res.questions_count = len(exam.questions)
    return res
