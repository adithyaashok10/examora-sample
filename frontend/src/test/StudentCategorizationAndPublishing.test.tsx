import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RegisterPage } from '../pages/RegisterPage';
import { FacultyExamEditorPage } from '../pages/FacultyExamEditorPage';
import { FacultyDashboardPage } from '../pages/FacultyDashboardPage';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { api } from '../services/api';

describe('Student Course, Year & Semester Categorization & Targeted Publishing', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows students to select courses, year, and semester on RegisterPage', async () => {
    const regSpy = vi.spyOn(api, 'register').mockResolvedValue({
      id: 10,
      email: 'new.stu@examora.edu',
      full_name: 'Maya Patel',
      role: 'student',
      is_active: true,
      enrolled_courses: ['Computer Science', 'CST401'],
      academic_year: '3rd Year',
      semester: 'Semester 5',
      created_at: '2026-12-01T00:00:00Z',
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <RegisterPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Maya Patel' } });
    fireEvent.change(screen.getByLabelText(/Academic Email/i), { target: { value: 'new.stu@examora.edu' } });
    fireEvent.change(screen.getByLabelText(/Password \(Minimum 6 characters\)/i), { target: { value: 'Password@123' } });

    fireEvent.change(screen.getByLabelText(/Year \/ Class/i), { target: { value: '3rd Year' } });
    fireEvent.change(screen.getByLabelText(/Semester/i), { target: { value: 'Semester 5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Computer Science' }));

    fireEvent.change(screen.getByLabelText(/Add custom course or subject/i), { target: { value: 'CST401' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));

    fireEvent.click(screen.getByRole('button', { name: /Complete Registration/i }));

    await waitFor(() => {
      expect(regSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'new.stu@examora.edu',
          full_name: 'Maya Patel',
          role: 'student',
          academic_year: '3rd Year',
          semester: 'Semester 5',
          enrolled_courses: ['Computer Science', 'CST401'],
        })
      );
    });
  });

  it('lets faculty restrict exam publishing to a specific course, year, and semester', async () => {
    vi.spyOn(api, 'getExam').mockResolvedValue({
      id: 88,
      title: 'Operating Systems',
      subject: 'Computer Science',
      description: 'Processes and memory',
      faculty_id: 2,
      duration_minutes: 60,
      total_marks: 100,
      passing_marks: 40,
      max_attempts: 1,
      restrict_by_enrollment: false,
      status: 'draft',
      accessibility_score: 95,
      questions_count: 1,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    });
    vi.spyOn(api, 'getExamQuestions').mockResolvedValue([]);
    vi.spyOn(api, 'getStudentsDirectory').mockResolvedValue([
      {
        id: 20,
        email: 's1@examora.edu',
        full_name: 'Aarav Sharma',
        role: 'student',
        is_active: true,
        enrolled_courses: ['Computer Science'],
        academic_year: '2nd Year',
        semester: 'Semester 3',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]);
    const updateSpy = vi.spyOn(api, 'updateExam').mockResolvedValue({} as any);

    render(
      <MemoryRouter initialEntries={['/faculty/exams/88/edit']}>
        <Routes>
          <Route path="/faculty/exams/:examId/edit" element={<FacultyExamEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Operating Systems')).toBeDefined();
    });

    fireEvent.click(screen.getByLabelText(/Restrict to Course\/Subject Students Only/i));
    fireEvent.change(screen.getByLabelText(/Target Course \/ Subject/i), { target: { value: 'Computer Science' } });
    fireEvent.change(screen.getByLabelText(/Target Year \/ Class/i), { target: { value: '2nd Year' } });
    fireEvent.change(screen.getByLabelText(/Target Semester/i), { target: { value: 'Semester 3' } });

    expect(await screen.findByText(/Aarav Sharma/i)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Update Details/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        88,
        expect.objectContaining({
          restrict_by_enrollment: true,
          target_course: 'Computer Science',
          target_year: '2nd Year',
          target_semester: 'Semester 3',
        })
      );
    });
  });

  it('allows faculty to categorize students by course, year, and semester from FacultyDashboardPage', async () => {
    vi.spyOn(api, 'getFacultyExams').mockResolvedValue([]);
    vi.spyOn(api, 'getStudentsDirectory').mockResolvedValue([
      {
        id: 30,
        email: 'elena@examora.edu',
        full_name: 'Elena Rostova',
        role: 'student',
        is_active: true,
        enrolled_courses: ['Physics'],
        academic_year: '1st Year',
        semester: 'Semester 1',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]);
    const catSpy = vi.spyOn(api, 'updateStudentCategorization').mockResolvedValue({
      id: 30,
      email: 'elena@examora.edu',
      full_name: 'Elena Rostova',
      role: 'student',
      is_active: true,
      enrolled_courses: ['Physics', 'Mathematics'],
      academic_year: '2nd Year',
      semester: 'Semester 3',
      created_at: '2026-12-01T00:00:00Z',
    });

    render(
      <MemoryRouter>
        <FacultyDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Student Categorization/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Student Categorization/i }));
    expect(await screen.findByText('Elena Rostova')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^Categorize$/i }));
    fireEvent.change(screen.getByLabelText(/Academic year for Elena Rostova/i), { target: { value: '2nd Year' } });
    fireEvent.change(screen.getByLabelText(/Semester for Elena Rostova/i), { target: { value: 'Semester 3' } });
    fireEvent.change(screen.getByLabelText(/Courses for Elena Rostova/i), { target: { value: 'Physics, Mathematics' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(catSpy).toHaveBeenCalledWith(30, {
        enrolled_courses: ['Physics', 'Mathematics'],
        academic_year: '2nd Year',
        semester: 'Semester 3',
      });
    });
  });
});
