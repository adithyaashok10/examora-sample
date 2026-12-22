import datetime
from sqlalchemy import (
    Column, Integer, String, Text, Boolean, Float, DateTime, ForeignKey, Enum, JSON
)
from sqlalchemy.orm import relationship
from backend.app.database.session import Base


def utcnow_naive():
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


class UserRole:
    STUDENT = "student"
    FACULTY = "faculty"
    ADMIN = "admin"


class AccessibilityCategory:
    BLIND = "blind"
    LOW_VISION = "low_vision"
    COLOR_BLIND = "color_blind"
    NONE = "none"


class ExamStatus:
    DRAFT = "draft"
    VALIDATING = "validating"
    VALIDATED = "validated"
    PUBLISHED = "published"
    ARCHIVED = "archived"


class QuestionType:
    MCQ = "mcq"
    DESCRIPTIVE = "descriptive"
    PROGRAMMING = "programming"
    NUMERICAL = "numerical"
    MATHEMATICAL = "mathematical"
    IMAGE = "image"
    DIAGRAM = "diagram"


class IssueSeverity:
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFORMATIONAL = "informational"


class IssueCategory:
    IMAGES = "images"
    HEADINGS = "headings"
    TABLES = "tables"
    COLOR_CONTRAST = "color_contrast"
    KEYBOARD = "keyboard"
    LINKS = "links"
    MATHEMATICS = "mathematics"
    TEXT_READABILITY = "text_readability"


class SubmissionStatus:
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"
    AUTO_SUBMITTED = "auto_submitted"
    EVALUATED = "evaluated"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(50), default=UserRole.STUDENT, nullable=False)  # student, faculty, admin
    is_active = Column(Boolean, default=True, nullable=False)
    enrolled_courses = Column(JSON, default=list)  # Subjects/courses student is taking
    academic_year = Column(String(50), nullable=True)  # e.g., "1st Year", "2nd Year"
    semester = Column(String(50), nullable=True)  # e.g., "Semester 3"
    created_at = Column(DateTime, default=utcnow_naive)
    updated_at = Column(DateTime, default=utcnow_naive, onupdate=utcnow_naive)

    # Relationships
    accessibility_profile = relationship("AccessibilityProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    created_exams = relationship("Exam", back_populates="faculty", cascade="all, delete-orphan")
    submissions = relationship("StudentSubmission", back_populates="student", cascade="all, delete-orphan")
    audit_logs = relationship("AuditLog", back_populates="user")


class AccessibilityProfile(Base):
    __tablename__ = "accessibility_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    
    # Primary visual accommodation category
    category = Column(String(50), default=AccessibilityCategory.NONE, nullable=False)
    
    # Specific granular accommodations
    font_size = Column(String(20), default="normal")  # normal, large, x-large, xx-large
    font_spacing = Column(String(20), default="normal")  # normal, relaxed, wide
    theme = Column(String(50), default="light")  # light, dark, high-contrast, yellow-black, black-yellow
    zoom_level = Column(Float, default=1.0)
    high_contrast = Column(Boolean, default=False)
    screen_reader_opt = Column(Boolean, default=False)
    keyboard_nav_opt = Column(Boolean, default=False)
    tts_opt = Column(Boolean, default=False)
    reading_ruler = Column(Boolean, default=False)
    timer_announcement = Column(Boolean, default=True)
    timer_interval_minutes = Column(Integer, default=5)
    
    # Extra settings for specific color deficiencies (protanopia, deuteranopia, tritanopia)
    color_blindness_type = Column(String(50), default="none")
    custom_preferences = Column(JSON, default=dict)
    
    created_at = Column(DateTime, default=utcnow_naive)
    updated_at = Column(DateTime, default=utcnow_naive, onupdate=utcnow_naive)

    # Relationships
    user = relationship("User", back_populates="accessibility_profile")


class Exam(Base):
    __tablename__ = "exams"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    subject = Column(String(255), nullable=False)
    description = Column(Text, default="")
    faculty_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    
    duration_minutes = Column(Integer, default=60, nullable=False)
    total_marks = Column(Float, default=100.0, nullable=False)
    passing_marks = Column(Float, default=40.0, nullable=False)
    pass_grade = Column(String(10), nullable=True)  # Optional letter threshold: A, B, C, D
    max_attempts = Column(Integer, default=1, nullable=False)
    target_course = Column(String(255), nullable=True)  # Restrict to students enrolled in this course/subject
    target_year = Column(String(50), nullable=True)  # Restrict to students in this year/class
    target_semester = Column(String(50), nullable=True)  # Restrict to students in this semester
    restrict_by_enrollment = Column(Boolean, default=False, nullable=False)
    
    status = Column(String(50), default=ExamStatus.DRAFT, nullable=False)  # draft, validating, validated, published, archived
    start_time = Column(DateTime, nullable=True)
    end_time = Column(DateTime, nullable=True)
    
    accessibility_score = Column(Float, default=0.0)
    last_validated_at = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, default=utcnow_naive)
    updated_at = Column(DateTime, default=utcnow_naive, onupdate=utcnow_naive)

    # Relationships
    faculty = relationship("User", back_populates="created_exams")
    questions = relationship("Question", back_populates="exam", cascade="all, delete-orphan", order_by="Question.question_number")
    document_uploads = relationship("DocumentUpload", back_populates="exam", cascade="all, delete-orphan")
    validation_runs = relationship("ValidationRun", back_populates="exam", cascade="all, delete-orphan")
    accessibility_issues = relationship("AccessibilityIssue", back_populates="exam", cascade="all, delete-orphan")
    submissions = relationship("StudentSubmission", back_populates="exam", cascade="all, delete-orphan")
    reports = relationship("AccessibilityReport", back_populates="exam", cascade="all, delete-orphan")


class Question(Base):
    __tablename__ = "questions"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    question_number = Column(Integer, nullable=False)
    question_text = Column(Text, nullable=False)
    question_type = Column(String(50), default=QuestionType.MCQ, nullable=False)
    marks = Column(Float, default=1.0, nullable=False)
    page_number = Column(Integer, default=1)
    
    # Mathematical, LaTeX, or image data
    latex_content = Column(Text, nullable=True)
    mathml_content = Column(Text, nullable=True)
    image_url = Column(String(512), nullable=True)
    image_alt_text = Column(Text, nullable=True)
    diagram_description = Column(Text, nullable=True)
    table_data = Column(JSON, nullable=True)  # Structured table data: headers, rows
    
    explanation = Column(Text, nullable=True)
    correct_answer = Column(Text, nullable=True)  # For automated grading of simple mcq or numerical
    
    part = Column(String(100), nullable=True)
    module = Column(String(100), nullable=True)
    is_or_alternative = Column(Boolean, default=False)
    alternative_group = Column(String(100), nullable=True)
    
    created_at = Column(DateTime, default=utcnow_naive)
    updated_at = Column(DateTime, default=utcnow_naive, onupdate=utcnow_naive)

    # Relationships
    exam = relationship("Exam", back_populates="questions")
    options = relationship("QuestionOption", back_populates="question", cascade="all, delete-orphan")
    accessibility_issues = relationship("AccessibilityIssue", back_populates="question", cascade="all, delete-orphan")
    student_answers = relationship("StudentAnswer", back_populates="question", cascade="all, delete-orphan")


class QuestionOption(Base):
    __tablename__ = "question_options"

    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    option_label = Column(String(10), nullable=False)  # A, B, C, D
    option_text = Column(Text, nullable=False)
    is_correct = Column(Boolean, default=False)
    explanation = Column(Text, nullable=True)

    # Relationships
    question = relationship("Question", back_populates="options")


class DocumentUpload(Base):
    __tablename__ = "document_uploads"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    original_filename = Column(String(255), nullable=False)
    stored_path = Column(String(512), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    file_type = Column(String(50), nullable=False)  # pdf, docx
    extraction_status = Column(String(50), default="pending")  # pending, processing, completed, failed
    extracted_questions_count = Column(Integer, default=0)
    raw_extracted_data = Column(JSON, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    exam = relationship("Exam", back_populates="document_uploads")


class ValidationRun(Base):
    __tablename__ = "validation_runs"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    overall_score = Column(Float, nullable=False)
    category_scores = Column(JSON, default=dict)  # {"images": 80.0, "headings": 90.0, ...}
    passed_checks = Column(Integer, default=0)
    failed_checks = Column(Integer, default=0)
    manual_review_checks = Column(Integer, default=0)
    critical_issues = Column(Integer, default=0)
    high_issues = Column(Integer, default=0)
    medium_issues = Column(Integer, default=0)
    low_issues = Column(Integer, default=0)
    informational_issues = Column(Integer, default=0)
    run_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    exam = relationship("Exam", back_populates="validation_runs")


class AccessibilityIssue(Base):
    __tablename__ = "accessibility_issues"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    question_id = Column(Integer, ForeignKey("questions.id", ondelete="CASCADE"), nullable=True)
    
    issue_code = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False)  # images, headings, tables, color_contrast, keyboard, links, mathematics, text_readability
    severity = Column(String(50), default=IssueSeverity.MEDIUM, nullable=False)  # critical, high, medium, low, informational
    element_type = Column(String(100), nullable=False)
    page_or_q_number = Column(Integer, nullable=True)
    
    description = Column(Text, nullable=False)
    detection_method = Column(String(50), default="rule_based")  # rule_based, ai_assisted
    suggested_correction = Column(Text, nullable=True)
    wcag_guideline = Column(String(100), nullable=True)  # e.g., WCAG 1.1.1 Non-text Content
    
    status = Column(String(50), default="unresolved")  # unresolved, resolved, ignored
    requires_manual_review = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    exam = relationship("Exam", back_populates="accessibility_issues")
    question = relationship("Question", back_populates="accessibility_issues")
    ai_suggestions = relationship("AISuggestion", back_populates="issue", cascade="all, delete-orphan")


class AISuggestion(Base):
    __tablename__ = "ai_suggestions"

    id = Column(Integer, primary_key=True, index=True)
    issue_id = Column(Integer, ForeignKey("accessibility_issues.id", ondelete="CASCADE"), nullable=True)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    question_id = Column(Integer, ForeignKey("questions.id", ondelete="CASCADE"), nullable=True)
    
    suggestion_type = Column(String(50), nullable=False)  # image_alt, diagram_description, readability, color_neutrality, latex_math
    original_content = Column(Text, nullable=False)
    suggested_content = Column(Text, nullable=False)
    confidence_score = Column(Float, default=0.85)
    rationale = Column(Text, nullable=True)
    is_demo_generation = Column(Boolean, default=False)
    
    faculty_decision = Column(String(50), default="pending")  # pending, accepted, edited, rejected
    faculty_edited_content = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    issue = relationship("AccessibilityIssue", back_populates="ai_suggestions")
    question = relationship("Question")


class StudentSubmission(Base):
    __tablename__ = "student_submissions"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    
    start_time = Column(DateTime, default=utcnow_naive, nullable=False)
    end_time_deadline = Column(DateTime, nullable=False)
    submitted_at = Column(DateTime, nullable=True)
    
    status = Column(String(50), default=SubmissionStatus.IN_PROGRESS, nullable=False)  # in_progress, submitted, auto_submitted, evaluated
    total_score = Column(Float, nullable=True)
    faculty_feedback = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    exam = relationship("Exam", back_populates="submissions")
    student = relationship("User", back_populates="submissions")
    answers = relationship("StudentAnswer", back_populates="submission", cascade="all, delete-orphan")
    result = relationship("Result", back_populates="submission", uselist=False, cascade="all, delete-orphan")


class StudentAnswer(Base):
    __tablename__ = "student_answers"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("student_submissions.id", ondelete="CASCADE"), nullable=False)
    question_id = Column(Integer, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    
    selected_option_id = Column(Integer, nullable=True)
    text_response = Column(Text, nullable=True)
    code_response = Column(Text, nullable=True)
    
    marks_awarded = Column(Float, nullable=True)
    is_evaluated = Column(Boolean, default=False)
    evaluator_comments = Column(Text, nullable=True)
    saved_at = Column(DateTime, default=utcnow_naive, onupdate=utcnow_naive)

    # Relationships
    submission = relationship("StudentSubmission", back_populates="answers")
    question = relationship("Question", back_populates="student_answers")


class Result(Base):
    __tablename__ = "results"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("student_submissions.id", ondelete="CASCADE"), unique=True, nullable=False)
    student_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    
    total_marks = Column(Float, nullable=False)
    marks_obtained = Column(Float, nullable=False)
    percentage = Column(Float, nullable=False)
    grade = Column(String(10), nullable=True)
    status = Column(String(50), default="published")
    is_passed = Column(Boolean, default=False)
    published_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    submission = relationship("StudentSubmission", back_populates="result")


class AccessibilityReport(Base):
    __tablename__ = "accessibility_reports"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    validation_run_id = Column(Integer, ForeignKey("validation_runs.id", ondelete="SET NULL"), nullable=True)
    
    report_title = Column(String(255), nullable=False)
    summary_data = Column(JSON, nullable=False)
    pdf_report_path = Column(String(512), nullable=True)
    generated_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    exam = relationship("Exam", back_populates="reports")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(100), nullable=False)  # e.g., LOGIN, PUBLISH_EXAM, UPDATE_PROFILE, SUBMIT_EXAM
    resource_type = Column(String(100), nullable=False)  # e.g., exam, question, submission, user
    resource_id = Column(String(100), nullable=True)
    details = Column(JSON, default=dict)
    ip_address = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=utcnow_naive)

    # Relationships
    user = relationship("User", back_populates="audit_logs")
