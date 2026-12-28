import os
import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List, Dict, Any

from backend.app.database.session import get_db
from backend.app.models.models import (
    User, Exam, Question, ValidationRun, AccessibilityIssue, AccessibilityReport, DocumentUpload,
    StudentSubmission, Result, SubmissionStatus
)
from backend.app.schemas.schemas import (
    ValidationRunResponse, AccessibilityIssueResponse, IssueResolutionRequest
)
from backend.app.validators.rule_based_validator import RuleBasedAccessibilityValidator
from backend.app.services.report_generator import generate_pdf_compliance_report
from backend.app.services.remediation_service import AccessibilityRemediationService
from backend.app.security.deps import require_faculty, log_audit_action

router = APIRouter(prefix="/accessibility", tags=["Accessibility Validation"])


@router.post("/validate/{exam_id}", response_model=ValidationRunResponse)
@router.post("/revalidate/{exam_id}", response_model=ValidationRunResponse)
def run_accessibility_validation(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    questions = db.query(Question).filter(Question.exam_id == exam.id).order_by(Question.question_number).all()

    # Clear previous unresolved issues for a clean re-run
    db.query(AccessibilityIssue).filter(
        AccessibilityIssue.exam_id == exam.id,
        AccessibilityIssue.status == "unresolved"
    ).delete()

    # Lookup latest uploaded document metadata for measurable contrast, headings & document tables
    latest_doc = (
        db.query(DocumentUpload)
        .filter(DocumentUpload.exam_id == exam.id)
        .order_by(DocumentUpload.created_at.desc())
        .first()
    )
    doc_metadata = latest_doc.raw_extracted_data if latest_doc else None

    # Execute deterministic rule-based accessibility validator
    val_result = RuleBasedAccessibilityValidator.validate_exam(exam, questions, document_metadata=doc_metadata)

    # Persist ValidationRun
    v_run = ValidationRun(
        exam_id=exam.id,
        overall_score=val_result["overall_score"],
        category_scores=val_result["category_scores"],
        passed_checks=val_result["passed_checks"],
        failed_checks=val_result["failed_checks"],
        manual_review_checks=val_result["manual_review_checks"],
        critical_issues=val_result["critical_issues"],
        high_issues=val_result["high_issues"],
        medium_issues=val_result["medium_issues"],
        low_issues=val_result["low_issues"],
        informational_issues=val_result["informational_issues"]
    )
    db.add(v_run)
    db.commit()
    db.refresh(v_run)

    # Persist generated issues
    issue_responses = []
    for issue_data in val_result["issues"]:
        issue = AccessibilityIssue(
            exam_id=exam.id,
            question_id=issue_data.get("question_id"),
            issue_code=issue_data["issue_code"],
            category=issue_data["category"],
            severity=issue_data["severity"],
            element_type=issue_data["element_type"],
            page_or_q_number=issue_data.get("page_or_q_number"),
            description=issue_data["description"],
            detection_method=issue_data["detection_method"],
            suggested_correction=issue_data.get("suggested_correction"),
            wcag_guideline=issue_data.get("wcag_guideline"),
            requires_manual_review=issue_data.get("requires_manual_review", False),
            status="unresolved"
        )
        db.add(issue)
        db.commit()
        db.refresh(issue)
        issue_responses.append(issue)

    # Update Exam accessibility score
    exam.accessibility_score = val_result["overall_score"]
    exam.last_validated_at = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    db.commit()

    log_audit_action(
        db, current_user.id, "VALIDATE_ACCESSIBILITY", "exam", str(exam.id),
        {"score": val_result["overall_score"], "issues_found": len(issue_responses)}
    )

    return ValidationRunResponse(
        id=v_run.id,
        exam_id=exam.id,
        overall_score=v_run.overall_score,
        category_scores=v_run.category_scores,
        passed_checks=v_run.passed_checks,
        failed_checks=v_run.failed_checks,
        manual_review_checks=v_run.manual_review_checks,
        critical_issues=v_run.critical_issues,
        high_issues=v_run.high_issues,
        medium_issues=v_run.medium_issues,
        low_issues=v_run.low_issues,
        informational_issues=v_run.informational_issues,
        run_at=v_run.run_at,
        issues=[AccessibilityIssueResponse.model_validate(i) for i in issue_responses]
    )


@router.get("/issues/{exam_id}", response_model=List[AccessibilityIssueResponse])
def get_exam_issues(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    issues = db.query(AccessibilityIssue).filter(AccessibilityIssue.exam_id == exam_id).all()
    return issues


@router.post("/issues/{issue_id}/resolve", response_model=AccessibilityIssueResponse)
def resolve_accessibility_issue(
    issue_id: int,
    req: IssueResolutionRequest,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    issue = db.query(AccessibilityIssue).filter(AccessibilityIssue.id == issue_id).first()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    
    if current_user.role != "admin" and issue.exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    issue.status = req.status
    db.commit()
    db.refresh(issue)

    log_audit_action(db, current_user.id, "RESOLVE_ISSUE", "issue", str(issue.id), {"status": req.status})
    return issue


@router.get("/report/{exam_id}", response_model=Dict[str, Any])
def get_accessibility_report_data(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    runs = (
        db.query(ValidationRun)
        .filter(ValidationRun.exam_id == exam.id)
        .order_by(ValidationRun.run_at.asc())
        .all()
    )
    last_run = runs[-1] if runs else None

    issues = db.query(AccessibilityIssue).filter(AccessibilityIssue.exam_id == exam.id).all()
    unresolved = [i for i in issues if i.status == "unresolved"]
    resolved = [i for i in issues if i.status == "resolved"]

    validation_history = [
        {
            "id": r.id,
            "run_at": r.run_at.isoformat() if r.run_at else None,
            "overall_score": r.overall_score,
            "passed_checks": r.passed_checks,
            "failed_checks": r.failed_checks,
            "critical_issues": r.critical_issues,
            "high_issues": r.high_issues,
            "medium_issues": r.medium_issues,
            "low_issues": r.low_issues,
            "category_scores": r.category_scores or {},
        }
        for r in runs
    ]

    return {
        "exam_id": exam.id,
        "exam_title": exam.title,
        "subject": exam.subject,
        "faculty_name": exam.faculty.full_name,
        "overall_score": exam.accessibility_score,
        "last_validated_at": exam.last_validated_at,
        "total_issues": len(issues),
        "unresolved_count": len(unresolved),
        "resolved_count": len(resolved),
        "passed_checks": last_run.passed_checks if last_run else 0,
        "failed_checks": last_run.failed_checks if last_run else len(issues),
        "category_scores": last_run.category_scores if last_run else {},
        "critical_issues": sum(1 for i in unresolved if i.severity == "critical"),
        "high_issues": sum(1 for i in unresolved if i.severity == "high"),
        "medium_issues": sum(1 for i in unresolved if i.severity == "medium"),
        "low_issues": sum(1 for i in unresolved if i.severity == "low"),
        "validation_history": validation_history,
        "issues": [AccessibilityIssueResponse.model_validate(i) for i in issues]
    }


@router.get("/analytics", response_model=Dict[str, Any])
def get_accessibility_analytics(
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    """
    Aggregated Reports & Analytics endpoint matching HLD/LLD specifications:
    - Accessibility score & category averages across courseware
    - Top recurring accessibility issue codes & resolution rates
    - Exam usage statistics & student performance summary
    """
    exam_query = db.query(Exam)
    if current_user.role != "admin":
        exam_query = exam_query.filter(Exam.faculty_id == current_user.id)
    exams = exam_query.order_by(Exam.created_at.desc()).all()
    exam_ids = [e.id for e in exams]

    if not exam_ids:
        return {
            "total_exams": 0,
            "validated_exams": 0,
            "published_exams": 0,
            "average_accessibility_score": 0.0,
            "total_issues": 0,
            "resolved_issues": 0,
            "unresolved_issues": 0,
            "category_averages": {},
            "top_issue_codes": [],
            "exam_performance": [],
        }

    validated_exams = [e for e in exams if e.last_validated_at is not None]
    published_exams = [e for e in exams if e.status == "published"]
    avg_score = (
        round(sum((e.accessibility_score or 0.0) for e in validated_exams) / len(validated_exams), 1)
        if validated_exams else 0.0
    )

    all_issues = db.query(AccessibilityIssue).filter(AccessibilityIssue.exam_id.in_(exam_ids)).all()
    resolved_count = sum(1 for i in all_issues if i.status == "resolved")
    unresolved_count = sum(1 for i in all_issues if i.status == "unresolved")

    issue_map: Dict[str, Dict[str, Any]] = {}
    for iss in all_issues:
        entry = issue_map.setdefault(iss.issue_code, {
            "issue_code": iss.issue_code,
            "category": iss.category,
            "severity": iss.severity,
            "total": 0,
            "unresolved": 0,
            "resolved": 0,
        })
        entry["total"] += 1
        if iss.status == "resolved":
            entry["resolved"] += 1
        else:
            entry["unresolved"] += 1
    top_issue_codes = sorted(issue_map.values(), key=lambda x: (-x["total"], x["issue_code"]))[:10]

    # Category averages from latest validation run per exam
    cat_totals: Dict[str, List[float]] = {}
    for e in validated_exams:
        latest = (
            db.query(ValidationRun)
            .filter(ValidationRun.exam_id == e.id)
            .order_by(ValidationRun.run_at.desc())
            .first()
        )
        if latest and latest.category_scores:
            for k, v in latest.category_scores.items():
                cat_totals.setdefault(k, []).append(float(v))
    category_averages = {
        k: round(sum(vals) / len(vals), 1)
        for k, vals in cat_totals.items() if vals
    }

    # Usage & student performance analysis per exam
    submissions = db.query(StudentSubmission).filter(StudentSubmission.exam_id.in_(exam_ids)).all()
    results = db.query(Result).filter(Result.exam_id.in_(exam_ids)).all()
    subs_by_exam: Dict[int, List[StudentSubmission]] = {}
    for s in submissions:
        subs_by_exam.setdefault(s.exam_id, []).append(s)
    res_by_exam: Dict[int, List[Result]] = {}
    for r in results:
        res_by_exam.setdefault(r.exam_id, []).append(r)

    exam_performance = []
    for e in exams:
        e_subs = subs_by_exam.get(e.id, [])
        e_res = res_by_exam.get(e.id, [])
        passed_res = sum(1 for r in e_res if r.is_passed)
        avg_pct = round(sum(r.percentage for r in e_res) / len(e_res), 1) if e_res else None
        pass_rate = round((passed_res / len(e_res)) * 100.0, 1) if e_res else None
        exam_performance.append({
            "exam_id": e.id,
            "title": e.title,
            "subject": e.subject,
            "status": e.status,
            "accessibility_score": e.accessibility_score,
            "submission_count": len(e_subs),
            "evaluated_count": len(e_res),
            "pass_rate_pct": pass_rate,
            "average_score_pct": avg_pct,
        })

    return {
        "total_exams": len(exams),
        "validated_exams": len(validated_exams),
        "published_exams": len(published_exams),
        "average_accessibility_score": avg_score,
        "total_issues": len(all_issues),
        "resolved_issues": resolved_count,
        "unresolved_issues": unresolved_count,
        "category_averages": category_averages,
        "top_issue_codes": top_issue_codes,
        "exam_performance": exam_performance,
    }


@router.get("/download-report/{exam_id}")
def download_pdf_report(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    last_run = (
        db.query(ValidationRun)
        .filter(ValidationRun.exam_id == exam.id)
        .order_by(ValidationRun.run_at.desc())
        .first()
    )

    issues = db.query(AccessibilityIssue).filter(AccessibilityIssue.exam_id == exam.id).all()

    report_payload = {
        "exam_title": exam.title,
        "subject": exam.subject,
        "faculty_name": exam.faculty.full_name,
        "generated_at": datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).strftime("%Y-%m-%d %H:%M UTC"),
        "overall_score": exam.accessibility_score,
        "category_scores": last_run.category_scores if last_run else {},
        "critical_issues": sum(1 for i in issues if i.severity == "critical" and i.status == "unresolved"),
        "high_issues": sum(1 for i in issues if i.severity == "high" and i.status == "unresolved"),
        "medium_issues": sum(1 for i in issues if i.severity == "medium" and i.status == "unresolved"),
        "low_issues": sum(1 for i in issues if i.severity == "low" and i.status == "unresolved"),
        "passed_checks": last_run.passed_checks if last_run else 10,
        "issues_list": [
            {
                "code": i.issue_code,
                "category": i.category,
                "severity": i.severity.upper(),
                "location": f"Q{i.page_or_q_number}" if i.page_or_q_number else "Doc",
                "status": i.status.capitalize(),
                "description": (i.description[:75] + "...") if len(i.description) > 75 else i.description
            }
            for i in issues[:20]
        ]
    }

    pdf_filename = f"Examora_Audit_Report_Exam_{exam.id}.pdf"
    pdf_path = generate_pdf_compliance_report(report_payload, pdf_filename)

    return FileResponse(
        path=pdf_path,
        media_type="application/pdf",
        filename=pdf_filename
    )


@router.post("/remediate/{exam_id}")
def remediate_exam_accessibility(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    result = AccessibilityRemediationService.remediate_exam(db, exam_id)
    log_audit_action(
        db, current_user.id, "REMEDIATE_ACCESSIBILITY", "exam", str(exam.id),
        {"score_before": result.get("score_before"), "score_after": result.get("score_after")}
    )
    return result


@router.post("/remediate-all")
def remediate_all_faculty_courseware(
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    result = AccessibilityRemediationService.remediate_all_faculty_exams(db, current_user.id)
    log_audit_action(
        db, current_user.id, "REMEDIATE_ALL_COURSEWARE", "faculty", str(current_user.id),
        {"avg_before": result.get("average_score_before"), "avg_after": result.get("average_score_after")}
    )
    return result


@router.get("/scoring-methodology")
def get_scoring_methodology():
    """
    Returns explicit, transparent documentation of the accessibility scoring methodology,
    category weights, penalty multipliers, and non-certification legal disclaimer.
    """
    return {
        "title": "Examora WCAG 2.2 Level AA Rule-Based Scoring Methodology",
        "two_dimensional_evaluation_model": {
            "dimension_a": {
                "name": "Examination Content Accessibility Score",
                "description": "Deterministic rule-based evaluation of uploaded examination documents and questions."
            },
            "dimension_b": {
                "name": "Application Interface Accessibility",
                "description": "Continuous automated (axe-core) and keyboard/screen-reader compliance of portal UI components."
            }
        },
        "weights": {
            "images": 0.20,
            "headings": 0.15,
            "color_contrast": 0.15,
            "mathematics": 0.15,
            "tables": 0.10,
            "keyboard": 0.10,
            "text_readability": 0.10,
            "links": 0.05
        },
        "severity_penalty_formula": {
            "critical_barrier_penalty": 12.0,
            "high_severity_penalty": 6.0,
            "medium_severity_penalty": 2.5,
            "low_severity_penalty": 1.0,
            "formula": "overall_score = max(0.0, min(100.0, round(weighted_score - (penalty_sum * 0.4), 1)))"
        },
        "disclaimer": "The calculated accessibility score represents rule-based document validation conforming to WCAG 2.2 AA evaluation rules and does not constitute official legal or third-party WCAG certification. Final compliance requires verification with certified assistive technologies and real students."
    }
