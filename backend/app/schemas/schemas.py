from pydantic import BaseModel, EmailStr, Field, ConfigDict, field_validator
from typing import Optional, List, Dict, Any
from datetime import datetime


# --- Auth & User Schemas ---
class UserBase(BaseModel):
    email: EmailStr
    full_name: str


class UserCreate(UserBase):
    password: str = Field(..., min_length=6)
    role: str = "student"  # 'student' or 'faculty' (admin cannot self-assign)
    enrolled_courses: List[str] = []
    academic_year: Optional[str] = None
    semester: Optional[str] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    user_id: int
    full_name: str


class TokenData(BaseModel):
    user_id: Optional[int] = None
    email: Optional[str] = None
    role: Optional[str] = None


class UserResponse(UserBase):
    id: int
    role: str
    is_active: bool
    enrolled_courses: Optional[List[str]] = []
    academic_year: Optional[str] = None
    semester: Optional[str] = None
    accessibility_category: Optional[str] = None
    voice_to_text_enabled: Optional[bool] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class StudentCategorizationUpdate(BaseModel):
    enrolled_courses: List[str] = []
    academic_year: Optional[str] = None
    semester: Optional[str] = None


# --- Accessibility Profile Schemas ---
class AccessibilityProfileBase(BaseModel):
    category: str = "none"  # blind, low_vision, color_blind, none
    font_size: str = "normal"  # normal, large, x-large, xx-large
    font_spacing: str = "normal"  # normal, relaxed, wide
    theme: str = "light"  # light, dark, high-contrast, yellow-black, black-yellow
    zoom_level: float = 1.0
    high_contrast: bool = False
    screen_reader_opt: bool = False
    keyboard_nav_opt: bool = False
    tts_opt: bool = False
    reading_ruler: bool = False
    timer_announcement: bool = True
    timer_interval_minutes: int = 5
    color_blindness_type: str = "none"
    custom_preferences: Dict[str, Any] = {}


class AccessibilityProfileUpdate(AccessibilityProfileBase):
    pass


class AccessibilityProfileResponse(AccessibilityProfileBase):
    id: int
    user_id: int
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Question & Options Schemas ---
class QuestionOptionBase(BaseModel):
    option_label: str
    option_text: str
    is_correct: bool = False
    explanation: Optional[str] = None


class QuestionOptionCreate(QuestionOptionBase):
    pass


class QuestionOptionResponse(QuestionOptionBase):
    id: int
    question_id: int

    model_config = ConfigDict(from_attributes=True)


class QuestionBase(BaseModel):
    question_number: int
    question_text: str
    question_type: str = "mcq"  # mcq, descriptive, programming, numerical, mathematical, image, diagram
    marks: float = 1.0
    page_number: int = 1
    latex_content: Optional[str] = None
    mathml_content: Optional[str] = None
    image_url: Optional[str] = None
    image_alt_text: Optional[str] = None
    diagram_description: Optional[str] = None
    table_data: Optional[Dict[str, Any]] = None
    explanation: Optional[str] = None
    correct_answer: Optional[str] = None
    part: Optional[str] = None
    module: Optional[str] = None
    is_or_alternative: Optional[bool] = False
    alternative_group: Optional[str] = None


class QuestionCreate(QuestionBase):
    options: List[QuestionOptionCreate] = []


class QuestionUpdate(BaseModel):
    question_text: Optional[str] = None
    question_type: Optional[str] = None
    marks: Optional[float] = None
    latex_content: Optional[str] = None
    mathml_content: Optional[str] = None
    image_url: Optional[str] = None
    image_alt_text: Optional[str] = None
    diagram_description: Optional[str] = None
    table_data: Optional[Dict[str, Any]] = None
    explanation: Optional[str] = None
    correct_answer: Optional[str] = None
    options: Optional[List[QuestionOptionCreate]] = None


class QuestionResponse(QuestionBase):
    id: int
    exam_id: int
    options: List[QuestionOptionResponse] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Exam Schemas ---
ALLOWED_PASS_GRADES = {"A", "B", "C", "D"}


def _normalize_pass_grade(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    cleaned = v.strip().upper()
    if not cleaned:
        return None
    if cleaned not in ALLOWED_PASS_GRADES:
        raise ValueError("pass_grade must be one of A, B, C, or D")
    return cleaned


class ExamBase(BaseModel):
    title: str
    subject: str
    description: Optional[str] = ""
    duration_minutes: int = 60
    total_marks: float = 100.0
    passing_marks: float = Field(default=40.0, ge=0.0)
    pass_grade: Optional[str] = None
    max_attempts: int = Field(default=1, ge=1, le=100)
    target_course: Optional[str] = None
    target_year: Optional[str] = None
    target_semester: Optional[str] = None
    restrict_by_enrollment: bool = False
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None

    @field_validator("pass_grade")
    @classmethod
    def validate_pass_grade(cls, v: Optional[str]) -> Optional[str]:
        return _normalize_pass_grade(v)


class ExamCreate(ExamBase):
    pass


class ExamUpdate(BaseModel):
    title: Optional[str] = None
    subject: Optional[str] = None
    description: Optional[str] = None
    duration_minutes: Optional[int] = None
    total_marks: Optional[float] = None
    passing_marks: Optional[float] = Field(default=None, ge=0.0)
    pass_grade: Optional[str] = None
    max_attempts: Optional[int] = Field(default=None, ge=1, le=100)
    target_course: Optional[str] = None
    target_year: Optional[str] = None
    target_semester: Optional[str] = None
    restrict_by_enrollment: Optional[bool] = None
    status: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None

    @field_validator("pass_grade")
    @classmethod
    def validate_pass_grade(cls, v: Optional[str]) -> Optional[str]:
        return _normalize_pass_grade(v)


class ExamResponse(ExamBase):
    id: int
    faculty_id: int
    status: str
    accessibility_score: float
    last_validated_at: Optional[datetime] = None
    questions_count: Optional[int] = 0
    attempts_used: Optional[int] = None
    remaining_attempts: Optional[int] = None
    has_in_progress_attempt: Optional[bool] = None
    can_attempt: Optional[bool] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BulkExamActionRequest(BaseModel):
    exam_ids: List[int]


class BulkExamFailureItem(BaseModel):
    exam_id: int
    title: Optional[str] = None
    reason: str


class BulkExamActionResponse(BaseModel):
    succeeded_ids: List[int] = []
    skipped_ids: List[int] = []
    failed: List[BulkExamFailureItem] = []
    message: str


# --- Document Processing Schemas ---
class DocumentUploadResponse(BaseModel):
    document_id: int
    exam_id: int
    original_filename: str
    file_type: str
    file_size_bytes: int
    extraction_status: str
    extracted_questions_count: int
    error_message: Optional[str] = None
    created_at: datetime


class DocumentStatusResponse(BaseModel):
    document_id: int
    exam_id: int
    original_filename: str
    file_type: str
    file_size_bytes: int
    extraction_status: str
    processing_progress: int = 100
    processing_stage: str = "completed"
    total_pages: int = 1
    pages_processed: int = 1
    scanned_pages_count: int = 0
    native_text_pages_count: int = 1
    images_extracted_count: int = 0
    extracted_questions_count: int = 0
    ocr_applied: bool = False
    error_message: Optional[str] = None
    created_at: datetime


class ExtractedQuestionSchema(BaseModel):
    question_number: int
    question_text: str
    question_type: str
    marks: float
    page_number: int
    options: List[Dict[str, Any]] = []
    latex_content: Optional[str] = None
    table_data: Optional[Dict[str, Any]] = None
    image_found: bool = False
    table_found: bool = False
    accessibility_warnings: List[str] = []
    source_type: Optional[str] = 'native_text'
    extraction_confidence: Optional[float] = 0.90
    requires_manual_verification: Optional[bool] = False
    subquestions: Optional[List[Dict[str, Any]]] = []
    images: Optional[List[Dict[str, Any]]] = []
    image_url: Optional[str] = None
    image_alt_text: Optional[str] = None
    diagram_description: Optional[str] = None
    is_verified: Optional[bool] = False
    part: Optional[str] = None
    module: Optional[str] = None
    is_or_alternative: Optional[bool] = False
    alternative_group: Optional[str] = None
    tables: Optional[List[Dict[str, Any]]] = []
    pages: Optional[List[int]] = []


class ExtractedContentResponse(BaseModel):
    document_id: int
    extraction_status: str
    total_questions: int
    confidence_score: float
    requires_manual_verification: bool
    questions: List[ExtractedQuestionSchema]
    structural_headings: List[str]
    total_pages: Optional[int] = 1
    scanned_pages_count: Optional[int] = 0
    native_text_pages_count: Optional[int] = 1
    images_extracted_count: Optional[int] = 0
    ocr_applied: Optional[bool] = False
    verification_pending_count: Optional[int] = 0
    page_previews: Optional[List[str]] = []
    examination_metadata: Optional[Dict[str, Any]] = None
    instructions: Optional[List[str]] = []
    error_message: Optional[str] = None


# --- Accessibility Validation Schemas ---
class AccessibilityIssueResponse(BaseModel):
    id: int
    exam_id: int
    question_id: Optional[int] = None
    issue_code: str
    category: str
    severity: str
    element_type: str
    page_or_q_number: Optional[int] = None
    description: str
    detection_method: str
    suggested_correction: Optional[str] = None
    wcag_guideline: Optional[str] = None
    status: str
    requires_manual_review: bool

    model_config = ConfigDict(from_attributes=True)


class ValidationRunResponse(BaseModel):
    id: int
    exam_id: int
    overall_score: float
    category_scores: Dict[str, float]
    passed_checks: int
    failed_checks: int
    manual_review_checks: int
    critical_issues: int
    high_issues: int
    medium_issues: int
    low_issues: int
    informational_issues: int
    run_at: datetime
    issues: List[AccessibilityIssueResponse] = []


class IssueResolutionRequest(BaseModel):
    status: str  # 'resolved' or 'ignored'
    updated_content: Optional[str] = None


# --- AI Engine Schemas ---
class ImageDescriptionRequest(BaseModel):
    image_url: Optional[str] = None
    context: Optional[str] = None


class DiagramDescriptionRequest(BaseModel):
    diagram_context: str
    element_labels: Optional[List[str]] = []


class ReadabilityRequest(BaseModel):
    text: str


class ColorDependencyRequest(BaseModel):
    question_text: str
    chart_or_diagram_notes: Optional[str] = None


class AISuggestionResponse(BaseModel):
    id: int
    issue_id: Optional[int] = None
    suggestion_type: str
    original_content: str
    suggested_content: str
    confidence_score: float
    rationale: Optional[str] = None
    is_demo_generation: bool
    faculty_decision: str

    model_config = ConfigDict(from_attributes=True)


class AISuggestionDecision(BaseModel):
    decision: str  # accepted, edited, rejected
    edited_content: Optional[str] = None


# --- Student Examination Schemas ---
class StartExamResponse(BaseModel):
    submission_id: int
    exam_id: int
    title: str
    subject: str
    duration_minutes: int
    start_time: datetime
    end_time_deadline: datetime
    server_time: datetime
    remaining_seconds: int
    total_questions: int
    attempt_number: int = 1
    max_attempts: int = 1


class StudentQuestionOption(BaseModel):
    id: int
    option_label: str
    option_text: str


class StudentQuestionView(BaseModel):
    id: int
    question_number: int
    question_text: str
    question_type: str
    marks: float
    page_number: int
    latex_content: Optional[str] = None
    mathml_content: Optional[str] = None
    image_url: Optional[str] = None
    image_alt_text: Optional[str] = None
    diagram_description: Optional[str] = None
    table_data: Optional[Dict[str, Any]] = None
    options: List[StudentQuestionOption] = []
    saved_answer: Optional[Dict[str, Any]] = None


class SaveAnswerRequest(BaseModel):
    question_id: int
    selected_option_id: Optional[int] = None
    text_response: Optional[str] = None
    code_response: Optional[str] = None


class SaveAnswerResponse(BaseModel):
    status: str
    question_id: int
    saved_at: datetime
    message: str


class SubmitExamRequest(BaseModel):
    confirm_submission: bool = True


# --- Results Schemas ---
class StudentResultDetail(BaseModel):
    result_id: int
    exam_id: int
    exam_title: str
    subject: str
    total_marks: float
    marks_obtained: float
    percentage: float
    grade: Optional[str] = None
    status: str
    is_passed: bool
    submission_time: datetime


class StudentAnswerReview(BaseModel):
    question_id: int
    question_number: int
    question_text: str
    question_type: str
    marks: float
    latex_content: Optional[str] = None
    mathml_content: Optional[str] = None
    image_url: Optional[str] = None
    image_alt_text: Optional[str] = None
    diagram_description: Optional[str] = None
    selected_option_id: Optional[int] = None
    selected_option_label: Optional[str] = None
    selected_option_text: Optional[str] = None
    text_response: Optional[str] = None
    code_response: Optional[str] = None
    marks_awarded: Optional[float] = None
    is_evaluated: bool = False
    evaluator_comments: Optional[str] = None


class StudentSubmissionResultReview(BaseModel):
    submission_id: int
    exam_id: int
    exam_title: str
    subject: str
    total_marks: float
    marks_obtained: float
    percentage: float
    grade: Optional[str] = None
    is_passed: bool
    status: str
    start_time: datetime
    end_time_deadline: datetime
    submitted_at: Optional[datetime] = None
    answers: List[StudentAnswerReview] = []


# --- Admin & Audit Schemas ---
class AdminDashboardStats(BaseModel):
    total_users: int
    student_count: int
    faculty_count: int
    admin_count: int
    total_exams: int
    published_exams: int
    draft_exams: int
    total_submissions: int
    avg_accessibility_score: float
    system_status: str = "operational"


class AuditLogResponse(BaseModel):
    id: int
    user_id: Optional[int]
    action: str
    resource_type: str
    resource_id: Optional[str]
    details: Dict[str, Any]
    ip_address: Optional[str]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Faculty Submissions & Grading Schemas ---
class FacultySubmissionSummary(BaseModel):
    submission_id: int
    student_id: int
    student_name: str
    student_email: str
    status: str
    start_time: datetime
    submitted_at: Optional[datetime] = None
    total_score: Optional[float] = None
    total_marks: float
    percentage: Optional[float] = None
    grade: Optional[str] = None
    is_passed: Optional[bool] = None


class GradeAnswerItem(BaseModel):
    question_id: int
    marks_awarded: float
    evaluator_comments: Optional[str] = None


class GradeSubmissionRequest(BaseModel):
    grades: List[GradeAnswerItem] = []
    faculty_feedback: Optional[str] = None


class ExamSubmissionsOverview(BaseModel):
    exam_id: int
    exam_title: str
    subject: str
    total_marks: float
    total_submissions: int
    evaluated_submissions: int
    average_score: float
    submissions: List[FacultySubmissionSummary] = []
