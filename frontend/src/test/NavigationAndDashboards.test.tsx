import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { AccessibilityBentoAnalytics } from '../components/AccessibilityBentoAnalytics';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';

describe('Examora Navigation & Authentication UI Components', () => {
  it('renders Navbar with Examora branding and accessible landmark navigation', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <Navbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const brand = screen.getByLabelText(/examora home/i);
    expect(brand).toBeDefined();

    const nav = screen.getByRole('navigation', { name: /main application navigation/i });
    expect(nav).toBeDefined();

    const signInLink = screen.getByRole('link', { name: /sign in/i });
    expect(signInLink).toBeDefined();
    expect(signInLink.getAttribute('href')).toBe('/login');
  });

  it('renders LoginPage with form inputs and one-click demo personas', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <LoginPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /sign in to examora/i })).toBeDefined();
    expect(screen.getByLabelText(/email address/i)).toBeDefined();
    expect(screen.getByLabelText(/password/i)).toBeDefined();

    // Verify presence of quick demo buttons
    expect(screen.getByText(/dr\. sarah \(faculty\)/i)).toBeDefined();
    expect(screen.getByText(/aarav \(blind mode\)/i)).toBeDefined();
    expect(screen.getByText(/elena \(low vision\)/i)).toBeDefined();
    expect(screen.getByText(/sysadmin/i)).toBeDefined();
  });

  it('renders RegisterPage with role options for student and faculty', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <RegisterPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /create examora account/i })).toBeDefined();
    expect(screen.getByLabelText(/full name/i)).toBeDefined();
    expect(screen.getByLabelText(/academic email/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /student/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /faculty/i })).toBeDefined();
  });

  it('renders Variant 2 Modular Bento Accessibility Analytics with lens filtering and metrics', () => {
    render(
      <MemoryRouter>
        <AccessibilityBentoAnalytics
          exams={[
            {
              id: 101,
              title: 'CS402 Algorithms Final',
              subject: 'Computer Science',
              description: '',
              faculty_id: 1,
              duration_minutes: 60,
              total_marks: 100,
              passing_marks: 40,
              status: 'published',
              accessibility_score: 94.8,
              created_at: '2026-12-01T00:00:00Z',
              updated_at: '2026-12-10T00:00:00Z',
              last_validated_at: '2026-12-10T00:00:00Z',
            },
          ]}
          analytics={{
            total_exams: 1,
            validated_exams: 1,
            published_exams: 1,
            average_accessibility_score: 91.4,
            total_issues: 153,
            resolved_issues: 142,
            unresolved_issues: 11,
            category_averages: {
              images: 89.2,
              mathematics: 78.5,
              tables: 93.0,
              text_readability: 95.4,
              color_contrast: 97.1,
              keyboard: 95.2,
            },
            top_issue_codes: [
              {
                issue_code: 'IMAGE_MISSING_ALT_TEXT',
                category: 'images',
                severity: 'critical',
                total: 5,
                unresolved: 5,
                resolved: 0,
              },
              {
                issue_code: 'HIGH_READING_COMPLEXITY',
                category: 'text_readability',
                severity: 'medium',
                total: 3,
                unresolved: 3,
                resolved: 0,
              },
            ],
            exam_performance: [
              {
                exam_id: 101,
                title: 'CS402 Algorithms Final',
                subject: 'Computer Science',
                status: 'published',
                accessibility_score: 94.8,
                submission_count: 248,
                evaluated_count: 248,
                pass_rate_pct: 91.2,
                average_score_pct: 84.0,
              },
            ],
          }}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /institutional score/i })).toBeDefined();
    expect(screen.getByText('91.4%')).toBeDefined();
    expect(screen.getByText('142 / 11')).toBeDefined();
    expect(screen.getAllByText('91.2%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('IMAGE MISSING ALT TEXT')).toBeDefined();

    // Switching Accommodation Lens to Low Vision filters recurring issues to text_readability/contrast
    fireEvent.click(screen.getByRole('button', { name: /low vision/i }));
    expect(screen.queryByText('IMAGE MISSING ALT TEXT')).toBeNull();
    expect(screen.getByText('HIGH READING COMPLEXITY')).toBeDefined();
  });
});
