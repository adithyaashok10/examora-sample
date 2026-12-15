import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import axe from 'axe-core';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider, useAccessibility } from '../contexts/AccessibilityContext';
import { AccessibilityToolbar } from '../components/AccessibilityToolbar';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { StudentProfilePage } from '../pages/StudentProfilePage';
import { FacultyAccessibilityReviewPage } from '../pages/FacultyAccessibilityReviewPage';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    login: vi.fn(),
    register: vi.fn(),
    getStudentProfile: vi.fn().mockResolvedValue(null),
    updateStudentProfile: vi.fn().mockResolvedValue({ success: true }),
    getStudentAvailableExams: vi.fn().mockResolvedValue([]),
    getStudentResults: vi.fn().mockResolvedValue([]),
    getFacultyExams: vi.fn().mockResolvedValue([]),
    getExam: vi.fn(),
    getExamIssues: vi.fn(),
    getAccessibilityReport: vi.fn(),
    validateExam: vi.fn(),
    generateAISuggestion: vi.fn(),
    decideAISuggestion: vi.fn(),
    resolveIssue: vi.fn(),
    publishExam: vi.fn(),
  },
}));

describe('WCAG 2.2 AA Automated Audits & Accessibility Interactivity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.className = '';
    localStorage.clear();
  });

  it('runs axe-core on AccessibilityToolbar and passes with 0 violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <AccessibilityToolbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Open toolbar to render dialog
    const toggleBtn = screen.getByRole('button', { name: /open accessibility accommodations/i });
    fireEvent.click(toggleBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();

    // Run axe-core audit on the rendered container
    const results = await axe.run(container, {
      rules: {
        // In JSDOM, color-contrast calculations may need layout dimensions; allow axe standard rules
        'color-contrast': { enabled: false },
      },
    });

    expect(results.violations).toEqual([]);
  });

  it('handles Escape key to close AccessibilityToolbar and manages focus properly', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <AccessibilityToolbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const toggleBtn = screen.getByRole('button', { name: /open accessibility accommodations/i });
    fireEvent.click(toggleBtn);

    // Dialog is visible
    expect(screen.getByRole('dialog')).toBeDefined();

    // Press Escape
    fireEvent.keyDown(window, { key: 'Escape' });

    // Dialog is closed
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders interactive switches with role="switch" and aria-checked states', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <AccessibilityToolbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const toggleBtn = screen.getByRole('button', { name: /open accessibility accommodations/i });
    fireEvent.click(toggleBtn);

    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThanOrEqual(3);

    const readingRulerSwitch = switches[0];
    expect(readingRulerSwitch.getAttribute('aria-checked')).toBe('false');

    // Click switch
    fireEvent.click(readingRulerSwitch);
    expect(readingRulerSwitch.getAttribute('aria-checked')).toBe('true');
  });

  it('activates .reduce-motion on document root when Reduced Motion is toggled', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <AccessibilityToolbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const toggleBtn = screen.getByRole('button', { name: /open accessibility accommodations/i });
    fireEvent.click(toggleBtn);

    const switches = screen.getAllByRole('switch');
    // Reduced motion switch is the 3rd switch
    const motionSwitch = switches[2];
    expect(motionSwitch.getAttribute('aria-checked')).toBe('false');
    expect(document.documentElement.classList.contains('reduce-motion')).toBe(false);

    // Toggle reduced motion ON
    fireEvent.click(motionSwitch);
    expect(motionSwitch.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.classList.contains('reduce-motion')).toBe(true);
  });

  it('renders LoginPage with accessible password show/hide toggle and aria-required', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <LoginPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const pwdInput = screen.getByLabelText(/password/i);
    expect(pwdInput.getAttribute('type')).toBe('password');
    expect(pwdInput.getAttribute('aria-required')).toBe('true');

    const toggleShowBtn = screen.getByRole('button', { name: /show entered characters|show password/i });
    fireEvent.click(toggleShowBtn);

    expect(pwdInput.getAttribute('type')).toBe('text');
    expect(screen.getByRole('button', { name: /hide entered characters|hide password/i })).toBeDefined();
  });

  it('renders RegisterPage with accessible role group for student and faculty roles', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <RegisterPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const roleGroup = screen.getByRole('group', { name: /select role/i });
    expect(roleGroup).toBeDefined();

    const studentBtn = screen.getByRole('button', { name: /student/i });
    const facultyBtn = screen.getByRole('button', { name: /faculty/i });

    expect(studentBtn.getAttribute('aria-pressed')).toBe('true');
    expect(facultyBtn.getAttribute('aria-pressed')).toBe('false');

    // Switch to faculty
    fireEvent.click(facultyBtn);
    expect(studentBtn.getAttribute('aria-pressed')).toBe('false');
    expect(facultyBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('renders FacultyAccessibilityReviewPage with multi-attribute filters and detection badges', async () => {
    (api.getExam as any).mockResolvedValue({
      id: 42,
      title: 'PHYS201: Modern Mechanics Evaluation',
      subject: 'Physics',
      accessibility_score: 95.0,
      status: 'draft',
    });

    (api.getExamIssues as any).mockResolvedValue([
      {
        id: 1,
        exam_id: 42,
        issue_code: 'IMAGE_MISSING_ALT_TEXT',
        category: 'images',
        severity: 'critical',
        page_or_q_number: 1,
        description: 'Micrograph lacks alternative text.',
        suggested_correction: 'Add descriptive alt text.',
        detection_method: 'rule_based',
        requires_manual_review: false,
        status: 'unresolved',
      },
      {
        id: 2,
        exam_id: 42,
        issue_code: 'RUN_ON_QUESTION_TEXT',
        category: 'text_readability',
        severity: 'low',
        page_or_q_number: 2,
        description: 'Question phrasing is overly verbose.',
        suggested_correction: 'Break into bullet points.',
        detection_method: 'rule_based',
        requires_manual_review: true,
        status: 'unresolved',
      },
    ]);

    (api.getAccessibilityReport as any).mockResolvedValue({
      overall_score: 95.0,
      passed_checks: 18,
      failed_checks: 2,
      critical_issues: 1,
      category_scores: { images: 85.0, text_readability: 90.0 },
    });

    render(
      <MemoryRouter initialEntries={['/faculty/exams/42/review']}>
        <AuthProvider>
          <AccessibilityProvider>
            <Routes>
              <Route path="/faculty/exams/:examId/review" element={<FacultyAccessibilityReviewPage />} />
            </Routes>
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Verify Title & Checks
    expect(await screen.findByText(/accessibility audit & remediation/i)).toBeDefined();
    expect(screen.getByText(/18 checks passed/i)).toBeDefined();
    expect(screen.getByText(/2 detections/i)).toBeDefined();

    // Verify Badges
    expect(screen.getByText(/critical severity/i)).toBeDefined();
    expect(screen.getByText(/requires manual review/i)).toBeDefined();
    expect(screen.getAllByText(/rule-based engine/i).length).toBeGreaterThan(0);

    // Filter by severity: Critical only
    const criticalTab = screen.getByRole('button', { name: /^critical$/i });
    fireEvent.click(criticalTab);

    expect(screen.getByText(/micrograph lacks alternative text/i)).toBeDefined();
    expect(screen.queryByText(/question phrasing is overly verbose/i)).toBeNull();
  });
});
