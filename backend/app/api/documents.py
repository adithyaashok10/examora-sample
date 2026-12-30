import os
import uuid
import datetime
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, Form, Body, status, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.orm.attributes import flag_modified
from typing import Optional, List, Dict, Any

from backend.app.core.config import settings
from backend.app.database.session import get_db
from backend.app.models.models import (
    User, Exam, DocumentUpload, Question, QuestionOption, QuestionType
)
from backend.app.schemas.schemas import (
    DocumentUploadResponse, DocumentStatusResponse, ExtractedContentResponse, ExtractedQuestionSchema
)
from backend.app.document_processing.extractor import DocumentProcessingEngine
from backend.app.security.deps import require_faculty, log_audit_action
from backend.app.ai.ai_service import AIService

router = APIRouter(prefix="/documents", tags=["Document Processing"])


def _build_status_response(doc_upload: DocumentUpload) -> DocumentStatusResponse:
    raw = doc_upload.raw_extracted_data or {}
    status_val = doc_upload.extraction_status or "pending"
    default_prog = 100 if status_val == "completed" else (0 if status_val == "failed" else 15)
    default_stage = "completed" if status_val == "completed" else ("failed" if status_val == "failed" else "queued")
    return DocumentStatusResponse(
        document_id=doc_upload.id,
        exam_id=doc_upload.exam_id,
        original_filename=doc_upload.original_filename,
        file_type=doc_upload.file_type,
        file_size_bytes=doc_upload.file_size_bytes,
        extraction_status=status_val,
        processing_progress=int(raw.get("processing_progress", default_prog)),
        processing_stage=str(raw.get("processing_stage", default_stage)),
        total_pages=int(raw.get("total_pages", 1)),
        pages_processed=int(raw.get("pages_processed", 1 if status_val == "completed" else 0)),
        scanned_pages_count=int(raw.get("scanned_pages_count", 0)),
        native_text_pages_count=int(raw.get("native_text_pages_count", 0)),
        images_extracted_count=int(raw.get("images_extracted_count", 0)),
        extracted_questions_count=doc_upload.extracted_questions_count or 0,
        ocr_applied=bool(raw.get("ocr_applied", False)),
        error_message=doc_upload.error_message,
        created_at=doc_upload.created_at,
    )


def _run_document_processing_task(
    document_id: int,
    bind_engine: Any,
    file_path: str,
    file_ext: str,
    doc_token: str,
    force_ocr: bool = False,
) -> None:
    LocalSession = sessionmaker(autocommit=False, autoflush=False, bind=bind_engine)
    db = LocalSession()
    try:
        doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
        if not doc_upload:
            return

        def on_progress(stage: str, pages_done: int, total_pages: int, percent: int) -> None:
            current_raw = dict(doc_upload.raw_extracted_data or {})
            current_raw["processing_stage"] = stage
            current_raw["pages_processed"] = pages_done
            current_raw["total_pages"] = max(1, total_pages)
            current_raw["processing_progress"] = percent
            doc_upload.raw_extracted_data = current_raw
            flag_modified(doc_upload, "raw_extracted_data")
            db.commit()

        extraction_result = DocumentProcessingEngine.process_file(
            file_path,
            file_ext,
            doc_id=doc_token,
            force_ocr=force_ocr,
            progress_callback=on_progress,
        )
        extracted_questions = extraction_result.get("questions", [])
        doc_upload.raw_extracted_data = extraction_result
        doc_upload.extracted_questions_count = len(extracted_questions)
        doc_upload.extraction_status = "completed"
        doc_upload.error_message = None
        flag_modified(doc_upload, "raw_extracted_data")
        db.commit()
    except Exception as e:
        db.rollback()
        doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
        if doc_upload:
            current_raw = dict(doc_upload.raw_extracted_data or {})
            current_raw["processing_stage"] = "failed"
            current_raw["processing_progress"] = 0
            doc_upload.raw_extracted_data = current_raw
            doc_upload.extraction_status = "failed"
            doc_upload.error_message = str(e)
            flag_modified(doc_upload, "raw_extracted_data")
            db.commit()
    finally:
        db.close()


@router.post("/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_examination_document(
    background_tasks: BackgroundTasks,
    exam_id: int = Form(...),
    file: UploadFile = File(...),
    async_process: bool = Form(default=False),
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    # Validate extension
    file_ext = os.path.splitext(file.filename or "")[1].lower()
    if file_ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{file_ext}'. Allowed formats: {settings.ALLOWED_EXTENSIONS}"
        )

    # Read content and enforce size limits
    content = await file.read()
    file_size_bytes = len(content)
    if file_size_bytes == 0:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty (0 bytes)."
        )
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if file_size_bytes > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB}MB."
        )

    # Save safely with sanitized basename and UUID prefix (prevents path traversal)
    safe_filename = os.path.basename(file.filename or "upload").replace("/", "_").replace("\\", "_")
    unique_filename = f"{uuid.uuid4().hex}_{safe_filename}"
    file_path = os.path.join(settings.UPLOAD_DIR, unique_filename)
    with open(file_path, "wb") as f:
        f.write(content)

    doc_token = uuid.uuid4().hex[:8]

    if async_process:
        doc_upload = DocumentUpload(
            exam_id=exam_id,
            original_filename=file.filename or safe_filename,
            stored_path=file_path,
            file_size_bytes=file_size_bytes,
            file_type=file_ext.replace(".", ""),
            extraction_status="processing",
            extracted_questions_count=0,
            raw_extracted_data={
                "processing_stage": "queued",
                "processing_progress": 5,
                "pages_processed": 0,
                "total_pages": 1,
            },
            error_message=None,
        )
        db.add(doc_upload)
        db.commit()
        db.refresh(doc_upload)

        background_tasks.add_task(
            _run_document_processing_task,
            doc_upload.id,
            db.get_bind(),
            file_path,
            file_ext,
            doc_token,
            False,
        )

        log_audit_action(
            db, current_user.id, "UPLOAD_DOCUMENT", "document", str(doc_upload.id),
            {"filename": file.filename, "async_process": True}
        )

        return DocumentUploadResponse(
            document_id=doc_upload.id,
            exam_id=exam_id,
            original_filename=doc_upload.original_filename,
            file_type=doc_upload.file_type,
            file_size_bytes=doc_upload.file_size_bytes,
            extraction_status=doc_upload.extraction_status,
            extracted_questions_count=0,
            error_message=None,
            created_at=doc_upload.created_at,
        )

    # Process file synchronously with document extraction engine
    try:
        extraction_result = DocumentProcessingEngine.process_file(file_path, file_ext, doc_id=doc_token)
        extracted_questions = extraction_result.get("questions", [])
        status_val = "completed"
        err_msg = None
    except Exception as e:
        extraction_result = {"processing_stage": "failed", "processing_progress": 0}
        extracted_questions = []
        status_val = "failed"
        err_msg = str(e)

    doc_upload = DocumentUpload(
        exam_id=exam_id,
        original_filename=file.filename or safe_filename,
        stored_path=file_path,
        file_size_bytes=file_size_bytes,
        file_type=file_ext.replace(".", ""),
        extraction_status=status_val,
        extracted_questions_count=len(extracted_questions),
        raw_extracted_data=extraction_result,
        error_message=err_msg
    )
    db.add(doc_upload)
    db.commit()
    db.refresh(doc_upload)

    log_audit_action(
        db, current_user.id, "UPLOAD_DOCUMENT", "document", str(doc_upload.id),
        {"filename": file.filename, "questions_extracted": len(extracted_questions)}
    )

    return DocumentUploadResponse(
        document_id=doc_upload.id,
        exam_id=exam_id,
        original_filename=doc_upload.original_filename,
        file_type=doc_upload.file_type,
        file_size_bytes=doc_upload.file_size_bytes,
        extraction_status=doc_upload.extraction_status,
        extracted_questions_count=doc_upload.extracted_questions_count,
        error_message=doc_upload.error_message,
        created_at=doc_upload.created_at
    )


@router.get("/exam/{exam_id}", response_model=List[DocumentStatusResponse])
def list_exam_documents(
    exam_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db),
):
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    uploads = (
        db.query(DocumentUpload)
        .filter(DocumentUpload.exam_id == exam_id)
        .order_by(DocumentUpload.created_at.desc())
        .all()
    )
    return [_build_status_response(u) for u in uploads]


@router.get("/{document_id}/status", response_model=DocumentStatusResponse)
def get_document_processing_status(
    document_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db),
):
    doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
    if not doc_upload:
        raise HTTPException(status_code=404, detail="Document not found")
    exam = doc_upload.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")
    return _build_status_response(doc_upload)


@router.get("/{document_id}/extracted-content", response_model=ExtractedContentResponse)
def get_extracted_content(
    document_id: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
    if not doc_upload:
        raise HTTPException(status_code=404, detail="Document not found")

    exam = doc_upload.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    raw_data = doc_upload.raw_extracted_data or {}
    questions_raw = raw_data.get("questions", [])
    
    questions = []
    for q in questions_raw:
        questions.append(ExtractedQuestionSchema(
            question_number=q.get("question_number", 1),
            question_text=q.get("question_text", ""),
            question_type=q.get("question_type", "descriptive"),
            marks=float(q.get("marks", 2.0)),
            page_number=q.get("page_number", 1),
            options=q.get("options", []),
            latex_content=q.get("latex_content"),
            table_data=q.get("table_data"),
            image_found=q.get("image_found", False),
            table_found=q.get("table_found", False),
            accessibility_warnings=q.get("accessibility_warnings", []),
            source_type=q.get("source_type", "native_text"),
            extraction_confidence=float(q.get("extraction_confidence", 0.90)),
            requires_manual_verification=bool(q.get("requires_manual_verification", False)),
            subquestions=q.get("subquestions", []),
            images=q.get("images", []),
            image_url=q.get("image_url") or (q.get("images", [{}])[0].get("image_url") if q.get("images") else None),
            image_alt_text=q.get("image_alt_text") or (q.get("images", [{}])[0].get("alt_text") if q.get("images") else None),
            diagram_description=q.get("diagram_description") or (q.get("images", [{}])[0].get("diagram_description") if q.get("images") else None),
            is_verified=bool(q.get("is_verified", False)),
            part=q.get("part"),
            module=q.get("module"),
            is_or_alternative=bool(q.get("is_or_alternative", False)),
            alternative_group=q.get("alternative_group"),
            tables=q.get("tables", []),
            pages=q.get("pages", [q.get("page_number", 1)])
        ))

    pending_count = sum(1 for q in questions if not q.is_verified)

    return ExtractedContentResponse(
        document_id=doc_upload.id,
        extraction_status=doc_upload.extraction_status,
        total_questions=len(questions),
        confidence_score=float(raw_data.get("confidence_score", 0.85)),
        requires_manual_verification=bool(raw_data.get("requires_manual_verification", True)),
        questions=questions,
        structural_headings=raw_data.get("structural_headings", ["Section A: Questions"]),
        total_pages=raw_data.get("total_pages", 1),
        scanned_pages_count=raw_data.get("scanned_pages_count", 0),
        native_text_pages_count=raw_data.get("native_text_pages_count", 1),
        images_extracted_count=raw_data.get("images_extracted_count", 0),
        ocr_applied=raw_data.get("ocr_applied", False),
        verification_pending_count=pending_count,
        page_previews=raw_data.get("page_previews", []),
        examination_metadata=raw_data.get("examination_metadata", {}),
        instructions=raw_data.get("instructions", []),
        error_message=doc_upload.error_message,
    )


@router.put("/{document_id}/extracted-content", response_model=ExtractedContentResponse)
def update_extracted_content(
    document_id: int,
    payload: Dict[str, Any] = Body(...),
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    """
    Saves faculty edits and verification status of questions before importing into exam.
    """
    doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
    if not doc_upload:
        raise HTTPException(status_code=404, detail="Document not found")

    exam = doc_upload.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    raw_data = dict(doc_upload.raw_extracted_data or {})
    updated_questions = payload.get("questions")
    if updated_questions is not None:
        raw_data["questions"] = updated_questions
        doc_upload.extracted_questions_count = len(updated_questions)

    # Check if all questions are verified
    all_verified = all(q.get("is_verified", False) for q in raw_data.get("questions", []))
    raw_data["requires_manual_verification"] = not all_verified

    doc_upload.raw_extracted_data = raw_data
    flag_modified(doc_upload, "raw_extracted_data")
    db.commit()
    db.refresh(doc_upload)

    return get_extracted_content(document_id, current_user, db)


@router.post("/{document_id}/reprocess", response_model=ExtractedContentResponse)
def reprocess_document(
    document_id: int,
    force_ocr: bool = Body(default=False, embed=True),
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    """
    Re-runs extraction on an existing document with optional forced full-page OCR.
    """
    doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
    if not doc_upload:
        raise HTTPException(status_code=404, detail="Document not found")

    exam = doc_upload.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    if not os.path.exists(doc_upload.stored_path):
        raise HTTPException(status_code=404, detail="Original document file not found on server.")

    try:
        doc_token = uuid.uuid4().hex[:8]
        new_result = DocumentProcessingEngine.process_file(
            doc_upload.stored_path,
            doc_upload.file_type,
            doc_id=doc_token,
            force_ocr=force_ocr
        )
        doc_upload.raw_extracted_data = new_result
        doc_upload.extracted_questions_count = len(new_result.get("questions", []))
        doc_upload.extraction_status = "completed"
        doc_upload.error_message = None
        flag_modified(doc_upload, "raw_extracted_data")
        db.commit()
        db.refresh(doc_upload)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Reprocessing failed: {str(e)}")

    return get_extracted_content(document_id, current_user, db)


@router.get("/{document_id}/pages/{page_number}/preview")
def get_page_preview(
    document_id: int,
    page_number: int,
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    """
    Serves a high-resolution page preview PNG for side-by-side faculty inspection.
    """
    doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
    if not doc_upload:
        raise HTTPException(status_code=404, detail="Document not found")

    exam = doc_upload.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    raw_data = doc_upload.raw_extracted_data or {}
    previews = raw_data.get("page_previews", [])

    # Check if page preview exists in list
    matching = [p for p in previews if f"_p{page_number}." in p]
    if matching:
        rel_path = matching[0].lstrip("/")
        full_path = os.path.join(os.path.dirname(settings.UPLOAD_DIR), rel_path)
        if not os.path.exists(full_path):
            full_path = os.path.join(settings.UPLOAD_DIR, "page_previews", os.path.basename(matching[0]))
        if os.path.exists(full_path):
            return FileResponse(full_path, media_type="image/png")

    # Render on demand if PDF
    if doc_upload.file_type == "pdf" and os.path.exists(doc_upload.stored_path):
        import pymupdf
        from backend.app.document_processing.image_processor import ImageProcessor
        doc = pymupdf.open(doc_upload.stored_path)
        if 1 <= page_number <= len(doc):
            page = doc[page_number - 1]
            preview_url = ImageProcessor.render_page_preview(page, page_number - 1, document_id)
            doc.close()
            filename = os.path.basename(preview_url)
            full_path = os.path.join(ImageProcessor.get_page_previews_dir(), filename)
            if os.path.exists(full_path):
                return FileResponse(full_path, media_type="image/png")

    raise HTTPException(status_code=404, detail=f"Preview not available for page {page_number}")


@router.get("/images/{image_filename}")
def get_extracted_image(
    image_filename: str,
    current_user: User = Depends(require_faculty)
):
    """
    Safely serves an extracted question image or diagram.
    Prevents path traversal.
    """
    safe_name = os.path.basename(image_filename)
    from backend.app.document_processing.image_processor import ImageProcessor
    full_path = os.path.join(ImageProcessor.get_extracted_images_dir(), safe_name)
    if not os.path.exists(full_path):
        raise HTTPException(status_code=404, detail="Image not found")
    
    ext = os.path.splitext(safe_name)[1].lower()
    media_type = "image/png" if ext == ".png" else "image/jpeg"
    return FileResponse(full_path, media_type=media_type)


@router.post("/{document_id}/apply-to-exam", status_code=status.HTTP_200_OK)
def apply_extracted_content_to_exam(
    document_id: int,
    verified_questions: Optional[List[Dict[str, Any]]] = Body(default=None),
    current_user: User = Depends(require_faculty),
    db: Session = Depends(get_db)
):
    doc_upload = db.query(DocumentUpload).filter(DocumentUpload.id == document_id).first()
    if not doc_upload:
        raise HTTPException(status_code=404, detail="Document not found")
    
    exam = doc_upload.exam
    if current_user.role != "admin" and exam.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    raw_data = doc_upload.raw_extracted_data or {}
    questions_raw = verified_questions if (verified_questions and len(verified_questions) > 0) else raw_data.get("questions", [])
    if not questions_raw:
        raise HTTPException(status_code=400, detail="No extracted questions to apply.")

    # Insert into exam questions atomically
    added_count = 0
    current_highest_num = db.query(Question).filter(Question.exam_id == exam.id).count()

    try:
        for idx, q_data in enumerate(questions_raw):
            # Extract associated images if present
            imgs = q_data.get("images", [])
            first_img = imgs[0] if imgs else {}
            img_url = q_data.get("image_url") or first_img.get("image_url")
            img_alt = q_data.get("image_alt_text") or first_img.get("alt_text")
            diag_desc = q_data.get("diagram_description") or first_img.get("diagram_description") or (first_img.get("alt_text") if first_img.get("image_type") == "diagram" else None)

            # Ensure subquestion breakdown is fully preserved in question text for examinees
            q_text = q_data.get("question_text", "Extracted question")
            subqs = q_data.get("subquestions", [])
            if subqs:
                sub_parts = []
                for sq in subqs:
                    lbl = sq.get("label", "").strip()
                    txt = sq.get("text", "").strip()
                    m = sq.get("marks", 0.0)
                    if txt and txt not in q_text:
                        formatted_lbl = f"({lbl})" if not lbl.startswith("(") else lbl
                        marks_str = f" [{m} marks]" if m > 0 else ""
                        sub_parts.append(f"{formatted_lbl} {txt}{marks_str}")
                if sub_parts:
                    q_text = q_text + "\n" + "\n".join(sub_parts)

            # Ensure table structure is formatted in markdown for screen reader access if present
            tbl = q_data.get("table_data")
            if tbl and isinstance(tbl, dict) and tbl.get("markdown"):
                tbl_md = tbl.get("markdown", "").strip()
                if tbl_md and tbl_md not in q_text:
                    q_text = q_text + "\n\n" + tbl_md

            latex_val = q_data.get("latex_content")
            mathml_val = q_data.get("mathml_content") or (AIService.latex_to_mathml(latex_val) if latex_val else None)

            q = Question(
                exam_id=exam.id,
                question_number=current_highest_num + idx + 1,
                question_text=q_text,
                question_type=q_data.get("question_type", QuestionType.DESCRIPTIVE),
                marks=float(q_data.get("marks", 2.0)),
                latex_content=latex_val,
                mathml_content=mathml_val,
                table_data=q_data.get("table_data"),
                page_number=q_data.get("page_number", 1),
                image_url=img_url,
                image_alt_text=img_alt,
                diagram_description=diag_desc,
                part=q_data.get("part"),
                module=q_data.get("module"),
                is_or_alternative=bool(q_data.get("is_or_alternative", False)),
                alternative_group=q_data.get("alternative_group")
            )
            db.add(q)
            db.flush()

            for opt in q_data.get("options", []):
                db.add(QuestionOption(
                    question_id=q.id,
                    option_label=opt.get("option_label", "A"),
                    option_text=opt.get("option_text", ""),
                    is_correct=opt.get("is_correct", False)
                ))
            added_count += 1
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to import questions: {str(e)}")

    log_audit_action(
        db, current_user.id, "APPLY_DOCUMENT_QUESTIONS", "exam", str(exam.id),
        {"questions_imported": added_count}
    )

    return {"message": f"Successfully imported {added_count} questions into examination.", "added_count": added_count}
