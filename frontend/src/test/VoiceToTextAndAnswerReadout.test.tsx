import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { AccessibilityToolbar } from '../components/AccessibilityToolbar';
import { StudentExamTakingPage } from '../pages/StudentExamTakingPage';
import { FacultyExamPreviewPage } from '../pages/FacultyExamPreviewPage';
import { parseSpokenExamInput } from '../accessibility/voiceRecognitionService';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    getStudentProfile: vi.fn().mockResolvedValue(null),
    updateStudentProfile: vi.fn().mockResolvedValue({ success: true }),
    getSubmissionExam: vi.fn(),
    saveAnswer: vi.fn().mockResolvedValue({ status: 'saved' }),
    submitExam: vi.fn().mockResolvedValue({ id: 1 }),
    getExam: vi.fn(),
    getExamQuestions: vi.fn(),
  },
}));

describe('Voice-to-Text Dictation, Answer Readout & Faculty Student View', () => {
  let spokenUtterances: string[];
  let mockSpeak: ReturnType<typeof vi.fn>;
  let capturedOnResult: ((ev: any) => void) | null;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.className = '';
    spokenUtterances = [];
    capturedOnResult = null;

    mockSpeak = vi.fn((utt: any) => {
      if (utt && typeof utt.text === 'string') {
        spokenUtterances.push(utt.text);
      }
    });

    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        speak: mockSpeak,
        cancel: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        getVoices: vi.fn(() => [{ name: 'Mock Voice', lang: 'en-US', voiceURI: 'mock', default: true }]),
        onvoiceschanged: null,
      },
    });

    (window as any).SpeechSynthesisUtterance = class {
      text: string;
      rate = 1;
      volume = 1;
      pitch = 1;
      lang = 'en-US';
      voice: any = null;
      onstart: any = null;
      onend: any = null;
      onerror: any = null;
      constructor(t: string) {
        this.text = t;
      }
    };

    (window as any).SpeechRecognition = class {
      lang = 'en-US';
      continuous = true;
      interimResults = true;
      maxAlternatives = 1;
      onstart: any = null;
      onresult: any = null;
      onerror: any = null;
      onend: any = null;
      start() {
        capturedOnResult = this.onresult;
        if (this.onstart) this.onstart();
      }
      stop() {
        if (this.onend) this.onend();
      }
    };
  });

  it('parses spoken exam commands and punctuation accurately', () => {
    expect(parseSpokenExamInput('read my answer', false)).toEqual({ type: 'read_answer' });
    expect(parseSpokenExamInput('select option b', true)).toEqual({ type: 'select_option', label: 'B' });
    expect(parseSpokenExamInput('clear answer', false)).toEqual({ type: 'clear_answer' });
    expect(parseSpokenExamInput('Binary search halves the search space comma iteratively', false)).toEqual({
      type: 'dictation_text',
      text: 'Binary search halves the search space, iteratively.',
    });
  });

  it('allows turning Blind Mode Voice-to-Text on and off inside AccessibilityToolbar', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <AccessibilityToolbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /open accessibility accommodations/i }));

    // Initially off; selecting Blind Mode turns Voice-to-Text ON by default
    const vttSwitch = screen.getByRole('switch', { name: /voice-to-text/i });
    expect(vttSwitch.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /blind mode/i }));
    expect(vttSwitch.getAttribute('aria-checked')).toBe('true');

    // User can turn it back OFF explicitly
    fireEvent.click(vttSwitch);
    expect(vttSwitch.getAttribute('aria-checked')).toBe('false');
  });

  it('supports Voice-to-Text dictation and reads out written answer on Alt+W or spoken prompt in StudentExamTakingPage', async () => {
    localStorage.setItem('examora_voice_to_text', 'true');
    (api.getSubmissionExam as any).mockResolvedValue({
      submission_id: 77,
      exam_title: 'CS301 Mid-Sem',
      subject: 'Computer Science',
      remaining_seconds: 1800,
      recovered_answers_count: 0,
      questions: [
        {
          id: 501,
          question_number: 1,
          question_text: 'Explain how a queue works.',
          question_type: 'descriptive',
          marks: 5,
          options: [],
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/student/exam/1/take']}>
        <AuthProvider>
          <AccessibilityProvider>
            <AccessibilityToolbar />
            <Routes>
              <Route path="/student/exam/:submissionId/take" element={<StudentExamTakingPage />} />
            </Routes>
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Wait for exam to finish loading, then turn Voice-to-Text ON in Accessibility toolbar
    await screen.findByText(/Explain how a queue works\./i);
    fireEvent.click(screen.getByRole('button', { name: /open accessibility accommodations/i }));
    const vttSwitch = screen.getByRole('switch', { name: /voice-to-text/i });
    if (vttSwitch.getAttribute('aria-checked') !== 'true') {
      fireEvent.click(vttSwitch);
    }
    fireEvent.click(screen.getByRole('button', { name: /close accessibility accommodations/i }));

    const dictateBtn = await screen.findByRole('button', { name: /dictate answer/i });
    fireEvent.click(dictateBtn);

    expect(capturedOnResult).not.toBeNull();
    capturedOnResult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: 'A queue uses FIFO ordering' } }],
    });

    const textarea = await screen.findByLabelText(/your answer, type your response/i) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(textarea.value).toContain('A queue uses FIFO ordering.');
    });

    // Spoken "read my answer" triggers speech playback of the written answer
    capturedOnResult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: 'read my answer' } }],
    });
    expect(spokenUtterances.some((u) => u.includes('A queue uses FIFO ordering'))).toBe(true);

    // Keyboard shortcut Alt+W also triggers reading the written answer
    spokenUtterances = [];
    fireEvent.keyDown(window, { key: 'w', altKey: true });
    expect(spokenUtterances.some((u) => u.includes('Your written answer for Question 1 is: A queue uses FIFO ordering.'))).toBe(true);
  });

  it('provides Voice-to-Text toggle and Read Answer Aloud controls inside FacultyExamPreviewPage', async () => {
    (api.getExam as any).mockResolvedValue({
      id: 10,
      title: 'Accessible Algorithm Exam',
      subject: 'Algorithms',
      status: 'draft',
    });
    (api.getExamQuestions as any).mockResolvedValue([
      {
        id: 1,
        exam_id: 10,
        question_number: 1,
        question_text: 'Compare BFS and DFS.',
        question_type: 'descriptive',
        marks: 5,
        options: [],
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/faculty/exams/10/preview']}>
        <AuthProvider>
          <AccessibilityProvider>
            <Routes>
              <Route path="/faculty/exams/:examId/preview" element={<FacultyExamPreviewPage />} />
            </Routes>
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const vttSwitch = await screen.findByRole('switch', { name: /voice-to-text/i });
    expect(vttSwitch.getAttribute('aria-checked')).toBe('true');

    const sampleInput = screen.getByLabelText(/simulated student response input/i);
    fireEvent.change(sampleInput, { target: { value: 'BFS explores level by level.' } });

    fireEvent.click(screen.getByRole('button', { name: /read answer aloud/i }));
    expect(spokenUtterances.some((u) => u.includes('BFS explores level by level.'))).toBe(true);

    // Faculty can also turn Voice-to-Text simulation OFF
    fireEvent.click(vttSwitch);
    expect(vttSwitch.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', { name: /dictate sample answer/i })).toBeNull();
  });
});
