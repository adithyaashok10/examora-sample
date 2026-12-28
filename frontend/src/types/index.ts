export type UserRole = 'student' | 'faculty' | 'admin';

export type AccessibilityCategory = 'blind' | 'low_vision' | 'color_blind' | 'none';

export type ExamStatus = 'draft' | 'validating' | 'validated' | 'published' | 'archived';

export type QuestionType = 'mcq' | 'descriptive' | 'programming' | 'numerical' | 'mathematical' | 'image' | 'diagram';

export type IssueSeverity = 'critical' | 'high' | 'medium' | 'low' | 'informational';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  enrolled_courses?: string[];
  academic_year?: string | null;
  semester?: string | null;
  accessibility_category?: AccessibilityCategory | null;
  voice_to_text_enabled?: boolean | null;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  role: UserRole;
  user_id: number;
  full_name: string;
}

export interface AccessibilityProfile {
  id: number;
  user_id: number;
  category: AccessibilityCategory;
  font_size: 'normal' | 'large' | 'x-large' | 'xx-large';
  font_spacing: 'normal' | 'relaxed' | 'wide';
  theme: 'light' | 'dark' | 'high-contrast' | 'yellow-black' | 'black-yellow';
  zoom_level: number;
  high_contrast: boolean;
  screen_reader_opt: boolean;
  keyboard_nav_opt: boolean;
  tts_opt: boolean;
  reading_ruler: boolean;
  timer_announcement: boolean;
  timer_interval_minutes: number;
  color_blindness_type: string;
  custom_preferences: Record<string, any>;
  updated_at: string;
}

export interface QuestionOption {
  id?: number;
  option_label: string;
  option_text: string;
  is_correct?: boolean;
  explanation?: string;
}

export interface Question {
  id: number;
  exam_id: number;
  question_number: number;
  question_text: string;
  question_type: QuestionType;
  marks: number;
  page_number: number;
  latex_content?: string;
  mathml_content?: string;
  image_url?: string;
  image_alt_text?: string;
  diagram_description?: string;
  table_data?: { headers: string[]; rows: string[][] };
  explanation?: string;
  correct_answer?: string;
  options: QuestionOption[];
  created_at?: string;
}

export interface Exam {
  id: number;
  title: string;
  subject: string;
  description: string;
  faculty_id: number;
  duration_minutes: number;
  total_marks: number;
  passing_marks: number;
  pass_grade?: string | null;
  max_attempts?: number;
  target_course?: string | null;
  target_year?: string | null;
  target_semester?: string | null;
  restrict_by_enrollment?: boolean;
  status: ExamStatus;
  start_time?: string;
  end_time?: string;
  accessibility_score: number;
  last_validated_at?: string;
  questions_count?: number;
  attempts_used?: number;
  remaining_attempts?: number;
  has_in_progress_attempt?: boolean;
  can_attempt?: boolean;
  created_at: string;
  updated_at: string;
}

export interface BulkExamFailureItem {
  exam_id: number;
  title?: string;
  reason: string;
}

export interface BulkExamActionResponse {
  succeeded_ids: number[];
  skipped_ids: number[];
  failed: BulkExamFailureItem[];
  message: string;
}

export interface AccessibilityIssue {
  id: number;
  exam_id: number;
  question_id?: number;
  issue_code: string;
  category: string;
  severity: IssueSeverity;
  element_type: string;
  page_or_q_number?: number;
  description: string;
  detection_method: 'rule_based' | 'ai_assisted';
  suggested_correction?: string;
  wcag_guideline?: string;
  status: 'unresolved' | 'resolved' | 'ignored';
  requires_manual_review: boolean;
}

export interface ValidationRun {
  id: number;
  exam_id: number;
  overall_score: number;
  category_scores: Record<string, number>;
  passed_checks: number;
  failed_checks: number;
  manual_review_checks: number;
  critical_issues: number;
  high_issues: number;
  medium_issues: number;
  low_issues: number;
  informational_issues: number;
  run_at: string;
  issues: AccessibilityIssue[];
}

export interface AISuggestion {
  id: number;
  issue_id?: number;
  suggestion_type: string;
  original_content: string;
  suggested_content: string;
  confidence_score: number;
  rationale?: string;
  is_demo_generation: boolean;
  faculty_decision: 'pending' | 'accepted' | 'edited' | 'rejected';
}

export interface StudentQuestionView {
  id: number;
  question_number: number;
  question_text: string;
  question_type: QuestionType;
  marks: number;
  page_number: number;
  latex_content?: string;
  mathml_content?: string;
  image_url?: string;
  image_alt_text?: string;
  diagram_description?: string;
  table_data?: { headers: string[]; rows: string[][] };
  options: { id: number; option_label: string; option_text: string }[];
  saved_answer?: {
    selected_option_id?: number;
    text_response?: string;
    code_response?: string;
    saved_at?: string;
  };
}

export interface StartExamResponse {
  submission_id: number;
  exam_id: number;
  title: string;
  subject: string;
  duration_minutes: number;
  start_time: string;
  end_time_deadline: string;
  server_time: string;
  remaining_seconds: number;
  total_questions: number;
  attempt_number?: number;
  max_attempts?: number;
}

export interface StudentResultDetail {
  result_id: number;
  exam_id: number;
  exam_title: string;
  subject: string;
  total_marks: number;
  marks_obtained: number;
  percentage: number;
  grade?: string;
  status: string;
  is_passed: boolean;
  submission_time: string;
}

export interface StudentAnswerReview {
  question_id: number;
  question_number: number;
  question_text: string;
  question_type: QuestionType;
  marks: number;
  latex_content?: string;
  mathml_content?: string;
  image_url?: string;
  image_alt_text?: string;
  diagram_description?: string;
  selected_option_id?: number;
  selected_option_label?: string;
  selected_option_text?: string;
  text_response?: string;
  code_response?: string;
  marks_awarded?: number;
  is_evaluated: boolean;
  evaluator_comments?: string;
}

export interface StudentSubmissionResultReview {
  submission_id: number;
  exam_id: number;
  exam_title: string;
  subject: string;
  total_marks: number;
  marks_obtained: number;
  percentage: number;
  grade?: string;
  is_passed: boolean;
  status: string;
  start_time: string;
  end_time_deadline: string;
  submitted_at?: string;
  answers: StudentAnswerReview[];
}

export interface AdminDashboardStats {
  total_users: number;
  student_count: number;
  faculty_count: number;
  admin_count: number;
  total_exams: number;
  published_exams: number;
  draft_exams: number;
  total_submissions: number;
  avg_accessibility_score: number;
  system_status: string;
}

export interface AuditLog {
  id: number;
  user_id?: number;
  action: string;
  resource_type: string;
  resource_id?: string;
  details: Record<string, any>;
  ip_address?: string;
  created_at: string;
}

export interface FacultySubmissionSummary {
  submission_id: number;
  student_id: number;
  student_name: string;
  student_email: string;
  status: string;
  start_time: string;
  submitted_at?: string;
  total_score?: number;
  total_marks: number;
  percentage?: number;
  grade?: string;
  is_passed?: boolean;
}

export interface ExamSubmissionsOverview {
  exam_id: number;
  exam_title: string;
  subject: string;
  total_marks: number;
  total_submissions: number;
  evaluated_submissions: number;
  average_score: number;
  submissions: FacultySubmissionSummary[];
}


export interface ExtractedColorDetail {
  color: string;
  percentage: number;
  hex: string;
}

export interface ExtractedImageInfo {
  image_id: string;
  image_url: string;
  page_number: number;
  image_type: string;
  alt_text?: string | null;
  diagram_description?: string | null;
  color_summary?: string | null;
  detected_colors?: string[];
  color_details?: ExtractedColorDetail[];
  ocr_text?: string | null;
  bbox?: number[];
}

export interface ExtractedSubquestion {
  label: string;
  text: string;
  marks: number;
}

export interface ExtractedQuestion {
  question_number: number;
  question_text: string;
  question_type: QuestionType;
  marks: number;
  page_number: number;
  options: QuestionOption[];
  latex_content?: string | null;
  table_data?: { headers: string[]; rows: string[][]; has_header_row?: boolean } | null;
  image_found?: boolean;
  table_found?: boolean;
  accessibility_warnings?: string[];
  source_type?: string;
  extraction_confidence?: number;
  requires_manual_verification?: boolean;
  subquestions?: ExtractedSubquestion[];
  images?: ExtractedImageInfo[];
  image_url?: string | null;
  image_alt_text?: string | null;
  diagram_description?: string | null;
  is_verified?: boolean;
  part?: string | null;
  module?: string | null;
  is_or_alternative?: boolean;
  alternative_group?: string | null;
  tables?: any[];
  pages?: number[];
}

export interface ExtractedContentResponse {
  document_id: number;
  extraction_status: string;
  total_questions: number;
  confidence_score: number;
  requires_manual_verification: boolean;
  questions: ExtractedQuestion[];
  structural_headings: string[];
  total_pages?: number;
  scanned_pages_count?: number;
  native_text_pages_count?: number;
  images_extracted_count?: number;
  ocr_applied?: boolean;
  verification_pending_count?: number;
  page_previews?: string[];
  examination_metadata?: Record<string, any>;
  instructions?: string[];
}
