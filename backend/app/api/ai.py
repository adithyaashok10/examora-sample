from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import Dict, Any, List, Optional

from backend.app.database.session import get_db
from backend.app.models.models import (
    User, Exam, Question, AccessibilityIssue, AISuggestion
)
from backend.app.schemas.schemas import (
    ImageDescriptionRequest, DiagramDescriptionRequest,
    ReadabilityRequest, ColorDependencyRequest,
    AISuggestionResponse, AISuggestionDecision
)
from backend.app.ai.ai_service import AIService
from backend.app.security.deps import require_faculty, log_audit_action

router = APIRouter(prefix="/ai", tags=["AI Accessibility Assistant"])


@router.post("/image-description")
def generate_image_description(
    req: ImageDescriptionRequest,
    current_user: User = Depends(require_faculty)
):
    try:
        return AIService.generate_image_description(req.image_url, req.context)
    except Exception as e:
        return {
            "suggested_alt_text": "Visual educational element with labeled axes and components.",
            "confidence_score": 0.70,
            "rationale": f"Fallback generated due to AI service unavailability: {str(e)}",
            "is_demo_generation": True
        }


@router.post("/diagram-description")
def generate_diagram_description(
    req: DiagramDescriptionRequest,
    current_user: User = Depends(require_faculty)
):
    try:
        return AIService.generate_diagram_description(req.diagram_context, req.element_labels)
    except Exception as e:
        return {
            "suggested_description": "Topological diagram depicting state progression across labeled nodes.",
            "confidence_score": 0.70,
            "rationale": f"Fallback generated due to AI service unavailability: {str(e)}",
            "is_demo_generation": True
        }


@router.post("/readability")
def improve_readability(
    req: ReadabilityRequest,
    current_user: User = Depends(require_faculty)
):
    try:
        return AIService.improve_readability(req.text)
    except Exception as e:
        return {
            "original_text": req.text,
            "suggested_text": req.text,
            "confidence_score": 0.70,
            "rationale": f"Fallback generated due to AI service unavailability: {str(e)}",
            "is_demo_generation": True
        }


@router.post("/color-dependency")
def neutralize_color(
    req: ColorDependencyRequest,
    current_user: User = Depends(require_faculty)
):
    try:
        return AIService.neutralize_color_dependency(req.question_text, req.chart_or_diagram_notes)
    except Exception as e:
        return {
            "original_text": req.question_text,
            "suggested_text": req.question_text + " (Refer to Component A labeled with distinct marker).",
            "confidence_score": 0.70,
            "rationale": f"Fallback generated due to AI service unavailability: {str(e)}",
            "is_demo_generation": True
        }


@router.get("/suggestions/exam/{exam_id}", response_model=List[AISuggestionResponse])
def get_exam_ai_suggestions(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    suggestions = db.query(AISuggestion).filter(AISuggestion.exam_id == exam_id).order_by(AISuggestion.created_at.desc()).all()
    return suggestions


@router.get("/suggestions/issue/{issue_id}", response_model=List[AISuggestionResponse])
def get_issue_ai_suggestions(
    issue_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    issue = db.query(AccessibilityIssue).filter(AccessibilityIssue.id == issue_id).first()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    if current_user.role != "admin" and issue.exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    suggestions = db.query(AISuggestion).filter(AISuggestion.issue_id == issue_id).order_by(AISuggestion.created_at.desc()).all()
    return suggestions


@router.post("/suggestions/{issue_id}/generate", response_model=AISuggestionResponse)
def generate_suggestion_for_issue(
    issue_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    issue = db.query(AccessibilityIssue).filter(AccessibilityIssue.id == issue_id).first()
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")

    exam = issue.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    q = issue.question

    # Determine suggestion type
    if issue.category == "images":
        ai_res = AIService.generate_image_description(
            q.image_url if q else None,
            q.question_text if q else issue.description
        )
        s_type = "image_alt"
        orig_text = q.image_alt_text or "" if q else ""
        sugg_text = ai_res["suggested_alt_text"]
    elif issue.category == "color_contrast":
        ai_res = AIService.neutralize_color_dependency(q.question_text if q else issue.description)
        s_type = "color_neutrality"
        orig_text = q.question_text if q else ""
        sugg_text = ai_res["suggested_text"]
    elif issue.category == "mathematics":
        ai_res = AIService.generate_latex_assistance(q.question_text if q else "")
        s_type = "latex_math"
        orig_text = q.latex_content or (q.question_text if q else "")
        sugg_text = ai_res["suggested_latex"]
    else:
        ai_res = AIService.improve_readability(q.question_text if q else issue.description)
        s_type = "readability"
        orig_text = q.question_text if q else ""
        sugg_text = ai_res["suggested_text"]

    suggestion = AISuggestion(
        issue_id=issue.id,
        exam_id=exam.id,
        question_id=q.id if q else None,
        suggestion_type=s_type,
        original_content=orig_text,
        suggested_content=sugg_text,
        confidence_score=ai_res["confidence_score"],
        rationale=ai_res["rationale"],
        is_demo_generation=ai_res["is_demo_generation"],
        faculty_decision="pending"
    )
    db.add(suggestion)
    db.commit()
    db.refresh(suggestion)

    log_audit_action(
        db, current_user.id, "GENERATE_AI_SUGGESTION", "ai_suggestion", str(suggestion.id),
        {"type": s_type, "demo_mode": ai_res["is_demo_generation"]}
    )

    return suggestion


@router.post("/suggestions/{suggestion_id}/decision", response_model=AISuggestionResponse)
def decide_ai_suggestion(
    suggestion_id: int,
    decision_in: AISuggestionDecision,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    sugg = db.query(AISuggestion).filter(AISuggestion.id == suggestion_id).first()
    if not sugg:
        raise HTTPException(status_code=404, detail="Suggestion not found")

    exam = sugg.issue.exam if sugg.issue else (sugg.question.exam if sugg.question else (db.query(Exam).filter(Exam.id == sugg.exam_id).first() if sugg.exam_id else None))
    if current_user.role != "admin" and exam and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    sugg.faculty_decision = decision_in.decision
    if decision_in.edited_content:
        sugg.faculty_edited_content = decision_in.edited_content

    # If faculty accepted or edited, apply the fix to the question and resolve the issue
    q = sugg.question or (db.query(Question).filter(Question.id == sugg.question_id).first() if sugg.question_id else None)
    if decision_in.decision in ["accepted", "edited"] and q:
        content_to_apply = decision_in.edited_content if decision_in.decision == "edited" else sugg.suggested_content

        if sugg.suggestion_type == "image_alt":
            q.image_alt_text = content_to_apply
        elif sugg.suggestion_type in ["color_neutrality", "readability"]:
            q.question_text = content_to_apply
        elif sugg.suggestion_type == "latex_math":
            q.latex_content = content_to_apply
            q.mathml_content = AIService.latex_to_mathml(content_to_apply)

        # Resolve associated issue
        if sugg.issue:
            sugg.issue.status = "resolved"

    elif decision_in.decision == "rejected":
        # Keep original content unchanged
        pass

    db.commit()
    db.refresh(sugg)

    log_audit_action(
        db, current_user.id, "DECIDE_AI_SUGGESTION", "ai_suggestion", str(sugg.id),
        {"decision": decision_in.decision}
    )

    return sugg
