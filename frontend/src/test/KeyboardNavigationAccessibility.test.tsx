import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axe from 'axe-core';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { Navbar } from '../components/Navbar';
import { KeyboardShortcutsModal } from '../components/KeyboardShortcutsModal';
import { AccessibilityToolbar } from '../components/AccessibilityToolbar';
import { SkipLink } from '../components/SkipLink';
import { StudentExamTakingPage } from '../pages/StudentExamTakingPage';
import { StudentExamsPage } from '../pages/StudentExamsPage';
import { api } from '../services/api';
import { speechService } from '../accessibility/speechService';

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

describe('Blind & Keyboard-Only Navigation Accessibility Suite', () => {
  const speakSpy = vi.fn();
  const cancelSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (window as any).speechSynthesis = {
      speak: speakSpy,
      cancel: cancelSpy,
      getVoices: () => [],
      speaking: false,
      pending: false,
      paused: false,
    };
    (globalThis as any).SpeechSynthesisUtterance = function MockUtterance(text: string) {
      return { text, rate: 1, pitch: 1, volume: 1 };
    };

    localStorage.setItem(
      'examora_user',
      JSON.stringify({
        id: 101,
        email: 'blind.student@examora.edu',
        full_name: 'Blind Student',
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

  it('opens global KeyboardShortcutsModal with Alt+K or Navbar button, passes axe audit, and restores focus on Escape', async () => {
    const { container } = render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <Navbar />
            <KeyboardShortcutsModal />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const navBtn = screen.getByRole('button', { name: /keyboard shortcuts guide/i });
    navBtn.focus();
    expect(document.activeElement).toBe(navBtn);

    fireEvent.click(navBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeDefined();
    expect(screen.getByText(/Keyboard Navigation & Shortcuts Guide/i)).toBeDefined();
    expect(screen.getByText(/Alt \+ N \/ Alt \+ P/i)).toBeDefined();
    expect(screen.getByText(/1 – 9 or A – D/i)).toBeDefined();
    expect(screen.getByText(/Tab \/ Esc then Tab/i)).toBeDefined();

    const closeBtn = screen.getByRole('button', { name: /close keyboard shortcuts guide/i });
    await waitFor(() => {
      expect(document.activeElement).toBe(closeBtn);
    });

    // WCAG 2.0 2.4.3 Focus Order & 2.1.2: Tab / Shift+Tab stays inside open modal without keyboard trap
    const doneBtn = screen.getByRole('button', { name: /^done$/i });
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(doneBtn);
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    const results = await axe.run(container);
    expect(results.violations).toHaveLength(0);

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(navBtn);
    });

    // Trigger via Alt+K keyboard shortcut directly
    fireEvent.keyDown(window, { key: 'k', altKey: true });
    expect(await screen.findByRole('dialog')).toBeDefined();
  });

  it('satisfies WCAG 2.0 2.4.1 Bypass Blocks via SkipLink transferring focus to main-content and Escape closing Navbar mobile drawer', async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <SkipLink />
            <Navbar />
            <main id="main-content" role="main" tabIndex={-1}>
              <h1>Dashboard</h1>
            </main>
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const skip = screen.getByRole('link', { name: /skip to main content/i });
    fireEvent.click(skip);
    const main = document.getElementById('main-content');
    expect(document.activeElement).toBe(main);

    const mobileToggle = screen.getByRole('button', { name: /toggle mobile navigation menu/i });
    mobileToggle.focus();
    fireEvent.click(mobileToggle);
    expect(screen.getByRole('menu', { name: /mobile navigation menu/i })).toBeDefined();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(mobileToggle);
    });
  });

  it('documents global and exam keyboard shortcuts inside AccessibilityToolbar guide', async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <AccessibilityToolbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /open accessibility accommodations settings menu/i }));
    expect(screen.getByText(/open the full Keyboard Shortcuts Guide anywhere/i)).toBeDefined();
    expect(screen.getByText(/next\/previous question or jump to answer during exams/i)).toBeDefined();
  });

  it('supports complete keyboard-only examination taking: Alt+N/P focus movement, 1-9/A-D MCQ, Alt+A/L/F/S/M, Questions Map arrows, Code Tab-indent/Escape+Tab, and Alt+Enter modal', async () => {
    (api.saveAnswer as any).mockResolvedValue({ status: 'saved' });
    (api.getSubmissionExam as any).mockResolvedValue({
      submission_id: 77,
      exam_title: 'Accessible CS Final',
      remaining_seconds: 1800,
      questions: [
        {
          id: 11,
          question_type: 'mcq',
          question_text: 'Which traversal visits root before children?',
          marks: 2,
          image_alt_text: 'Diagram showing binary tree nodes in high contrast blue and yellow.',
          options: [
            { id: 101, option_label: 'A', option_text: 'Inorder' },
            { id: 102, option_label: 'B', option_text: 'Preorder' },
            { id: 103, option_label: 'C', option_text: 'Postorder' },
          ],
        },
        {
          id: 12,
          question_type: 'descriptive',
          question_text: 'Explain how a screen reader announces live regions.',
          marks: 5,
          options: [],
        },
        {
          id: 13,
          question_type: 'programming',
          question_text: 'Implement binary search in Python.',
          marks: 8,
          options: [],
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/student/exam/77']}>
        <AuthProvider>
          <AccessibilityProvider>
            <Routes>
              <Route path="/student/exam/:submissionId" element={<StudentExamTakingPage />} />
            </Routes>
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const q1Region = await screen.findByRole('region', {
      name: /Question 1 of 3: Which traversal visits root before children\?/i,
    });
    expect(q1Region).toBeDefined();

    // Direct letter shortcut B selects Option B
    fireEvent.keyDown(window, { key: 'b' });
    await waitFor(() => {
      expect(api.saveAnswer).toHaveBeenCalledWith(77, {
        question_id: 11,
        selected_option_id: 102,
      });
    });

    // Direct number shortcut 1 selects Option A
    fireEvent.keyDown(window, { key: '1' });
    await waitFor(() => {
      expect(api.saveAnswer).toHaveBeenCalledWith(77, {
        question_id: 11,
        selected_option_id: 101,
      });
    });

    // Toggle Single-Key MCQ shortcuts Off for screen-reader Browse Mode, verify Alt+2 still works
    const singleKeyToggle = screen.getByRole('button', { name: /Single-Key MCQ \(1-9\/A-D\): On/i });
    fireEvent.click(singleKeyToggle);
    expect(singleKeyToggle.getAttribute('aria-pressed')).toBe('false');
    (api.saveAnswer as any).mockClear();
    fireEvent.keyDown(window, { key: 'c' });
    expect(api.saveAnswer).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: '2', altKey: true });
    await waitFor(() => {
      expect(api.saveAnswer).toHaveBeenCalledWith(77, {
        question_id: 11,
        selected_option_id: 102,
      });
    });
    fireEvent.click(singleKeyToggle);

    // Alt+A focuses the selected MCQ radio input
    fireEvent.keyDown(window, { key: 'a', altKey: true });
    expect((document.activeElement as HTMLInputElement)?.type).toBe('radio');

    // Alt+L triggers question aloud reading
    const speechSpy = vi.spyOn(speechService, 'speak');
    fireEvent.keyDown(window, { key: 'l', altKey: true });
    expect(screen.getByText(/Reading question 1 aloud\./i)).toBeDefined();
    expect(speechSpy).toHaveBeenCalled();
    expect(speechSpy.mock.calls[0][0]).toContain('Which traversal visits root before children?');
    expect(speechSpy.mock.calls[0][0]).toContain('Option B: Preorder');

    // Alt+F flags Question 1
    fireEvent.keyDown(window, { key: 'f', altKey: true });
    expect(screen.getByRole('button', { name: /Remove question flag/i })).toBeDefined();

    // Expand in-page shortcut legend
    fireEvent.click(screen.getByRole('button', { name: /View All Exam Shortcuts/i }));
    expect(screen.getByRole('region', { name: /Examination keyboard shortcuts reference/i })).toBeDefined();

    // Questions Map filter tabs: Alt+M + ArrowRight roving focus & selection
    fireEvent.keyDown(window, { key: 'm', altKey: true });
    expect(document.activeElement?.textContent).toMatch(/Questions Map/i);

    const tabs = screen.getAllByRole('tab');
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[1]);
    fireEvent.keyDown(tabs[1], { key: 'ArrowLeft' });
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    // Alt+N advances to Question 2 and focuses Q2 prompt
    fireEvent.keyDown(window, { key: 'n', altKey: true });
    const q2Region = await screen.findByRole('region', {
      name: /Question 2 of 3: Explain how a screen reader announces live regions\./i,
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(q2Region);
    });

    // Alt+A focuses descriptive textarea on Q2
    fireEvent.keyDown(window, { key: 'a', altKey: true });
    const descBox = screen.getByLabelText(/Your answer, type your response/i);
    expect(document.activeElement).toBe(descBox);

    // Alt+N advances to Question 3 (programming)
    fireEvent.keyDown(window, { key: 'n', altKey: true });
    await screen.findByRole('region', {
      name: /Question 3 of 3: Implement binary search in Python\./i,
    });

    const codeEditor = screen.getByLabelText(/Your answer, code implementation editor/i) as HTMLTextAreaElement;
    codeEditor.focus();
    codeEditor.setSelectionRange(0, 0);

    // Pressing Tab inserts 2 spaces rather than jumping focus away
    fireEvent.keyDown(codeEditor, { key: 'Tab' });
    await waitFor(() => {
      expect(codeEditor.value).toBe('  ');
    });

    // Pressing Escape unlocks Tab exit without error and announces instruction
    fireEvent.keyDown(codeEditor, { key: 'Escape' });
    expect(screen.getByText(/Escape pressed\. Press Tab now to exit the code editor\./i)).toBeDefined();

    // Alt+P returns to Question 2
    fireEvent.keyDown(window, { key: 'p', altKey: true });
    await screen.findByRole('region', {
      name: /Question 2 of 3: Explain how a screen reader announces live regions\./i,
    });

    // Alt+Enter opens Review & Submit confirmation modal and focuses Return to Exam
    fireEvent.keyDown(window, { key: 'Enter', altKey: true });
    const confirmDialog = await screen.findByRole('dialog');
    expect(confirmDialog).toBeDefined();
    const returnBtn = screen.getByRole('button', { name: /Return to Exam/i });
    await waitFor(() => {
      expect(document.activeElement).toBe(returnBtn);
    });

    // Escape closes the confirmation modal
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('shows complete keyboard shortcuts inside StudentExamsPage instructions modal and restores focus on Escape', async () => {
    (api.getStudentAvailableExams as any).mockResolvedValue([
      {
        id: 1,
        title: 'CS101 Accessible Midterm',
        subject: 'Computer Science',
        description: 'Covers core data structures.',
        faculty_id: 2,
        duration_minutes: 60,
        total_marks: 50,
        passing_marks: 20,
        status: 'published',
        accessibility_score: 98,
        questions_count: 5,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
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

    const startBtn = await screen.findByRole('button', {
      name: /View instructions and start examination: CS101 Accessible Midterm/i,
    });
    startBtn.focus();
    fireEvent.click(startBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeDefined();
    expect(screen.getByText(/Jump to Answer/i)).toBeDefined();
    expect(screen.getByText(/Select MCQ Option/i)).toBeDefined();
    expect(screen.getByText(/Full Shortcuts Guide/i)).toBeDefined();
    expect(screen.getByText(/Exit Code Editor safely/i)).toBeDefined();

    const closeBtn = screen.getByRole('button', { name: /Close instructions modal/i });
    await waitFor(() => {
      expect(document.activeElement).toBe(closeBtn);
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(startBtn);
    });
  });
});
