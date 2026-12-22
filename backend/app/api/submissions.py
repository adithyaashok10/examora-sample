import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Dict, Any

from backend.app.database.session import get_db
from backend.app.models.models import (
    User, Exam, ExamStatus, Question, QuestionOption, QuestionType,
    StudentSubmission, StudentAnswer, Result, SubmissionStatus
)
from backend.app.schemas.schemas import (
    StartExamResponse, StudentQuestionView, StudentQuestionOption,
    SaveAnswerRequest, SaveAnswerResponse, SubmitExamRequest,
    StudentSubmissionResultReview, StudentAnswerReview,
    FacultySubmissionSummary, ExamSubmissionsOverview, GradeSubmissionRequest
)
from backend.app.security.deps import get_current_user, require_student, require_faculty, log_audit_action
from backend.app.api.exams import is_student_eligible_for_exam

router = APIRouter(tags=["Student Examination Submissions"])

GRADE_MIN_PERCENT = {
    "A": 80.0,
    "B": 60.0,
    "C": 50.0,
    "D": 40.0,
}


def compute_grade_and_pass(total_score: float, exam: Exam) -> tuple[float, str, bool]:
    """Compute percentage, letter grade, and pass/fail status from pass_grade or passing_marks."""
    pct = round((total_score / exam.total_marks * 100.0), 1) if exam.total_marks > 0 else 0.0
    if pct >= 80.0:
        grade = "A"
    elif pct >= 60.0:
        grade = "B"
    elif pct >= 50.0:
        grade = "C"
    elif pct >= 40.0:
        grade = "D"
    else:
        grade = "F"

    if exam.pass_grade and exam.pass_grade.strip().upper() in GRADE_MIN_PERCENT:
        min_pct = GRADE_MIN_PERCENT[exam.pass_grade.strip().upper()]
        is_passed = pct >= min_pct
    else:
        is_passed = total_score >= exam.passing_marks

    return pct, grade, is_passed


def evaluate_and_finalize_submission(sub: StudentSubmission, db: Session, is_auto: bool = False) -> Result:
    """Evaluate objective questions, record final scores, and create or update the official Result record."""
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    sub.status = SubmissionStatus.AUTO_SUBMITTED if is_auto else SubmissionStatus.SUBMITTED
    sub.submitted_at = sub.end_time_deadline if (is_auto and now > sub.end_time_deadline) else now

    total_score = 0.0
    exam = sub.exam
    for ans in sub.answers:
        q = ans.question
        if q.question_type == QuestionType.MCQ:
            correct_opt = db.query(QuestionOption).filter(
                QuestionOption.question_id == q.id,
                QuestionOption.is_correct == True
            ).first()
            if correct_opt and ans.selected_option_id == correct_opt.id:
                ans.marks_awarded = q.marks
                total_score += q.marks
            else:
                ans.marks_awarded = 0.0
            ans.is_evaluated = True

    sub.total_score = total_score
    db.commit()

    pct, grade, is_passed = compute_grade_and_pass(total_score, exam)

    # Check for existing Result
    result = db.query(Result).filter(Result.submission_id == sub.id).first()
    if not result:
        result = Result(
            submission_id=sub.id,
            student_id=sub.student_id,
            exam_id=exam.id,
            total_marks=exam.total_marks,
            marks_obtained=total_score,
            percentage=pct,
            grade=grade,
            is_passed=is_passed,
            published_at=now
        )
        db.add(result)
    else:
        result.total_marks = exam.total_marks
        result.marks_obtained = total_score
        result.percentage = pct
        result.grade = grade
        result.is_passed = is_passed

    db.commit()
    db.refresh(result)

    action = "AUTO_SUBMIT_EXAM" if is_auto else "SUBMIT_EXAM"
    log_audit_action(
        db, sub.student_id, action, "submission", str(sub.id),
        {"total_score": total_score, "percentage": pct, "is_auto": is_auto}
    )
    return result


@router.post("/exams/{exam_id}/start", response_model=StartExamResponse)
def start_exam(
    exam_id: int,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if exam.status != ExamStatus.PUBLISHED:
        raise HTTPException(status_code=400, detail="Examination is not currently published for attempts.")

    eligible, ineligible_reason = is_student_eligible_for_exam(current_user, exam)
    if not eligible:
        raise HTTPException(
            status_code=403,
            detail=ineligible_reason or "You are not enrolled in the target course, year, or semester for this examination."
        )

    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)

    # Enforce exam calendar schedule windows
    if exam.start_time and now < exam.start_time:
        raise HTTPException(status_code=400, detail="Examination has not started yet. Please wait for the scheduled start time.")
    if exam.end_time and now > exam.end_time:
        raise HTTPException(status_code=400, detail="Examination window has concluded. Attempts are no longer permitted.")

    # Inspect all previous submissions by this student for this exam
    existing_subs = (
        db.query(StudentSubmission)
        .filter(
            StudentSubmission.exam_id == exam.id,
            StudentSubmission.student_id == current_user.id
        )
        .order_by(StudentSubmission.id.asc())
        .all()
    )

    active_sub = None
    completed_count = 0
    for candidate in existing_subs:
        if candidate.status == SubmissionStatus.IN_PROGRESS:
            if now > candidate.end_time_deadline:
                evaluate_and_finalize_submission(candidate, db, is_auto=True)
                completed_count += 1
            elif active_sub is None:
                active_sub = candidate
        else:
            completed_count += 1

    allowed_attempts = max(1, exam.max_attempts or 1)

    if active_sub is not None:
        sub = active_sub
        attempt_number = completed_count + 1
    else:
        if completed_count >= allowed_attempts:
            if allowed_attempts == 1:
                raise HTTPException(
                    status_code=400,
                    detail="You have already submitted this examination (maximum 1 attempt allowed)."
                )
            raise HTTPException(
                status_code=400,
                detail=f"Attempt limit reached: you have already submitted {completed_count} of {allowed_attempts} allowed attempts for this examination."
            )

        calculated_deadline = now + datetime.timedelta(minutes=exam.duration_minutes)
        if exam.end_time and exam.end_time < calculated_deadline:
            calculated_deadline = exam.end_time

        sub = StudentSubmission(
            exam_id=exam.id,
            student_id=current_user.id,
            start_time=now,
            end_time_deadline=calculated_deadline,
            status=SubmissionStatus.IN_PROGRESS
        )
        db.add(sub)
        db.commit()
        db.refresh(sub)
        attempt_number = completed_count + 1
        log_audit_action(
            db, current_user.id, "START_EXAM", "submission", str(sub.id),
            {"attempt_number": attempt_number, "max_attempts": allowed_attempts}
        )

    remaining = max(0, int((sub.end_time_deadline - now).total_seconds()))

    return StartExamResponse(
        submission_id=sub.id,
        exam_id=exam.id,
        title=exam.title,
        subject=exam.subject,
        duration_minutes=exam.duration_minutes,
        start_time=sub.start_time,
        end_time_deadline=sub.end_time_deadline,
        server_time=now,
        remaining_seconds=remaining,
        total_questions=len(exam.questions),
        attempt_number=attempt_number,
        max_attempts=allowed_attempts
    )


@router.get("/submissions/{submission_id}/exam", response_model=Dict[str, Any])
def get_submission_exam_content(
    submission_id: int,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    sub = db.query(StudentSubmission).filter(StudentSubmission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission session not found")
    if sub.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized: Access denied to other students' examination sessions.")

    # Prevent accessing active exam view after submission
    if sub.status in [SubmissionStatus.SUBMITTED, SubmissionStatus.AUTO_SUBMITTED]:
        raise HTTPException(status_code=400, detail="Examination has already been submitted.")

    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    # Check if deadline passed
    if now > sub.end_time_deadline and sub.status == SubmissionStatus.IN_PROGRESS:
        evaluate_and_finalize_submission(sub, db, is_auto=True)
        raise HTTPException(status_code=400, detail="Examination time has expired. Your answers have been recorded.")

    exam = sub.exam
    # Fetch questions and securely omit answers/explanations
    questions = db.query(Question).filter(Question.exam_id == exam.id).order_by(Question.question_number).all()
    saved_answers = {a.question_id: a for a in sub.answers}

    q_views = []
    for q in questions:
        ans = saved_answers.get(q.id)
        saved_dict = None
        if ans:
            saved_dict = {
                "selected_option_id": ans.selected_option_id,
                "text_response": ans.text_response,
                "code_response": ans.code_response,
                "saved_at": ans.saved_at
            }

        opts = [
            StudentQuestionOption(id=opt.id, option_label=opt.option_label, option_text=opt.option_text)
            for opt in q.options
        ]

        q_views.append(StudentQuestionView(
            id=q.id,
            question_number=q.question_number,
            question_text=q.question_text,
            question_type=q.question_type,
            marks=q.marks,
            page_number=q.page_number,
            latex_content=q.latex_content,
            mathml_content=q.mathml_content,
            image_url=q.image_url,
            image_alt_text=q.image_alt_text,
            diagram_description=q.diagram_description,
            table_data=q.table_data,
            options=opts,
            saved_answer=saved_dict
        ))

    remaining = max(0, int((sub.end_time_deadline - now).total_seconds()))

    return {
        "submission_id": sub.id,
        "exam_id": exam.id,
        "title": exam.title,
        "subject": exam.subject,
        "duration_minutes": exam.duration_minutes,
        "remaining_seconds": remaining,
        "end_time_deadline": sub.end_time_deadline,
        "questions": q_views
    }


@router.put("/submissions/{submission_id}/answers", response_model=SaveAnswerResponse)
def save_student_answer(
    submission_id: int,
    ans_in: SaveAnswerRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    sub = db.query(StudentSubmission).filter(StudentSubmission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")
    if sub.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized: Access denied to other students' examination submissions.")

    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    if now > sub.end_time_deadline or sub.status != SubmissionStatus.IN_PROGRESS:
        if sub.status == SubmissionStatus.IN_PROGRESS:
            evaluate_and_finalize_submission(sub, db, is_auto=True)
        raise HTTPException(status_code=400, detail="Cannot save answer: Time has expired or exam is already submitted.")

    # Validate that question belongs to this exam
    question = db.query(Question).filter(
        Question.id == ans_in.question_id,
        Question.exam_id == sub.exam_id
    ).first()
    if not question:
        raise HTTPException(status_code=400, detail="Invalid question: Question does not belong to this examination.")

    # If MCQ, validate option belongs to question
    if question.question_type == QuestionType.MCQ and ans_in.selected_option_id is not None:
        opt = db.query(QuestionOption).filter(
            QuestionOption.id == ans_in.selected_option_id,
            QuestionOption.question_id == question.id
        ).first()
        if not opt:
            raise HTTPException(status_code=400, detail="Invalid option: Selected option does not belong to this question.")

    ans = db.query(StudentAnswer).filter(
        StudentAnswer.submission_id == sub.id,
        StudentAnswer.question_id == ans_in.question_id
    ).first()

    if not ans:
        ans = StudentAnswer(
            submission_id=sub.id,
            question_id=ans_in.question_id,
            selected_option_id=ans_in.selected_option_id,
            text_response=ans_in.text_response,
            code_response=ans_in.code_response,
            saved_at=now
        )
        db.add(ans)
    else:
        ans.selected_option_id = ans_in.selected_option_id
        ans.text_response = ans_in.text_response
        ans.code_response = ans_in.code_response
        ans.saved_at = now

    db.commit()
    return SaveAnswerResponse(
        status="saved",
        question_id=ans_in.question_id,
        saved_at=ans.saved_at,
        message="Answer auto-saved securely on server."
    )


@router.post("/submissions/{submission_id}/submit")
def submit_examination(
    submission_id: int,
    req: SubmitExamRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    sub = db.query(StudentSubmission).filter(StudentSubmission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")
    if sub.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized: Access denied to other students' examination submissions.")

    # Prevent duplicate submission
    if sub.status in [SubmissionStatus.SUBMITTED, SubmissionStatus.AUTO_SUBMITTED]:
        return {
            "message": "Exam was already submitted.",
            "submission_id": sub.id,
            "status": sub.status,
            "marks_obtained": sub.total_score,
            "total_marks": sub.exam.total_marks
        }

    result = evaluate_and_finalize_submission(sub, db, is_auto=False)

    return {
        "message": "Examination submitted successfully.",
        "submission_id": sub.id,
        "submitted_at": sub.submitted_at,
        "marks_obtained": result.marks_obtained,
        "total_marks": result.total_marks,
        "percentage": result.percentage,
        "grade": result.grade,
        "is_passed": result.is_passed
    }


@router.get("/submissions/{submission_id}/result", response_model=StudentSubmissionResultReview)
def get_submission_result_review(
    submission_id: int,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db)
):
    sub = db.query(StudentSubmission).filter(StudentSubmission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")
    if sub.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized: Cannot view another student's examination results.")

    if sub.status not in [SubmissionStatus.SUBMITTED, SubmissionStatus.AUTO_SUBMITTED]:
        raise HTTPException(status_code=400, detail="Examination is still in progress and has not been submitted.")

    exam = sub.exam
    result = sub.result
    total_score = sub.total_score if sub.total_score is not None else (result.marks_obtained if result else 0.0)
    pct, grade, is_passed = compute_grade_and_pass(total_score, exam)

    # Build answer reviews
    answers_map = {a.question_id: a for a in sub.answers}
    answer_reviews: List[StudentAnswerReview] = []

    questions = db.query(Question).filter(Question.exam_id == exam.id).order_by(Question.question_number).all()
    for q in questions:
        ans = answers_map.get(q.id)
        selected_opt = None
        if ans and ans.selected_option_id:
            selected_opt = db.query(QuestionOption).filter(QuestionOption.id == ans.selected_option_id).first()

        answer_reviews.append(StudentAnswerReview(
            question_id=q.id,
            question_number=q.question_number,
            question_text=q.question_text,
            question_type=q.question_type,
            marks=q.marks,
            latex_content=q.latex_content,
            mathml_content=q.mathml_content,
            image_url=q.image_url,
            image_alt_text=q.image_alt_text,
            diagram_description=q.diagram_description,
            selected_option_id=ans.selected_option_id if ans else None,
            selected_option_label=selected_opt.option_label if selected_opt else None,
            selected_option_text=selected_opt.option_text if selected_opt else None,
            text_response=ans.text_response if ans else None,
            code_response=ans.code_response if ans else None,
            marks_awarded=ans.marks_awarded if ans else None,
            is_evaluated=ans.is_evaluated if ans else False,
            evaluator_comments=ans.evaluator_comments if ans else None
        ))

    return StudentSubmissionResultReview(
        submission_id=sub.id,
        exam_id=exam.id,
        exam_title=exam.title,
        subject=exam.subject,
        total_marks=exam.total_marks,
        marks_obtained=total_score,
        percentage=pct,
        grade=grade,
        is_passed=is_passed,
        status=sub.status,
        start_time=sub.start_time,
        end_time_deadline=sub.end_time_deadline,
        submitted_at=sub.submitted_at,
        answers=answer_reviews
    )


# --- Faculty Examination Submissions & Evaluation Endpoints ---

@router.get("/exams/{exam_id}/submissions", response_model=ExamSubmissionsOverview)
def get_exam_submissions_for_faculty(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    subs = db.query(StudentSubmission).filter(StudentSubmission.exam_id == exam_id).order_by(StudentSubmission.start_time.desc()).all()

    summaries = []
    total_evaluated = 0
    scores = []

    for s in subs:
        score = s.total_score if s.total_score is not None else 0.0
        pct, grade, is_passed = compute_grade_and_pass(score, exam)
        if s.status in [SubmissionStatus.SUBMITTED, SubmissionStatus.AUTO_SUBMITTED, SubmissionStatus.EVALUATED]:
            scores.append(score)
        if s.status == SubmissionStatus.EVALUATED or (s.result and s.result.status == "published"):
            total_evaluated += 1

        summaries.append(FacultySubmissionSummary(
            submission_id=s.id,
            student_id=s.student_id,
            student_name=s.student.full_name if s.student else f"Student #{s.student_id}",
            student_email=s.student.email if s.student else "",
            status=s.status,
            start_time=s.start_time,
            submitted_at=s.submitted_at,
            total_score=s.total_score,
            total_marks=exam.total_marks,
            percentage=pct if s.status != SubmissionStatus.IN_PROGRESS else None,
            grade=grade if s.status != SubmissionStatus.IN_PROGRESS else None,
            is_passed=is_passed if s.status != SubmissionStatus.IN_PROGRESS else None
        ))

    avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0

    return ExamSubmissionsOverview(
        exam_id=exam.id,
        exam_title=exam.title,
        subject=exam.subject,
        total_marks=exam.total_marks,
        total_submissions=len(subs),
        evaluated_submissions=total_evaluated,
        average_score=avg_score,
        submissions=summaries
    )


@router.get("/exams/{exam_id}/submissions/{submission_id}", response_model=StudentSubmissionResultReview)
def get_exam_submission_detail_for_faculty(
    exam_id: int,
    submission_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    sub = db.query(StudentSubmission).filter(
        StudentSubmission.id == submission_id,
        StudentSubmission.exam_id == exam_id
    ).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")

    result = sub.result
    total_score = sub.total_score if sub.total_score is not None else (result.marks_obtained if result else 0.0)
    pct, grade, is_passed = compute_grade_and_pass(total_score, exam)

    answers_map = {a.question_id: a for a in sub.answers}
    answer_reviews: List[StudentAnswerReview] = []

    questions = db.query(Question).filter(Question.exam_id == exam.id).order_by(Question.question_number).all()
    for q in questions:
        ans = answers_map.get(q.id)
        selected_opt = None
        if ans and ans.selected_option_id:
            selected_opt = db.query(QuestionOption).filter(QuestionOption.id == ans.selected_option_id).first()

        answer_reviews.append(StudentAnswerReview(
            question_id=q.id,
            question_number=q.question_number,
            question_text=q.question_text,
            question_type=q.question_type,
            marks=q.marks,
            latex_content=q.latex_content,
            mathml_content=q.mathml_content,
            image_url=q.image_url,
            image_alt_text=q.image_alt_text,
            diagram_description=q.diagram_description,
            selected_option_id=ans.selected_option_id if ans else None,
            selected_option_label=selected_opt.option_label if selected_opt else None,
            selected_option_text=selected_opt.option_text if selected_opt else None,
            text_response=ans.text_response if ans else None,
            code_response=ans.code_response if ans else None,
            marks_awarded=ans.marks_awarded if ans else None,
            is_evaluated=ans.is_evaluated if ans else False,
            evaluator_comments=ans.evaluator_comments if ans else None
        ))

    return StudentSubmissionResultReview(
        submission_id=sub.id,
        exam_id=exam.id,
        exam_title=exam.title,
        subject=exam.subject,
        total_marks=exam.total_marks,
        marks_obtained=total_score,
        percentage=pct,
        grade=grade,
        is_passed=is_passed,
        status=sub.status,
        start_time=sub.start_time,
        end_time_deadline=sub.end_time_deadline,
        submitted_at=sub.submitted_at,
        answers=answer_reviews
    )


@router.put("/submissions/{submission_id}/grade")
def grade_student_submission(
    submission_id: int,
    grade_req: GradeSubmissionRequest,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    sub = db.query(StudentSubmission).filter(StudentSubmission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")
    exam = sub.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    answers_map = {a.question_id: a for a in sub.answers}
    for item in grade_req.grades:
        if item.question_id in answers_map:
            ans = answers_map[item.question_id]
            ans.marks_awarded = min(ans.question.marks, max(0.0, float(item.marks_awarded)))
            ans.is_evaluated = True
            if item.evaluator_comments:
                ans.evaluator_comments = item.evaluator_comments

    # Recalculate total score
    total_score = sum((a.marks_awarded or 0.0) for a in sub.answers)
    sub.total_score = total_score
    sub.status = SubmissionStatus.EVALUATED
    if grade_req.faculty_feedback:
        sub.faculty_feedback = grade_req.faculty_feedback

    pct, grade, is_passed = compute_grade_and_pass(total_score, exam)

    result = db.query(Result).filter(Result.submission_id == sub.id).first()
    if not result:
        result = Result(
            submission_id=sub.id,
            student_id=sub.student_id,
            exam_id=exam.id,
            total_marks=exam.total_marks,
            marks_obtained=total_score,
            percentage=pct,
            grade=grade,
            is_passed=is_passed,
            status="published"
        )
        db.add(result)
    else:
        result.total_marks = exam.total_marks
        result.marks_obtained = total_score
        result.percentage = pct
        result.grade = grade
        result.is_passed = is_passed
        result.status = "published"

    db.commit()
    log_audit_action(db, current_user.id, "GRADE_SUBMISSION", "submission", str(sub.id), {"total_score": total_score})

    return {
        "message": "Submission evaluated successfully.",
        "submission_id": sub.id,
        "total_score": total_score,
        "percentage": pct,
        "grade": grade,
        "is_passed": is_passed
    }


@router.get("/results/{exam_id}")
def get_exam_results_overview(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    return get_exam_submissions_for_faculty(exam_id, current_user, db)
