from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from backend.app.database.session import get_db
from backend.app.models.models import User, Exam, Question, QuestionOption
from backend.app.schemas.schemas import QuestionCreate, QuestionUpdate, QuestionResponse
from backend.app.security.deps import require_faculty, log_audit_action
from backend.app.ai.ai_service import AIService

router = APIRouter(tags=["Questions"])


@router.post("/exams/{exam_id}/questions", response_model=QuestionResponse, status_code=status.HTTP_201_CREATED)
def add_question(
    exam_id: int,
    q_in: QuestionCreate,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    resolved_mathml = q_in.mathml_content
    if q_in.latex_content and not resolved_mathml:
        resolved_mathml = AIService.latex_to_mathml(q_in.latex_content)

    new_q = Question(
        exam_id=exam_id,
        question_number=q_in.question_number,
        question_text=q_in.question_text,
        question_type=q_in.question_type,
        marks=q_in.marks,
        page_number=q_in.page_number,
        latex_content=q_in.latex_content,
        mathml_content=resolved_mathml,
        image_url=q_in.image_url,
        image_alt_text=q_in.image_alt_text,
        diagram_description=q_in.diagram_description,
        table_data=q_in.table_data,
        explanation=q_in.explanation,
        correct_answer=q_in.correct_answer,
    )
    db.add(new_q)
    db.commit()
    db.refresh(new_q)

    # Add options if provided
    for opt in q_in.options:
        new_opt = QuestionOption(
            question_id=new_q.id,
            option_label=opt.option_label,
            option_text=opt.option_text,
            is_correct=opt.is_correct,
            explanation=opt.explanation
        )
        db.add(new_opt)

    db.commit()
    db.refresh(new_q)
    log_audit_action(db, current_user.id, "ADD_QUESTION", "question", str(new_q.id))
    return new_q


@router.get("/exams/{exam_id}/questions", response_model=List[QuestionResponse])
def get_exam_questions(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    
    questions = db.query(Question).filter(Question.exam_id == exam_id).order_by(Question.question_number).all()
    return questions


@router.put("/questions/{question_id}", response_model=QuestionResponse)
def update_question(
    question_id: int,
    q_in: QuestionUpdate,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    q = db.query(Question).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    
    if current_user.role != "admin" and q.exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    data = q_in.model_dump(exclude_unset=True)
    options_data = data.pop("options", None)

    for field, value in data.items():
        setattr(q, field, value)

    if "latex_content" in data and "mathml_content" not in data:
        q.mathml_content = AIService.latex_to_mathml(q.latex_content) if q.latex_content else None

    if options_data is not None:
        # Replace options
        db.query(QuestionOption).filter(QuestionOption.question_id == q.id).delete()
        for opt in options_data:
            new_opt = QuestionOption(
                question_id=q.id,
                option_label=opt.get("option_label", "A"),
                option_text=opt.get("option_text", ""),
                is_correct=opt.get("is_correct", False),
                explanation=opt.get("explanation")
            )
            db.add(new_opt)

    db.commit()
    db.refresh(q)
    log_audit_action(db, current_user.id, "UPDATE_QUESTION", "question", str(q.id))
    return q


@router.delete("/questions/{question_id}", status_code=status.HTTP_200_OK)
def delete_question(
    question_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    q = db.query(Question).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    
    if current_user.role != "admin" and q.exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    db.delete(q)
    db.commit()
    log_audit_action(db, current_user.id, "DELETE_QUESTION", "question", str(question_id))
    return {"message": "Question deleted successfully"}
