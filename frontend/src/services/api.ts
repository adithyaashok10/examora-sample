import {
  AuthResponse, User, AccessibilityProfile, Exam, Question,
  ValidationRun, AccessibilityIssue, AISuggestion, StartExamResponse,
  StudentQuestionView, StudentResultDetail, StudentSubmissionResultReview,
  AdminDashboardStats, AuditLog, FacultySubmissionSummary, ExamSubmissionsOverview,
  BulkExamActionResponse
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

class ApiClient {
  private getToken(): string | null {
    return localStorage.getItem('examora_token');
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      localStorage.removeItem('examora_token');
      localStorage.removeItem('examora_role');
      localStorage.removeItem('examora_user');
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.clear();
      }
      if (endpoint !== '/auth/login' && endpoint !== '/auth/logout') {
        if (typeof window !== 'undefined' && window.location && window.location.pathname !== '/login') {
          window.location.replace('/login');
        }
      }
      throw new Error('Session expired or unauthorized. Please log in again.');
    }

    if (!response.ok) {
      let errorMsg = `Request failed: ${response.statusText}`;
      try {
        const errJson = await response.json();
        errorMsg = errJson.detail || errorMsg;
      } catch {
        // use default
      }
      throw new Error(errorMsg);
    }

    // Check if empty response (e.g. 204 or void)
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return response.json();
    }
    return {} as T;
  }

  // --- Auth ---
  async login(credentials: { email: string; password: string }): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }

  async register(data: {
    email: string;
    full_name: string;
    password: string;
    role: string;
    enrolled_courses?: string[];
    academic_year?: string | null;
    semester?: string | null;
  }): Promise<User> {
    return this.request<User>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async logout(): Promise<void> {
    try {
      await this.request('/auth/logout', { method: 'POST' });
    } catch {
      // Local session must still end regardless of network failure
    } finally {
      localStorage.removeItem('examora_token');
      localStorage.removeItem('examora_role');
      localStorage.removeItem('examora_user');
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.clear();
      }
    }
  }

  async getMe(): Promise<User> {
    return this.request<User>('/auth/me');
  }

  // --- Student ---
  async getStudentProfile(): Promise<AccessibilityProfile> {
    return this.request<AccessibilityProfile>('/student/profile');
  }

  async updateStudentProfile(profile: Partial<AccessibilityProfile>): Promise<AccessibilityProfile> {
    return this.request<AccessibilityProfile>('/student/profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
  }

  async getStudentAvailableExams(): Promise<Exam[]> {
    return this.request<Exam[]>('/student/exams');
  }

  async getStudentResults(): Promise<StudentResultDetail[]> {
    return this.request<StudentResultDetail[]>('/student/results');
  }

  // --- Faculty Exams ---
  async getFacultyExams(): Promise<Exam[]> {
    return this.request<Exam[]>('/exams');
  }

  async getExam(id: number): Promise<Exam> {
    return this.request<Exam>(`/exams/${id}`);
  }

  async createExam(data: Partial<Exam>): Promise<Exam> {
    return this.request<Exam>('/exams', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateExam(id: number, data: Partial<Exam>): Promise<Exam> {
    return this.request<Exam>(`/exams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteExam(id: number): Promise<void> {
    return this.request(`/exams/${id}`, { method: 'DELETE' });
  }

  async publishExam(id: number): Promise<Exam> {
    return this.request<Exam>(`/exams/${id}/publish`, { method: 'POST' });
  }

  async bulkDeleteExams(examIds: number[]): Promise<BulkExamActionResponse> {
    return this.request<BulkExamActionResponse>('/exams/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ exam_ids: examIds }),
    });
  }

  async bulkPublishExams(examIds: number[]): Promise<BulkExamActionResponse> {
    return this.request<BulkExamActionResponse>('/exams/bulk-publish', {
      method: 'POST',
      body: JSON.stringify({ exam_ids: examIds }),
    });
  }

  async getStudentsDirectory(filters?: { course?: string; year?: string; semester?: string }): Promise<User[]> {
    const params = new URLSearchParams();
    if (filters?.course) params.set('course', filters.course);
    if (filters?.year) params.set('year', filters.year);
    if (filters?.semester) params.set('semester', filters.semester);
    const qs = params.toString();
    return this.request<User[]>(`/exams/students/directory${qs ? `?${qs}` : ''}`);
  }

  async updateStudentCategorization(
    studentId: number,
    data: { enrolled_courses: string[]; academic_year?: string | null; semester?: string | null }
  ): Promise<User> {
    return this.request<User>(`/exams/students/${studentId}/categorization`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async updateAdminUserAcademicProfile(
    userId: number,
    data: { enrolled_courses: string[]; academic_year?: string | null; semester?: string | null }
  ): Promise<User> {
    return this.request<User>(`/admin/users/${userId}/academic-profile`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // --- Questions ---
  async getExamQuestions(examId: number): Promise<Question[]> {
    return this.request<Question[]>(`/exams/${examId}/questions`);
  }

  async addQuestion(examId: number, data: Partial<Question>): Promise<Question> {
    return this.request<Question>(`/exams/${examId}/questions`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateQuestion(questionId: number, data: Partial<Question>): Promise<Question> {
    return this.request<Question>(`/questions/${questionId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteQuestion(questionId: number): Promise<void> {
    return this.request(`/questions/${questionId}`, { method: 'DELETE' });
  }

  // --- Document Upload ---
  async uploadDocument(examId: number, file: File): Promise<any> {
    const formData = new FormData();
    formData.append('exam_id', examId.toString());
    formData.append('file', file);
    return this.request('/documents/upload', {
      method: 'POST',
      body: formData,
    });
  }

  async getExtractedDocumentContent(documentId: number): Promise<any> {
    return this.request(`/documents/${documentId}/extracted-content`);
  }

  async applyExtractedContentToExam(documentId: number, verifiedQuestions?: any[]): Promise<any> {
    return this.request(`/documents/${documentId}/apply-to-exam`, {
      method: 'POST',
      body: verifiedQuestions ? JSON.stringify(verifiedQuestions) : undefined,
    });
  }

  async updateExtractedContent(documentId: number, questions: any[]): Promise<any> {
    return this.request(`/documents/${documentId}/extracted-content`, {
      method: 'PUT',
      body: JSON.stringify({ questions }),
    });
  }

  async reprocessDocument(documentId: number, forceOcr: boolean = false): Promise<any> {
    return this.request(`/documents/${documentId}/reprocess`, {
      method: 'POST',
      body: JSON.stringify({ force_ocr: forceOcr }),
    });
  }

  // --- Accessibility Validation & Reporting ---
  async validateExam(examId: number): Promise<ValidationRun> {
    return this.request<ValidationRun>(`/accessibility/validate/${examId}`, { method: 'POST' });
  }

  async getExamIssues(examId: number): Promise<AccessibilityIssue[]> {
    return this.request<AccessibilityIssue[]>(`/accessibility/issues/${examId}`);
  }

  async resolveIssue(issueId: number, status: 'resolved' | 'ignored'): Promise<AccessibilityIssue> {
    return this.request<AccessibilityIssue>(`/accessibility/issues/${issueId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  }

  async getAccessibilityReport(examId: number): Promise<any> {
    return this.request(`/accessibility/report/${examId}`);
  }

  getDownloadReportUrl(examId: number): string {
    const token = this.getToken();
    return `${API_BASE_URL}/accessibility/download-report/${examId}?token=${token}`;
  }

  async remediateExam(examId: number): Promise<any> {
    return this.request(`/accessibility/remediate/${examId}`, { method: 'POST' });
  }

  async remediateAllExams(): Promise<any> {
    return this.request(`/accessibility/remediate-all`, { method: 'POST' });
  }

  async getScoringMethodology(): Promise<any> {
    return this.request(`/accessibility/scoring-methodology`);
  }

  async getAccessibilityAnalytics(): Promise<any> {
    return this.request(`/accessibility/analytics`);
  }

  // --- AI Engine ---
  async generateImageDescription(imageUrl?: string | null, context?: string): Promise<{
    suggested_alt_text: string;
    suggested_diagram_description?: string;
    color_summary?: string;
    detected_colors?: string[];
    color_details?: { color: string; percentage: number; hex: string }[];
    confidence_score: number;
    rationale?: string;
    is_demo_generation: boolean;
  }> {
    return this.request(`/ai/image-description`, {
      method: 'POST',
      body: JSON.stringify({ image_url: imageUrl || undefined, context: context || '' }),
    });
  }

  async generateAISuggestion(issueId: number): Promise<AISuggestion> {
    return this.request<AISuggestion>(`/ai/suggestions/${issueId}/generate`, { method: 'POST' });
  }

  async decideAISuggestion(
    suggestionId: number,
    decision: 'accepted' | 'edited' | 'rejected',
    editedContent?: string
  ): Promise<AISuggestion> {
    return this.request<AISuggestion>(`/ai/suggestions/${suggestionId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, edited_content: editedContent }),
    });
  }

  // --- Student Exam Session ---
  async startExam(examId: number): Promise<StartExamResponse> {
    return this.request<StartExamResponse>(`/exams/${examId}/start`, { method: 'POST' });
  }

  async getSubmissionExam(submissionId: number): Promise<{
    submission_id: number;
    exam_id: number;
    title: string;
    subject: string;
    duration_minutes: number;
    remaining_seconds: number;
    end_time_deadline: string;
    questions: StudentQuestionView[];
  }> {
    return this.request(`/submissions/${submissionId}/exam`);
  }

  async saveAnswer(
    submissionId: number,
    data: { question_id: number; selected_option_id?: number; text_response?: string; code_response?: string }
  ): Promise<any> {
    return this.request(`/submissions/${submissionId}/answers`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async submitExam(submissionId: number): Promise<any> {
    return this.request(`/submissions/${submissionId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ confirm_submission: true }),
    });
  }

  async getSubmissionResult(submissionId: number): Promise<StudentSubmissionResultReview> {
    return this.request<StudentSubmissionResultReview>(`/submissions/${submissionId}/result`);
  }

  // --- Faculty Submissions & Grading ---
  async getExamSubmissions(examId: number): Promise<ExamSubmissionsOverview> {
    return this.request<ExamSubmissionsOverview>(`/exams/${examId}/submissions`);
  }

  async getExamSubmissionDetail(examId: number, submissionId: number): Promise<StudentSubmissionResultReview> {
    return this.request<StudentSubmissionResultReview>(`/exams/${examId}/submissions/${submissionId}`);
  }

  async gradeSubmission(
    submissionId: number,
    grades: Array<{ question_id: number; marks_awarded: number; evaluator_comments?: string }>,
    feedback?: string
  ): Promise<any> {
    return this.request(`/submissions/${submissionId}/grade`, {
      method: 'PUT',
      body: JSON.stringify({ grades, faculty_feedback: feedback }),
    });
  }

  async getExamResultsOverview(examId: number): Promise<ExamSubmissionsOverview> {
    return this.request<ExamSubmissionsOverview>(`/results/${examId}`);
  }

  // --- Admin ---
  async getAdminStats(): Promise<AdminDashboardStats> {
    return this.request<AdminDashboardStats>('/admin/dashboard');
  }

  async getAdminUsers(): Promise<User[]> {
    return this.request<User[]>('/admin/users');
  }

  async updateUserRole(userId: number, newRole: string): Promise<User> {
    return this.request<User>(`/admin/users/${userId}/role?new_role=${newRole}`, {
      method: 'PUT',
    });
  }

  async getAdminAuditLogs(): Promise<AuditLog[]> {
    return this.request<AuditLog[]>('/admin/audit-logs');
  }
}

export const api = new ApiClient();
