import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StudentExamsPage } from '../pages/StudentExamsPage';
import { StudentExamTakingPage } from '../pages/StudentExamTakingPage';
import { StudentResultsPage } from '../pages/StudentResultsPage';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { api } from '../services/api';
import { Exam, StudentResultDetail, StudentSubmissionResultReview } from '../types';

// Mock API Client
vi.mock('../services/api', () => ({
  api: {
    getStudentAvailableExams: vi.fn(),
    startExam: vi.fn(),
    getSubmissionExam: vi.fn(),
    saveAnswer: vi.fn(),
    submitExam: vi.fn(),
    getStudentResults: vi.fn(),
    getSubmissionResult: vi.fn(),
    getStudentProfile: vi.fn(),
    updateStudentProfile: vi.fn(),
  },
}));

describe('Complete Student Examination Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default mock user in localStorage
    localStorage.setItem(
      'examora_user',
      JSON.stringify({
        id: 101,
        email: 'student.alpha@examora.edu',
        full_name: 'Alpha Student',
        role: 'student',
        is_active: true,
      })
    );
    localStorage.setItem('examora_token', 'mock_student_token');

    (api.getStudentProfile as any).mockResolvedValue({
      id: 1,
      user_id: 101,
      category: 'blind',
      font_size: 'large',
      font_spacing: 'normal',
      theme: 'high-contrast',
      zoom_level: 1.0,
      high_contrast: true,
      tts_opt: true,
      timer_announcement: true,
    });
  });

  it('renders available examinations and opens accessible examination instructions modal', async () => {
    const mockExams: Exam[] = [
      {
        id: 1,
        title: 'CS301: Algorithms & Data Structures',
        subject: 'Computer Science',
        description: 'Midterm evaluation on tree structures and asymptotic complexity.',
        faculty_id: 2,
        duration_minutes: 45,
        total_marks: 25.0,
        passing_marks: 10.0,
        status: 'published',
        accessibility_score: 95.0,
        questions_count: 4,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    (api.getStudentAvailableExams as any).mockResolvedValue(mockExams);

    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <StudentExamsPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Verify Available Exams header and cards
    expect(await screen.findByText(/available examinations/i)).toBeDefined();
    expect(await screen.findByText('CS301: Algorithms & Data Structures')).toBeDefined();
    expect(screen.getByText(/45 mins/i)).toBeDefined();
    expect(screen.getByText(/25 marks/i)).toBeDefined();

    // Click "Start Examination" to open Examination Instructions
    const startBtn = screen.getByRole('button', { name: /start examination: cs301/i });
    fireEvent.click(startBtn);

    // Verify Instructions Modal Content
    expect(await screen.findByText(/examination instructions: cs301/i)).toBeDefined();
    expect(screen.getByText(/color-independent question status guide/i)).toBeDefined();
    expect(screen.getByText(/accessible keyboard shortcuts/i)).toBeDefined();
    expect(screen.getByText(/server-enforced timer & auto-save policy/i)).toBeDefined();

    // Verify acknowledge checkbox gates launch button
    const beginBtn = screen.getByRole('button', { name: /begin examination/i });
    expect((beginBtn as HTMLButtonElement).disabled).toBe(true);

    const ackCheckbox = screen.getByRole('checkbox');
    fireEvent.click(ackCheckbox);
    expect((beginBtn as HTMLButtonElement).disabled).toBe(false);
  });

  it('renders adaptive question interface, question navigation, KaTeX math, and auto-save', async () => {
    const mockExamSession = {
      submission_id: 42,
      exam_id: 1,
      title: 'CS301: Algorithms & Data Structures',
      subject: 'Computer Science',
      duration_minutes: 45,
      remaining_seconds: 2700,
      end_time_deadline: new Date(Date.now() + 2700000).toISOString(),
      questions: [
        {
          id: 10,
          question_number: 1,
          question_text: 'What is the worst-case search time of an unbalanced binary tree?',
          question_type: 'mcq',
          marks: 2.0,
          page_number: 1,
          latex_content: 'O(n)',
          options: [
            { id: 101, option_label: 'A', option_text: 'O(log n)' },
            { id: 102, option_label: 'B', option_text: 'O(n)' },
          ],
          saved_answer: null,
        },
        {
          id: 11,
          question_number: 2,
          question_text: 'Derive Master Theorem recurrence formula:',
          question_type: 'mathematical',
          marks: 5.0,
          page_number: 1,
          latex_content: 'T(n) = 2T(n/2) + O(n)',
          options: [],
          saved_answer: null,
        },
      ],
    };

    (api.getSubmissionExam as any).mockResolvedValue(mockExamSession);
    (api.saveAnswer as any).mockResolvedValue({ status: 'saved', question_id: 10 });

    render(
      <MemoryRouter initialEntries={['/student/exam/42']}>
        <AuthProvider>
          <AccessibilityProvider>
            <Routes>
              <Route path="/student/exam/:submissionId" element={<StudentExamTakingPage />} />
            </Routes>
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // 1. Verify question 1 loads
    expect(await screen.findByText(/question 1 of 2/i)).toBeDefined();
    expect(screen.getByText(/worst-case search time/i)).toBeDefined();

    // 2. Verify KaTeX mathematical formula rendering with role="math"
    const mathFormula = await screen.findByRole('math');
    expect(mathFormula).toBeDefined();

    // 3. Verify MCQ option selection triggers auto-save
    const optionB = screen.getByLabelText(/option b: o\(n\)/i);
    fireEvent.click(optionB);

    await waitFor(() => {
      expect(api.saveAnswer).toHaveBeenCalledWith(42, {
        question_id: 10,
        selected_option_id: 102,
      });
    });

    // 4. Test Flag for Review toggle (Alt+F)
    const flagBtn = screen.getByRole('button', { name: /flag question for review/i });
    fireEvent.click(flagBtn);
    expect(await screen.findByText(/flagged \(alt\+f\)/i)).toBeDefined();

    // 5. Navigate to Question 2
    const nextBtn = screen.getByRole('button', { name: /next question/i });
    fireEvent.click(nextBtn);

    expect(await screen.findByText(/question 2 of 2/i)).toBeDefined();
    expect(screen.getByText(/master theorem recurrence/i)).toBeDefined();

    // 6. Test Confirmation modal
    const reviewSubmitBtn = screen.getByRole('button', { name: /review & submit/i });
    fireEvent.click(reviewSubmitBtn);

    expect(await screen.findByText(/confirm examination submission/i)).toBeDefined();
    expect(screen.getByText(/you have 1 unanswered question/i)).toBeDefined();
  });

  it('renders student results page with scorecard, grades, and detailed question breakdown modal', async () => {
    const mockResults: StudentResultDetail[] = [
      {
        result_id: 42,
        exam_id: 1,
        exam_title: 'CS301: Algorithms & Data Structures',
        subject: 'Computer Science',
        total_marks: 25.0,
        marks_obtained: 22.0,
        percentage: 88.0,
        grade: 'A',
        status: 'submitted',
        is_passed: true,
        submission_time: new Date().toISOString(),
      },
    ];

    const mockReviewDetail: StudentSubmissionResultReview = {
      submission_id: 42,
      exam_id: 1,
      exam_title: 'CS301: Algorithms & Data Structures',
      subject: 'Computer Science',
      total_marks: 25.0,
      marks_obtained: 22.0,
      percentage: 88.0,
      grade: 'A',
      is_passed: true,
      status: 'submitted',
      start_time: new Date().toISOString(),
      end_time_deadline: new Date().toISOString(),
      submitted_at: new Date().toISOString(),
      answers: [
        {
          question_id: 10,
          question_number: 1,
          question_text: 'What is the worst-case search time of an unbalanced binary tree?',
          question_type: 'mcq',
          marks: 2.0,
          selected_option_label: 'B',
          selected_option_text: 'O(n)',
          marks_awarded: 2.0,
          is_evaluated: true,
          evaluator_comments: 'Correct.',
        },
      ],
    };

    (api.getStudentResults as any).mockResolvedValue(mockResults);
    (api.getSubmissionResult as any).mockResolvedValue(mockReviewDetail);

    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <StudentResultsPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Verify scorecard rendering
    expect(await screen.findByText(/my examination results/i)).toBeDefined();
    expect(await screen.findByText('CS301: Algorithms & Data Structures')).toBeDefined();
    expect(screen.getByText('22 / 25')).toBeDefined();
    expect(screen.getAllByText('88%').length).toBeGreaterThan(0);
    expect(screen.getByText('Passed')).toBeDefined();

    // Click "View Breakdown"
    const breakdownBtn = screen.getByRole('button', { name: /view detailed scorecard breakdown/i });
    fireEvent.click(breakdownBtn);

    // Verify breakdown modal
    expect(await screen.findByText(/official scorecard: cs301/i)).toBeDefined();
    expect(screen.getByText(/submitted answers & evaluation breakdown/i)).toBeDefined();
    expect(screen.getByText(/selected option b: o\(n\)/i)).toBeDefined();
    expect(screen.getByText(/score: 2 \/ 2/i)).toBeDefined();
  });
});
