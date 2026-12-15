import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { FacultyDashboardPage } from '../pages/FacultyDashboardPage';
import { api } from '../services/api';
import { Exam } from '../types';

const sampleExams: Exam[] = [
  {
    id: 101,
    title: 'Algorithms Midterm',
    subject: 'Computer Science',
    description: 'Sorting and searching',
    faculty_id: 2,
    duration_minutes: 60,
    total_marks: 50,
    passing_marks: 20,
    status: 'draft',
    accessibility_score: 96,
    questions_count: 5,
    created_at: '2026-10-01T10:00:00Z',
    updated_at: '2026-10-01T10:00:00Z',
  },
  {
    id: 102,
    title: 'Operating Systems Quiz',
    subject: 'Computer Science',
    description: 'Scheduling and deadlocks',
    faculty_id: 2,
    duration_minutes: 30,
    total_marks: 25,
    passing_marks: 10,
    status: 'draft',
    accessibility_score: 92,
    questions_count: 4,
    created_at: '2026-10-02T10:00:00Z',
    updated_at: '2026-10-02T10:00:00Z',
  },
  {
    id: 103,
    title: 'Database Systems Final',
    subject: 'Computer Science',
    description: 'SQL and transactions',
    faculty_id: 2,
    duration_minutes: 90,
    total_marks: 100,
    passing_marks: 40,
    status: 'published',
    accessibility_score: 98,
    questions_count: 10,
    created_at: '2026-10-03T10:00:00Z',
    updated_at: '2026-10-03T10:00:00Z',
  },
];

describe('FacultyDashboardPage Bulk Exam Selection Actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('allows selecting specific exams and publishing them together', async () => {
    vi.spyOn(api, 'getFacultyExams').mockResolvedValue(sampleExams);
    const bulkPublishSpy = vi.spyOn(api, 'bulkPublishExams').mockResolvedValue({
      succeeded_ids: [101, 102],
      skipped_ids: [],
      failed: [],
      message: 'Published 2 examination(s).',
    });

    render(
      <MemoryRouter>
        <FacultyDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Algorithms Midterm')).toBeDefined();
    });

    // Select two draft exams
    fireEvent.click(screen.getByLabelText('Select Algorithms Midterm'));
    fireEvent.click(screen.getByLabelText('Select Operating Systems Quiz'));

    expect(screen.getByText('2 examinations selected')).toBeDefined();

    const publishBtn = screen.getByRole('button', { name: /publish selected \(2\)/i });
    fireEvent.click(publishBtn);

    await waitFor(() => {
      expect(bulkPublishSpy).toHaveBeenCalledWith([101, 102]);
    });
    expect(screen.getByText('Published 2 examination(s).')).toBeDefined();
  });

  it('allows selecting all visible exams and deleting them together', async () => {
    vi.spyOn(api, 'getFacultyExams')
      .mockResolvedValueOnce(sampleExams)
      .mockResolvedValueOnce([]);
    const bulkDeleteSpy = vi.spyOn(api, 'bulkDeleteExams').mockResolvedValue({
      succeeded_ids: [101, 102, 103],
      skipped_ids: [],
      failed: [],
      message: 'Deleted 3 examination(s).',
    });

    render(
      <MemoryRouter>
        <FacultyDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Database Systems Final')).toBeDefined();
    });

    // Select all visible exams using the Select All header checkbox
    fireEvent.click(screen.getByLabelText('Select all visible examinations'));
    expect(screen.getByText('3 examinations selected')).toBeDefined();

    const deleteBtn = screen.getByRole('button', { name: /delete selected \(3\)/i });
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(bulkDeleteSpy).toHaveBeenCalledWith([101, 102, 103]);
    });
    expect(screen.getByText('Deleted 3 examination(s).')).toBeDefined();
  });

  it('displays partial failure details when some selected exams cannot be published', async () => {
    vi.spyOn(api, 'getFacultyExams').mockResolvedValue(sampleExams);
    vi.spyOn(api, 'bulkPublishExams').mockResolvedValue({
      succeeded_ids: [101],
      skipped_ids: [],
      failed: [
        {
          exam_id: 102,
          title: 'Operating Systems Quiz',
          reason: 'Cannot publish examination: The exam must undergo accessibility validation before publishing.',
        },
      ],
      message: 'Published 1 examination(s). 1 could not be published.',
    });

    render(
      <MemoryRouter>
        <FacultyDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Algorithms Midterm')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /select all \(3\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /publish selected \(3\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/Some selected examinations could not be processed:/i)).toBeDefined();
    });
    expect(screen.getByText(/must undergo accessibility validation before publishing/i)).toBeDefined();
  });
});
