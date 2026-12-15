import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { speechService } from '../accessibility/speechService';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { AuthProvider } from '../contexts/AuthContext';
import { SpeechController } from '../accessibility/SpeechController';
import { StudentDashboardPage } from '../pages/StudentDashboardPage';
import { StudentProfilePage } from '../pages/StudentProfilePage';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    getMe: vi.fn(),
    getStudentProfile: vi.fn(),
    updateStudentProfile: vi.fn(),
    getStudentAvailableExams: vi.fn(),
    getStudentResults: vi.fn(),
    getSubmissionExam: vi.fn(),
    saveAnswer: vi.fn(),
    submitExam: vi.fn(),
  },
}));

describe('Global Text-to-Speech (TTS) System & Accessibility Engine', () => {
  let speakSpy: any;
  let cancelSpy: any;

  beforeEach(() => {
    vi.clearAllMocks();
    speechService.stop();
    localStorage.clear();

    localStorage.setItem(
      'examora_user',
      JSON.stringify({
        id: 101,
        email: 'blind.student@examora.edu',
        full_name: 'Aarav Sharma',
        role: 'student',
        is_active: true,
      })
    );
    localStorage.setItem('examora_token', 'mock_token');

    (api.getMe as any).mockResolvedValue({
      id: 101,
      email: 'blind.student@examora.edu',
      full_name: 'Aarav Sharma',
      role: 'student',
      is_active: true,
    });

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
      custom_preferences: {},
    });

    (api.getStudentAvailableExams as any).mockResolvedValue([
      {
        id: 1,
        title: 'Advanced Physics and Circuit Analysis',
        subject: 'Physics',
        description: 'Electromagnetic induction and RLC resonant circuits.',
        duration_minutes: 60,
        total_marks: 50,
        passing_marks: 20,
        questions_count: 4,
        status: 'published',
      },
    ]);

    (api.getStudentResults as any).mockResolvedValue([
      {
        result_id: 10,
        exam_id: 1,
        exam_title: 'Advanced Physics and Circuit Analysis',
        subject: 'Physics',
        total_marks: 50,
        marks_obtained: 44,
        percentage: 88,
        grade: 'A',
        is_passed: true,
        status: 'submitted',
        submission_time: new Date().toISOString(),
      },
    ]);

    speakSpy = vi.spyOn(window.speechSynthesis, 'speak');
    cancelSpy = vi.spyOn(window.speechSynthesis, 'cancel');
  });

  afterEach(() => {
    vi.useRealTimers();
    speechService.stop();
  });

  it('Test A: Computes WCAG accessible semantic announcements for various UI controls', () => {
    // 1. Link
    const link = document.createElement('a');
    link.href = '/student/dashboard';
    link.textContent = 'Dashboard';
    expect(speechService.getAccessibleDescription(link)).toBe('Dashboard, link.');

    // 2. Button
    const btn = document.createElement('button');
    btn.textContent = 'Start Examination';
    expect(speechService.getAccessibleDescription(btn)).toBe('Start Examination, button.');

    // 3. Disabled Button
    btn.setAttribute('disabled', 'true');
    expect(speechService.getAccessibleDescription(btn)).toBe('Start Examination, button, disabled.');

    // 4. Checkbox
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', 'High Contrast Mode');
    checkbox.checked = true;
    expect(speechService.getAccessibleDescription(checkbox)).toBe('High Contrast Mode, checkbox, checked.');
    checkbox.checked = false;
    expect(speechService.getAccessibleDescription(checkbox)).toBe('High Contrast Mode, checkbox, not checked.');

    // 5. Radio
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.setAttribute('aria-label', 'Option B: O(n)');
    radio.checked = true;
    expect(speechService.getAccessibleDescription(radio)).toBe('Option B: O(n), radio button, selected.');

    // 6. Password Input - never leaks characters
    const passwordInput = document.createElement('input');
    passwordInput.type = 'password';
    passwordInput.value = 'SecretPassword123!';
    passwordInput.setAttribute('aria-label', 'Password');
    passwordInput.required = true;
    const pwdDesc = speechService.getAccessibleDescription(passwordInput);
    expect(pwdDesc).toBe('Password, secure password field, required.');
    expect(pwdDesc).not.toContain('SecretPassword123!');

    // 7. Text Input with Validation Error
    const emailInput = document.createElement('input');
    emailInput.type = 'email';
    emailInput.id = 'test-email';
    emailInput.setAttribute('aria-label', 'University email address');
    emailInput.setAttribute('aria-invalid', 'true');
    const errSpan = document.createElement('span');
    errSpan.id = 'email-err';
    errSpan.textContent = 'Please enter a valid university domain email.';
    document.body.appendChild(errSpan);
    emailInput.setAttribute('aria-errormessage', 'email-err');
    expect(speechService.getAccessibleDescription(emailInput)).toContain(
      'Error: Please enter a valid university domain email.'
    );
    errSpan.remove();

    // 8. Math Formula
    const math = document.createElement('span');
    math.setAttribute('role', 'math');
    math.setAttribute('aria-label', 'Formula: fraction a over b');
    expect(speechService.getAccessibleDescription(math)).toBe('Formula: fraction a over b');

    // 9. Heading
    const h1 = document.createElement('h1');
    h1.textContent = 'Available Examinations';
    expect(speechService.getAccessibleDescription(h1)).toBe('Available Examinations, heading level 1.');

    // 10. Examination card
    const card = document.createElement('div');
    card.setAttribute('data-speech-card', 'true');
    card.setAttribute(
      'aria-label',
      'Advanced Physics and Circuit Analysis. Physics. Duration: 60 minutes. Four questions.'
    );
    expect(speechService.getAccessibleDescription(card)).toBe(
      'Advanced Physics and Circuit Analysis. Physics. Duration: 60 minutes. Four questions.'
    );
  });

  it('Test B: Keyboard navigation triggers automatic speech on focus when Blind Mode is active', async () => {
    render(
      <MemoryRouter initialEntries={['/student/dashboard']}>
        <AuthProvider>
          <AccessibilityProvider>
            <SpeechController />
            <StudentDashboardPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Wait for student dashboard and SpeechController to load
    expect(await screen.findByText(/welcome back/i)).toBeDefined();
    expect(await screen.findByText(/speech active/i)).toBeDefined();

    // Clear initial route announcement
    speakSpy.mockClear();

    // Simulate keyboard Tab focus on Available Examinations KPI region
    const availableExamKpi = screen.getByRole('region', { name: /available examinations: 1/i });
    act(() => {
      fireEvent.focusIn(availableExamKpi);
    });

    expect(speakSpy).toHaveBeenCalled();
    const lastCall = speakSpy.mock.calls[speakSpy.mock.calls.length - 1][0];
    expect(lastCall.text).toContain('Available Examinations: 1');

    // Simulate keyboard Tab focus on Customize Accommodations link
    const customizeLink = screen.getByRole('link', { name: /customize accommodations/i });
    act(() => {
      fireEvent.focusIn(customizeLink);
    });

    const linkSpeech = speakSpy.mock.calls[speakSpy.mock.calls.length - 1][0];
    expect(linkSpeech.text).toBe('Customize Accommodations, link.');

    // Simulate keyboard Tab focus on Start Exam button
    const startBtn = screen.getByRole('button', { name: /start examination: advanced physics/i });
    act(() => {
      fireEvent.focusIn(startBtn);
    });

    const btnSpeech = speakSpy.mock.calls[speakSpy.mock.calls.length - 1][0];
    expect(btnSpeech.text).toContain('Start Examination: Advanced Physics');
    expect(btnSpeech.text).toContain('button');
  });

  it('Test C: Mouse hover announces interactive elements with debouncing and avoids duplicate narration', async () => {
    render(
      <MemoryRouter initialEntries={['/student/dashboard']}>
        <AuthProvider>
          <AccessibilityProvider>
            <SpeechController />
            <StudentDashboardPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const viewAllLink = await screen.findByRole('link', { name: /view all/i });
    expect(await screen.findByText(/speech active/i)).toBeDefined();

    speakSpy.mockClear();

    // Hover over link
    act(() => {
      fireEvent.mouseOver(viewAllLink);
    });

    // Before debounce delay (160ms), speech has not yet triggered
    expect(speakSpy).not.toHaveBeenCalled();

    // Wait for debounce timer to fire
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    expect(speakSpy).toHaveBeenCalled();
    const hoverCall = speakSpy.mock.calls[speakSpy.mock.calls.length - 1][0];
    expect(hoverCall.text).toBe('View All, link.');

    // Rapid pointer jiggle on the same element within dwell window should NOT repeat
    const callCountBefore = speakSpy.mock.calls.length;
    act(() => {
      fireEvent.mouseOver(viewAllLink);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(speakSpy.mock.calls.length).toBe(callCountBefore);
  });

  it('Test D: Escape key immediately stops active speech', async () => {
    speechService.setConfig({ enabled: true });

    render(
      <MemoryRouter initialEntries={['/student/dashboard']}>
        <AuthProvider>
          <AccessibilityProvider>
            <SpeechController />
            <StudentDashboardPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Trigger speech
    act(() => {
      speechService.speak('This is an active spoken announcement.');
    });

    expect(cancelSpy).toHaveBeenCalled();

    // Press Escape
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });

    expect(cancelSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('Test E: Settings interface allows configuring speech rate, volume, test voice, and voice toggle', async () => {
    render(
      <MemoryRouter initialEntries={['/student/profile']}>
        <AuthProvider>
          <AccessibilityProvider>
            <SpeechController />
            <StudentProfilePage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Profile page loaded
    expect(await screen.findByText(/student accessibility profile/i)).toBeDefined();

    // Verify Global TTS switch is loaded and active for blind student
    const ttsSwitch = await screen.findByRole('switch', { name: /global text-to-speech/i });
    await waitFor(() => {
      expect(ttsSwitch.getAttribute('aria-checked')).toBe('true');
    });

    // Click to test voice
    const testVoiceBtn = await screen.findByRole('button', { name: /test selected voice/i });
    act(() => {
      fireEvent.click(testVoiceBtn);
    });

    expect(speakSpy).toHaveBeenCalled();
    const testCall = speakSpy.mock.calls[speakSpy.mock.calls.length - 1][0];
    expect(testCall.text).toContain('Examora global speech synthesis is active');

    // Test Rate slider
    const rateSlider = screen.getByLabelText(/speech rate:/i);
    act(() => {
      fireEvent.change(rateSlider, { target: { value: '1.5' } });
    });
    expect(speechService.getConfig().rate).toBe(1.5);

    // Test Volume slider
    const volSlider = screen.getByLabelText(/speech volume:/i);
    act(() => {
      fireEvent.change(volSlider, { target: { value: '0.8' } });
    });
    expect(speechService.getConfig().volume).toBe(0.8);
  });

  it('Test F: Turning off Global Speech immediately silences speech and stops announcements', async () => {
    render(
      <MemoryRouter initialEntries={['/student/profile']}>
        <AuthProvider>
          <AccessibilityProvider>
            <SpeechController />
            <StudentProfilePage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const ttsSwitch = await screen.findByRole('switch', { name: /global text-to-speech/i });
    await waitFor(() => {
      expect(ttsSwitch.getAttribute('aria-checked')).toBe('true');
    });

    // Turn off TTS
    act(() => {
      fireEvent.click(ttsSwitch);
    });

    await waitFor(() => {
      expect(ttsSwitch.getAttribute('aria-checked')).toBe('false');
    });
    expect(speechService.getConfig().enabled).toBe(false);
    expect(cancelSpy).toHaveBeenCalled();

    // Clear calls
    speakSpy.mockClear();

    // Now focus should not trigger speech
    const motionSwitch = screen.getByRole('switch', { name: /reduced motion/i });
    act(() => {
      fireEvent.focusIn(motionSwitch);
    });

    expect(speakSpy).not.toHaveBeenCalled();
  });
});
