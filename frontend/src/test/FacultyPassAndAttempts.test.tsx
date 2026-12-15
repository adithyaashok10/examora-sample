import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { FacultyExamEditorPage } from '../pages/FacultyExamEditorPage';
import { StudentExamsPage } from '../pages/StudentExamsPage';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { api } from '../services/api';
import { Exam } from '../types';

describe('Pass Criteria (Grade/Marks) & Student Attempt Limit Controls', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows faculty to configure pass grade or passing marks and allowed attempts', async () => {
    const existingExam: Exam = {
      id: 77,
      title: 'Discrete Mathematics',
      subject: 'MATH-201',
      description: 'Graphs and logic',
      faculty_id: 2,
      duration_minutes: 60,
      total_marks: 100,
      passing_marks: 40,
      pass_grade: null,
      max_attempts: 1,
      status: 'draft',
      accessibility_score: 95,
      questions_count: 2,
      created_at: '2026-10-01T10:00:00Z',
      updated_at: '2026-10-01T10:00:00Z',
    };

    vi.spyOn(api, 'getExam').mockResolvedValue(existingExam);
    vi.spyOn(api, 'getExamQuestions').mockResolvedValue([]);
    const updateSpy = vi.spyOn(api, 'updateExam').mockResolvedValue({
      ...existingExam,
      pass_grade: 'B',
      passing_marks: 60,
      max_attempts: 3,
    });

    render(
      <MemoryRouter initialEntries={['/faculty/exams/77/edit']}>
        <Routes>
          <Route path="/faculty/exams/:examId/edit" element={<FacultyExamEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Discrete Mathematics')).toBeDefined();
    });

    // Switch to Pass by Grade and pick Grade B
    fireEvent.click(screen.getByRole('button', { name: /by grade/i }));
    const gradeSelect = screen.getByLabelText(/minimum passing grade/i) as HTMLSelectElement;
    fireEvent.change(gradeSelect, { target: { value: 'B' } });

    // Set Allowed Attempts to 3
    const attemptsInput = screen.getByLabelText(/allowed attempts per student/i) as HTMLInputElement;
    fireEvent.change(attemptsInput, { target: { value: '3' } });

    fireEvent.click(screen.getByRole('button', { name: /update details/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        77,
        expect.objectContaining({
          pass_grade: 'B',
          passing_marks: 60,
          max_attempts: 3,
        })
      );
    });

    // Switch back to Pass by Marks and set 35
    fireEvent.click(screen.getByRole('button', { name: /by marks/i }));
    const marksInput = screen.getByLabelText(/minimum passing marks/i) as HTMLInputElement;
    fireEvent.change(marksInput, { target: { value: '35' } });
    fireEvent.click(screen.getByRole('button', { name: /update details/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenLastCalledWith(
        77,
        expect.objectContaining({
          pass_grade: null,
          passing_marks: 35,
          max_attempts: 3,
        })
      );
    });
  });

  it('displays attempt counts and disables start when student reaches faculty attempt limit', async () => {
    vi.spyOn(api, 'getStudentAvailableExams').mockResolvedValue([
      {
        id: 201,
        title: 'Linear Algebra Quiz',
        subject: 'Math',
        description: 'Eigenvalues',
        faculty_id: 2,
        duration_minutes: 30,
        total_marks: 50,
        passing_marks: 30,
        pass_grade: 'B',
        max_attempts: 3,
        attempts_used: 1,
        remaining_attempts: 2,
        has_in_progress_attempt: false,
        can_attempt: true,
        status: 'published',
        accessibility_score: 100,
        questions_count: 5,
        created_at: '2026-10-01T10:00:00Z',
        updated_at: '2026-10-01T10:00:00Z',
      },
      {
        id: 202,
        title: 'Compiler Design Test',
        subject: 'CS',
        description: 'Parsing',
        faculty_id: 2,
        duration_minutes: 45,
        total_marks: 40,
        passing_marks: 20,
        pass_grade: null,
        max_attempts: 2,
        attempts_used: 2,
        remaining_attempts: 0,
        has_in_progress_attempt: false,
        can_attempt: false,
        status: 'published',
        accessibility_score: 100,
        questions_count: 4,
        created_at: '2026-10-02T10:00:00Z',
        updated_at: '2026-10-02T10:00:00Z',
      },
    ]);

    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <StudentExamsPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Linear Algebra Quiz')).toBeDefined();
    expect(screen.getByText('1/3 used')).toBeDefined();
    expect(screen.getByText('2/2 used')).toBeDefined();

    // Exhausted exam has disabled button
    const exhaustedBtn = screen.getByRole('button', { name: /attempt limit reached for compiler design test/i }) as HTMLButtonElement;
    expect(exhaustedBtn.disabled).toBe(true);

    // Available exam opens modal displaying pass grade & attempts used
    fireEvent.click(screen.getByRole('button', { name: /start examination: linear algebra quiz/i }));
    expect(await screen.findByText('Grade B')).toBeDefined();
    expect(screen.getByText('1 / 3 Used')).toBeDefined();
  });
});
