import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { StudentQuestionView } from '../types';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { MathRenderer } from '../components/MathRenderer';
import { triggerKeyboardShortcutsModal } from '../components/KeyboardShortcutsModal';
import { useDialogFocusTrap } from '../accessibility/useDialogFocusTrap';
import { voiceRecognitionService, parseSpokenExamInput } from '../accessibility/voiceRecognitionService';
import {
  Clock, Save, ChevronLeft, ChevronRight,
  AlertTriangle, Volume2, Flag, Send,
  Check, Type, ZoomIn, ZoomOut, Contrast,
  AlertCircle, Keyboard, Mic, MicOff, MessageSquareQuote
} from 'lucide-react';

export const StudentExamTakingPage: React.FC = () => {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();
  const {
    ttsEnabled,
    voiceToTextEnabled,
    speechLang,
    timerAnnouncement,
    speakText,
    announce,
    fontSize,
    setFontSize,
    zoomLevel,
    setZoomLevel,
    highContrast,
    setHighContrast,
    theme,
    setTheme
  } = useAccessibility();

  const [examData, setExamData] = useState<any>(null);
  const [questions, setQuestions] = useState<StudentQuestionView[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, { selected_option_id?: number; text_response?: string; code_response?: string }>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Set<number>>(new Set());
  const [paletteFilter, setPaletteFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');

  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [saveStatus, setSaveStatus] = useState<string>('All answers synchronized');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [recoveredCount, setRecoveredCount] = useState<number>(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const timerRef = useRef<any>(null);
  const autoSaveRef = useRef<any>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const questionPromptRef = useRef<HTMLParagraphElement>(null);
  const answerContainerRef = useRef<HTMLDivElement>(null);
  const questionsMapRef = useRef<HTMLHeadingElement>(null);
  const filterTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const confirmDialogRef = useRef<HTMLDivElement>(null);
  const confirmReturnBtnRef = useRef<HTMLButtonElement>(null);
  const codeTabExitArmedRef = useRef<boolean>(false);
  const [showShortcutLegend, setShowShortcutLegend] = useState<boolean>(false);
  const [singleKeyMcqEnabled, setSingleKeyMcqEnabled] = useState<boolean>(true);
  const [voiceListening, setVoiceListening] = useState<boolean>(false);
  const [voiceInterim, setVoiceInterim] = useState<string>('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lastVoiceNote, setLastVoiceNote] = useState<string>('');

  useEffect(() => {
    const unsub = voiceRecognitionService.subscribe((st) => {
      setVoiceListening(st.listening);
      setVoiceInterim(st.interimTranscript);
      setVoiceError(st.error);
    });
    return () => {
      unsub();
      voiceRecognitionService.stop();
    };
  }, []);

  useEffect(() => {
    if (!voiceToTextEnabled && voiceListening) {
      voiceRecognitionService.stop();
    }
  }, [voiceToTextEnabled, voiceListening]);

  // Announce messages to screen readers
  const announceToScreenReader = useCallback((msg: string) => {
    setLiveAnnouncement(msg);
  }, []);

  // Save current question answer to backend
  const saveCurrentAnswer = useCallback(async () => {
    if (!submissionId || !questions[currentIndex]) return;
    const currentQ = questions[currentIndex];
    const currentAns = answers[currentQ.id];
    if (!currentAns) return;

    setIsSaving(true);
    setSaveStatus('Saving answer...');
    try {
      await api.saveAnswer(parseInt(submissionId), {
        question_id: currentQ.id,
        selected_option_id: currentAns.selected_option_id,
        text_response: currentAns.text_response,
        code_response: currentAns.code_response,
      });
      const timeStr = new Date().toLocaleTimeString();
      setSaveStatus(`Saved at ${timeStr}`);
      announceToScreenReader(`Answer for question ${currentIndex + 1} auto-saved at ${timeStr}.`);
      announce(`Answer for question ${currentIndex + 1} auto-saved.`, 'polite');
    } catch {
      setSaveStatus('Save pending - will retry');
    } finally {
      setIsSaving(false);
    }
  }, [submissionId, questions, currentIndex, answers, announceToScreenReader, announce]);

  const toggleFlagCurrentQuestion = useCallback(() => {
    if (!questions[currentIndex]) return;
    const qId = questions[currentIndex].id;
    setFlaggedQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) {
        next.delete(qId);
        announceToScreenReader(`Question ${currentIndex + 1} unflagged.`);
        announce(`Question ${currentIndex + 1} unflagged.`, 'polite');
      } else {
        next.add(qId);
        announceToScreenReader(`Question ${currentIndex + 1} flagged for review.`);
        announce(`Question ${currentIndex + 1} flagged for review.`, 'polite');
      }
      return next;
    });
  }, [questions, currentIndex, announceToScreenReader, announce]);

  const focusQuestionPrompt = useCallback(() => {
    window.setTimeout(() => {
      questionPromptRef.current?.focus();
    }, 0);
  }, []);

  const openConfirmSubmitModal = useCallback(() => {
    setShowConfirmSubmit(true);
    announceToScreenReader('Submit confirmation dialog opened. Press Escape to return to exam.');
    announce('Confirm examination submission dialog opened. Review questions before final submission. Press Escape to close.', 'polite');
  }, [announceToScreenReader, announce]);

  const closeConfirmSubmitModal = useCallback(() => {
    setShowConfirmSubmit(false);
    announceToScreenReader('Returned to examination.');
  }, [announceToScreenReader]);

  useDialogFocusTrap(showConfirmSubmit, confirmDialogRef, closeConfirmSubmitModal, confirmReturnBtnRef);

  const handleNext = useCallback(() => {
    saveCurrentAnswer();
    if (currentIndex < questions.length - 1) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      announceToScreenReader(`Question ${nextIdx + 1} of ${questions.length} loaded.`);
      announce(`Question ${nextIdx + 1} of ${questions.length}: ${questions[nextIdx]?.question_text || ''}`, 'polite');
      focusQuestionPrompt();
    }
  }, [saveCurrentAnswer, currentIndex, questions, announceToScreenReader, announce, focusQuestionPrompt]);

  const handlePrev = useCallback(() => {
    saveCurrentAnswer();
    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      setCurrentIndex(prevIdx);
      announceToScreenReader(`Question ${prevIdx + 1} of ${questions.length} loaded.`);
      announce(`Question ${prevIdx + 1} of ${questions.length}: ${questions[prevIdx]?.question_text || ''}`, 'polite');
      focusQuestionPrompt();
    }
  }, [saveCurrentAnswer, currentIndex, questions, announceToScreenReader, announce, focusQuestionPrompt]);

  const handleAutoSubmitOnDeadline = useCallback(async () => {
    if (!submissionId) return;
    speakText('Examination time has expired. Submitting your examination automatically now.');
    try {
      await api.submitExam(parseInt(submissionId));
      navigate('/student/results');
    } catch {
      navigate('/student/results');
    }
  }, [submissionId, speakText, navigate]);

  // Load exam questions and restore saved answers
  useEffect(() => {
    if (!submissionId) return;

    const loadExam = async () => {
      try {
        const data = await api.getSubmissionExam(parseInt(submissionId));
        setExamData(data);
        setQuestions(data.questions);
        setRemainingSeconds(data.remaining_seconds);

        // Prepopulate saved answers from server session
        const initialAnswers: Record<number, any> = {};
        let restoredCount = 0;
        data.questions.forEach((q) => {
          if (q.saved_answer) {
            initialAnswers[q.id] = {
              selected_option_id: q.saved_answer.selected_option_id,
              text_response: q.saved_answer.text_response || '',
              code_response: q.saved_answer.code_response || '',
            };
            if (
              q.saved_answer.selected_option_id !== undefined ||
              (q.saved_answer.text_response && q.saved_answer.text_response.trim()) ||
              (q.saved_answer.code_response && q.saved_answer.code_response.trim())
            ) {
              restoredCount++;
            }
          }
        });
        setAnswers(initialAnswers);
        setRecoveredCount(restoredCount);
        if (restoredCount > 0) {
          announceToScreenReader(`Recovered ${restoredCount} previously saved answers.`);
        }
      } catch (err: any) {
        alert(err.message || 'Unable to access examination session.');
        navigate('/student/exams');
      } finally {
        setLoading(false);
      }
    };

    loadExam();
  }, [submissionId, navigate, announceToScreenReader]);

  // Countdown Timer and Audio Announcements
  useEffect(() => {
    if (remainingSeconds <= 0 && !loading) return;

    timerRef.current = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          handleAutoSubmitOnDeadline();
          return 0;
        }

        // Auditory timer announcement at key milestones
        if (timerAnnouncement) {
          if (prev === 600) {
            speakText('Attention: Ten minutes remaining in your examination.');
            announceToScreenReader('Ten minutes remaining.');
          } else if (prev === 300) {
            speakText('Attention: Five minutes remaining.');
            announceToScreenReader('Five minutes remaining.');
          } else if (prev === 60) {
            speakText('Warning: One minute remaining. Please finalize and submit your answers.');
            announceToScreenReader('One minute remaining. Examination auto-submission imminent.');
          } else if (prev % 300 === 0 && prev > 600) {
            const minutesLeft = Math.floor(prev / 60);
            speakText(`${minutesLeft} minutes remaining.`);
          }
        }

        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [loading, remainingSeconds, timerAnnouncement, speakText, announceToScreenReader, handleAutoSubmitOnDeadline]);

  const readCurrentQuestionAloud = useCallback(() => {
    const q = questions[currentIndex];
    if (!q) return;
    const speechParts = [`Question ${currentIndex + 1} of ${questions.length}. ${q.question_text}`];
    if (q.image_alt_text) {
      speechParts.push(`Image description: ${q.image_alt_text}`);
    }
    if (q.diagram_description && q.diagram_description !== q.image_alt_text) {
      speechParts.push(`Visual and color details: ${q.diagram_description}`);
    }
    if (q.question_type === 'mcq' && q.options.length > 0) {
      const opts = q.options.map((opt) => `Option ${opt.option_label}: ${opt.option_text}`).join('. ');
      speechParts.push(opts);
    }
    const text = speechParts.join('. ');
    speakText(text, { priority: 'high', interrupt: true });
    announceToScreenReader(`Reading question ${currentIndex + 1} aloud.`);
  }, [questions, currentIndex, speakText, announceToScreenReader]);

  const readWrittenAnswerAloud = useCallback(() => {
    const q = questions[currentIndex];
    if (!q) return;
    const currentAns = answersRef.current[q.id];
    let message = '';

    if (q.question_type === 'mcq') {
      const selectedOpt = q.options.find((opt) => opt.id === currentAns?.selected_option_id);
      if (selectedOpt) {
        message = `Your selected answer for Question ${currentIndex + 1} is Option ${selectedOpt.option_label}: ${selectedOpt.option_text}.`;
      } else {
        message = `No option has been selected yet for Question ${currentIndex + 1}.`;
      }
    } else if (q.question_type === 'programming') {
      const code = (currentAns?.code_response || '').trim();
      message = code
        ? `Your written code for Question ${currentIndex + 1} is: ${code}`
        : `You have not written any code for Question ${currentIndex + 1} yet.`;
    } else {
      const txt = (currentAns?.text_response || '').trim();
      message = txt
        ? `Your written answer for Question ${currentIndex + 1} is: ${txt}`
        : `You have not written an answer for Question ${currentIndex + 1} yet.`;
    }

    speakText(message, { priority: 'high', interrupt: true });
    announceToScreenReader(message);
  }, [questions, currentIndex, speakText, announceToScreenReader]);

  const readProgressSummary = useCallback(() => {
    const answeredNums: number[] = [];
    const unansweredNums: number[] = [];
    const flaggedNums: number[] = [];

    questions.forEach((q, idx) => {
      const a = answersRef.current[q.id];
      const hasAns =
        a?.selected_option_id !== undefined ||
        Boolean(a?.text_response?.trim()) ||
        Boolean(a?.code_response?.trim());
      if (hasAns) answeredNums.push(idx + 1);
      else unansweredNums.push(idx + 1);
      if (flaggedQuestions.has(q.id)) flaggedNums.push(idx + 1);
    });

    const mins = Math.floor(remainingSeconds / 60);
    const parts = [
      `Exam progress: ${answeredNums.length} of ${questions.length} questions answered.`,
      unansweredNums.length > 0
        ? `Unanswered questions: ${unansweredNums.join(', ')}.`
        : 'All questions are answered.',
      flaggedNums.length > 0
        ? `Flagged for review: ${flaggedNums.join(', ')}.`
        : 'No questions flagged.',
      `Time remaining: ${mins} minute${mins === 1 ? '' : 's'}.`,
    ];
    const summary = parts.join(' ');
    speakText(summary, { priority: 'high', interrupt: true });
    announceToScreenReader(summary);
  }, [questions, flaggedQuestions, remainingSeconds, speakText, announceToScreenReader]);

  const focusAnswerArea = useCallback(() => {
    const container = answerContainerRef.current;
    if (!container) return;
    const target =
      (container.querySelector('input[type="radio"]:checked') as HTMLElement | null) ||
      (container.querySelector('input[type="radio"], textarea, input, button') as HTMLElement | null);
    if (target) {
      target.focus();
      announceToScreenReader(`Focused answer area for Question ${currentIndex + 1}.`);
    }
  }, [currentIndex, announceToScreenReader]);

  const handleJumpToQuestion = useCallback((idx: number) => {
    saveCurrentAnswer();
    setCurrentIndex(idx);
    announceToScreenReader(`Navigated to Question ${idx + 1} of ${questions.length}.`);
    announce(`Navigated to Question ${idx + 1} of ${questions.length}: ${questions[idx]?.question_text || ''}`, 'polite');
    focusQuestionPrompt();
  }, [saveCurrentAnswer, questions, announceToScreenReader, announce, focusQuestionPrompt]);

  const handleOptionSelect = useCallback((optionId: number) => {
    const q = questions[currentIndex];
    if (!q) return;
    const qId = q.id;
    const selectedOpt = q.options.find((opt) => opt.id === optionId);
    setAnswers((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], selected_option_id: optionId },
    }));

    if (selectedOpt) {
      announceToScreenReader(`Selected option ${selectedOpt.option_label}: ${selectedOpt.option_text}.`);
      announce(`Selected option ${selectedOpt.option_label}: ${selectedOpt.option_text}.`, 'polite');
    }

    // Trigger immediate auto-save on option selection
    if (submissionId) {
      api.saveAnswer(parseInt(submissionId), {
        question_id: qId,
        selected_option_id: optionId,
      }).then(() => {
        const timeStr = new Date().toLocaleTimeString();
        setSaveStatus(`Saved at ${timeStr}`);
        announceToScreenReader(`Option ${selectedOpt?.option_label || ''} recorded and auto-saved at ${timeStr}.`);
        announce('Option recorded and auto-saved.', 'polite');
      });
    }
  }, [questions, currentIndex, submissionId, announceToScreenReader, announce]);

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showConfirmSubmit) return;

      const keyLower = e.key.toLowerCase();
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (keyLower === 'n') {
          e.preventDefault();
          handleNext();
        } else if (keyLower === 'p') {
          e.preventDefault();
          handlePrev();
        } else if (keyLower === 's') {
          e.preventDefault();
          saveCurrentAnswer();
        } else if (keyLower === 'f') {
          e.preventDefault();
          toggleFlagCurrentQuestion();
        } else if (keyLower === 'a') {
          e.preventDefault();
          focusAnswerArea();
        } else if (keyLower === 'l') {
          e.preventDefault();
          readCurrentQuestionAloud();
        } else if (keyLower === 'w') {
          e.preventDefault();
          readWrittenAnswerAloud();
        } else if (keyLower === 'u') {
          e.preventDefault();
          readProgressSummary();
        } else if (keyLower === 'v') {
          e.preventDefault();
          document.getElementById('btn-toggle-voice-dictation')?.click();
        } else if (keyLower === 'm') {
          e.preventDefault();
          questionsMapRef.current?.focus();
          announceToScreenReader('Focused Questions Map.');
        } else if (/^[1-9]$/.test(e.key)) {
          const q = questions[currentIndex];
          if (q?.question_type === 'mcq' && q.options.length > 0) {
            const matched = q.options[parseInt(e.key, 10) - 1];
            if (matched) {
              e.preventDefault();
              handleOptionSelect(matched.id);
            }
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          openConfirmSubmitModal();
        }
        return;
      }

      // Direct MCQ option shortcuts (1-9 or A-F) when enabled and not typing in a text field
      const activeEl = e.target as HTMLElement | null;
      const tagName = activeEl?.tagName?.toUpperCase() || '';
      const inputType = activeEl instanceof HTMLInputElement ? activeEl.type.toLowerCase() : '';
      const isTextEntry =
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        activeEl?.isContentEditable ||
        (tagName === 'INPUT' && !['radio', 'checkbox', 'button', 'submit'].includes(inputType));

      const q = questions[currentIndex];
      if (singleKeyMcqEnabled && !isTextEntry && !e.altKey && !e.ctrlKey && !e.metaKey && q?.question_type === 'mcq' && q.options.length > 0) {
        let matchedOption = undefined;
        if (/^[1-9]$/.test(e.key)) {
          matchedOption = q.options[parseInt(e.key, 10) - 1];
        } else if (/^[a-f]$/.test(keyLower)) {
          matchedOption =
            q.options.find((opt) => opt.option_label.toLowerCase() === keyLower) ||
            q.options[keyLower.charCodeAt(0) - 97];
        }
        if (matchedOption) {
          e.preventDefault();
          handleOptionSelect(matchedOption.id);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showConfirmSubmit,
    openConfirmSubmitModal,
    saveCurrentAnswer,
    handleNext,
    handlePrev,
    toggleFlagCurrentQuestion,
    focusAnswerArea,
    readCurrentQuestionAloud,
    readWrittenAnswerAloud,
    readProgressSummary,
    announceToScreenReader,
    questions,
    currentIndex,
    handleOptionSelect,
    singleKeyMcqEnabled,
  ]);

  const handleToggleVoiceDictation = useCallback(() => {
    if (!voiceToTextEnabled) {
      const msg = 'Voice-to-text dictation is currently turned off. Open Accessibility settings to turn it on.';
      announceToScreenReader(msg);
      speakText(msg, { priority: 'high', interrupt: true });
      return;
    }

    if (voiceListening) {
      voiceRecognitionService.stop();
      announceToScreenReader('Voice dictation stopped.');
      return;
    }

    const q = questions[currentIndex];
    if (!q) return;

    const started = voiceRecognitionService.start(
      (spokenText) => {
        const parsed = parseSpokenExamInput(spokenText, q.question_type === 'mcq');
        if (parsed.type === 'read_answer') {
          readWrittenAnswerAloud();
          setLastVoiceNote('Voice command: read my answer');
          return;
        }
        if (parsed.type === 'read_question') {
          readCurrentQuestionAloud();
          setLastVoiceNote('Voice command: read question');
          return;
        }
        if (parsed.type === 'read_summary') {
          readProgressSummary();
          setLastVoiceNote('Voice command: read summary');
          return;
        }
        if (parsed.type === 'next_question') {
          handleNext();
          return;
        }
        if (parsed.type === 'prev_question') {
          handlePrev();
          return;
        }
        if (parsed.type === 'clear_answer') {
          if (q.question_type === 'programming') {
            handleCodeChange('');
          } else if (q.question_type !== 'mcq') {
            handleTextChange('');
          }
          setLastVoiceNote('Voice command: cleared answer');
          speakText('Cleared answer for the current question.', { priority: 'high', interrupt: true });
          return;
        }
        if (parsed.type === 'select_option') {
          const matchedOpt = q.options.find(
            (opt) => opt.option_label.toUpperCase() === parsed.label
          );
          if (matchedOpt) {
            handleOptionSelect(matchedOpt.id);
            setLastVoiceNote(`Voice selected Option ${matchedOpt.option_label}`);
          }
          return;
        }

        const dictated = parsed.text;
        if (q.question_type === 'programming') {
          setAnswers((prev) => {
            const existing = prev[q.id]?.code_response || '';
            const nextVal = existing ? `${existing}\n${dictated}` : dictated;
            return { ...prev, [q.id]: { ...prev[q.id], code_response: nextVal } };
          });
        } else if (q.question_type === 'numerical') {
          const digits = dictated.replace(/[^\d.\-]/g, '');
          if (digits) {
            handleTextChange(digits);
          }
        } else if (q.question_type !== 'mcq') {
          setAnswers((prev) => {
            const existing = (prev[q.id]?.text_response || '').trim();
            const nextVal = existing ? `${existing} ${dictated}` : dictated;
            return { ...prev, [q.id]: { ...prev[q.id], text_response: nextVal } };
          });
        }

        setLastVoiceNote(`Dictated: "${dictated}"`);
        announceToScreenReader(`Dictated text added: ${dictated}`);
        if (autoSaveRef.current) clearTimeout(autoSaveRef.current);
        autoSaveRef.current = setTimeout(() => {
          saveCurrentAnswer();
        }, 800);
      },
      { lang: speechLang || 'en-US', continuous: true }
    );

    if (started) {
      announceToScreenReader('Voice dictation listening. Speak your answer or say read my answer.');
    }
  }, [
    voiceToTextEnabled,
    voiceListening,
    questions,
    currentIndex,
    speechLang,
    readWrittenAnswerAloud,
    readCurrentQuestionAloud,
    readProgressSummary,
    handleNext,
    handlePrev,
    handleOptionSelect,
    announceToScreenReader,
    speakText,
    saveCurrentAnswer,
  ]);

  const handleTextChange = (text: string) => {
    if (!questions[currentIndex]) return;
    const qId = questions[currentIndex].id;
    setAnswers((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], text_response: text },
    }));

    // Debounced auto-save on typing
    if (autoSaveRef.current) clearTimeout(autoSaveRef.current);
    autoSaveRef.current = setTimeout(() => {
      saveCurrentAnswer();
    }, 1500);
  };

  const handleCodeChange = (code: string) => {
    if (!questions[currentIndex]) return;
    const qId = questions[currentIndex].id;
    setAnswers((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], code_response: code },
    }));

    if (autoSaveRef.current) clearTimeout(autoSaveRef.current);
    autoSaveRef.current = setTimeout(() => {
      saveCurrentAnswer();
    }, 1500);
  };

  const handleFinalSubmit = async () => {
    if (!submissionId) return;
    setSubmitting(true);
    try {
      await saveCurrentAnswer();
      await api.submitExam(parseInt(submissionId));
      navigate('/student/results');
    } catch (err: any) {
      alert(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Font scale cycle helper
  const handleCycleFontSize = () => {
    const sizes: ('normal' | 'large' | 'x-large' | 'xx-large')[] = ['normal', 'large', 'x-large', 'xx-large'];
    const currentPos = sizes.indexOf(fontSize);
    const nextSize = sizes[(currentPos + 1) % sizes.length];
    setFontSize(nextSize);
    announceToScreenReader(`Font size scaled to ${nextSize}.`);
  };

  // Zoom helpers
  const handleZoomIn = () => {
    const newZoom = Math.min(2.0, Math.round((zoomLevel + 0.1) * 10) / 10);
    setZoomLevel(newZoom);
    announceToScreenReader(`Interface zoom scaled to ${Math.round(newZoom * 100)} percent.`);
  };

  const handleZoomOut = () => {
    const newZoom = Math.max(0.8, Math.round((zoomLevel - 0.1) * 10) / 10);
    setZoomLevel(newZoom);
    announceToScreenReader(`Interface zoom scaled to ${Math.round(newZoom * 100)} percent.`);
  };

  const handleToggleContrast = () => {
    if (theme === 'high-contrast' || highContrast) {
      setTheme('light');
      setHighContrast(false);
      announceToScreenReader('Switched to default light theme.');
    } else {
      setTheme('high-contrast');
      setHighContrast(true);
      announceToScreenReader('Switched to high-contrast black theme.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-24 text-center" role="status" aria-live="polite">
        <div className="w-12 h-12 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="font-bold text-slate-700 dark:text-slate-300">Preparing examination workspace & restoring saved answers...</p>
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const currentAnswer = currentQ ? answers[currentQ.id] : null;

  // Answer status checks
  const isQuestionAnswered = (qId: number) => {
    const a = answers[qId];
    return a?.selected_option_id !== undefined ||
      (a?.text_response && a.text_response.trim().length > 0) ||
      (a?.code_response && a.code_response.trim().length > 0);
  };

  const answeredCount = questions.filter((q) => isQuestionAnswered(q.id)).length;
  const unansweredCount = questions.length - answeredCount;
  const flaggedCount = flaggedQuestions.size;

  // Palette filtered list
  const filteredQuestions = questions.filter((q) => {
    if (paletteFilter === 'answered' as any) return isQuestionAnswered(q.id);
    if (paletteFilter === 'unanswered') return !isQuestionAnswered(q.id);
    if (paletteFilter === 'flagged') return flaggedQuestions.has(q.id);
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Live Region for Screen Readers */}
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Top Banner: Exam Title, Accessible Controls, Server Timer */}
      <header className="bg-white dark:bg-slate-800 rounded-3xl p-5 md:p-6 border border-slate-200 dark:border-slate-700 shadow-md space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              {examData?.subject}
            </span>
            <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white leading-snug">
              {examData?.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Quick In-Exam Accessibility Toolbar */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700" role="toolbar" aria-label="Quick examination accessibility controls">
              <button
                onClick={handleCycleFontSize}
                className="px-2.5 py-1 text-xs font-bold rounded-xl hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                title="Adjust text scale"
                aria-label={`Adjust font size, currently ${fontSize}`}
              >
                <Type className="w-3.5 h-3.5 inline mr-1" />
                {fontSize === 'normal' ? '100%' : fontSize === 'large' ? '125%' : fontSize === 'x-large' ? '150%' : '175%'}
              </button>

              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <button
                onClick={handleZoomOut}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                title="Zoom Out"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono font-bold px-1">{Math.round(zoomLevel * 100)}%</span>
              <button
                onClick={handleZoomIn}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                title="Zoom In"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <button
                onClick={handleToggleContrast}
                className={`px-2.5 py-1 text-xs font-bold rounded-xl flex items-center gap-1 ${theme === 'high-contrast' || highContrast
                  ? 'bg-amber-400 text-slate-900'
                  : 'hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                title="Toggle High Contrast"
                aria-label="Toggle high contrast theme"
              >
                <Contrast className="w-3.5 h-3.5" />
                Contrast
              </button>
            </div>

            {/* Server-Synchronized Timer */}
            <div
              role="timer"
              className={`flex items-center gap-2 px-4 py-2 rounded-2xl font-mono text-base font-black border-2 shadow-sm ${remainingSeconds < 300
                ? 'bg-rose-50 text-rose-700 border-rose-500 animate-pulse'
                : 'bg-slate-900 text-teal-400 border-teal-500'
                }`}
              aria-label={`Time remaining: ${formatTimer(remainingSeconds)}`}
            >
              <Clock className="w-5 h-5" aria-hidden="true" />
              <span>{formatTimer(remainingSeconds)}</span>
            </div>
          </div>
        </div>

        {/* Status Feedback Row: Save Status and Answer Recovery Notification */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-400">
            <Save className={`w-4 h-4 ${isSaving ? 'animate-spin text-teal-500' : 'text-emerald-500'}`} />
            <span>{saveStatus}</span>
          </div>

          {recoveredCount > 0 && (
            <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
              <Check className="w-3.5 h-3.5" />
              <span>Restored {recoveredCount} saved answers from server session.</span>
            </div>
          )}

          {remainingSeconds < 300 && (
            <div className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-bold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Urgent: Less than 5 minutes remaining!</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Examination Content */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left: Adaptive Question Presentation & Answer Entry */}
        <main className="lg:col-span-3 space-y-6" id="main-content">
          {currentQ && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 md:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
              {/* Question Header & Speech / Flag buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 rounded-lg text-xs font-black uppercase">
                    Question {currentIndex + 1} of {questions.length}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    [{currentQ.marks} {currentQ.marks === 1 ? 'Mark' : 'Marks'}]
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {currentQ.question_type}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Flag / Bookmark Button */}
                  <button
                    onClick={toggleFlagCurrentQuestion}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border ${flaggedQuestions.has(currentQ.id)
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    aria-label={flaggedQuestions.has(currentQ.id) ? 'Remove question flag' : 'Flag question for review'}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{flaggedQuestions.has(currentQ.id) ? 'Flagged (Alt+F)' : 'Flag for Review (Alt+F)'}</span>
                  </button>

                  {/* Read Written Answer Button (Always accessible when prompted by student) */}
                  <button
                    type="button"
                    onClick={readWrittenAnswerAloud}
                    className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40"
                    aria-label="Read my written or selected answer aloud (Alt + W)"
                  >
                    <MessageSquareQuote className="w-4 h-4" aria-hidden="true" /> Read My Answer (Alt+W)
                  </button>

                  {/* Accessible Listen Question Button */}
                  {ttsEnabled && (
                    <button
                      onClick={readCurrentQuestionAloud}
                      className="flex items-center gap-1.5 text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline px-2.5 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800"
                      aria-label="Read question text and image description aloud"
                    >
                      <Volume2 className="w-4 h-4" /> Listen (Alt+L)
                    </button>
                  )}
                </div>
              </div>

              {/* Question Text */}
              <div className="space-y-4">
                <p
                  ref={questionPromptRef}
                  tabIndex={0}
                  role="region"
                  aria-label={`Question ${currentIndex + 1} of ${questions.length}: ${currentQ.question_text}`}
                  className="text-base md:text-lg font-bold text-slate-900 dark:text-white leading-relaxed focus:ring-2 focus:ring-teal-500 rounded focus:outline-none"
                >
                  {currentQ.question_text}
                </p>

                {/* Mathematical LaTeX Formula */}
                {currentQ.latex_content && (
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-center">
                    <MathRenderer
                      latex={currentQ.latex_content}
                      displayMode={true}
                      speechText={`Formula: ${currentQ.latex_content}`}
                    />
                  </div>
                )}

                {/* Accessible Figure / Image with Alt Text & Color Recognition Description */}
                {currentQ.image_url && (
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                    <img
                      src={currentQ.image_url}
                      alt={currentQ.image_alt_text || 'Examination figure'}
                      className="max-h-64 mx-auto rounded-xl shadow-sm border border-slate-200 dark:border-slate-700"
                    />
                    {currentQ.image_alt_text && (
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={`Image description: ${currentQ.image_alt_text}`}
                        className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 leading-relaxed focus:ring-2 focus:ring-teal-500 focus:outline-none"
                      >
                        <strong className="block font-bold text-slate-900 dark:text-white mb-0.5">
                          Image Description (Visual &amp; Color Guide):
                        </strong>
                        <span>{currentQ.image_alt_text}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Structured Diagram & Color Breakdown */}
                {currentQ.diagram_description && (
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={`Visual and color breakdown: ${currentQ.diagram_description}`}
                    className="p-4 bg-teal-50/60 dark:bg-teal-950/30 rounded-2xl border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200 leading-relaxed focus:ring-2 focus:ring-teal-500 focus:outline-none"
                  >
                    <strong className="block font-bold mb-1">Detailed Visual &amp; Color Breakdown:</strong>
                    <span>{currentQ.diagram_description}</span>
                  </div>
                )}
              </div>

              {/* Voice-to-Text Dictation & Answer Playback Assistive Bar (outside answerContainerRef so Alt+A focuses the answer input directly) */}
              <div
                role="region"
                aria-label="Voice dictation and answer playback tools"
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {voiceToTextEnabled ? (
                    <button
                      id="btn-toggle-voice-dictation"
                      type="button"
                      onClick={handleToggleVoiceDictation}
                      aria-pressed={voiceListening}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all focus:ring-2 focus:ring-teal-500 ${voiceListening
                        ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-sm animate-pulse'
                        : 'bg-teal-600 hover:bg-teal-500 text-white shadow-sm'
                        }`}
                    >
                      {voiceListening ? (
                        <>
                          <MicOff className="w-4 h-4" aria-hidden="true" />
                          <span>Stop Dictation (Alt+V)</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" aria-hidden="true" />
                          <span>Dictate Answer (Alt+V)</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <span
                      id="btn-toggle-voice-dictation"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      <MicOff className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                      Voice-to-Text: Off (enable in Accessibility menu)
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={readWrittenAnswerAloud}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Read Answer Written (Alt+W)</span>
                  </button>

                  <button
                    type="button"
                    onClick={readProgressSummary}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold"
                  >
                    Progress Summary (Alt+U)
                  </button>
                </div>

                {voiceToTextEnabled && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                    {voiceListening ? (
                      <span className="text-rose-600 dark:text-rose-400 font-bold">
                        Listening... {voiceInterim ? `"${voiceInterim}"` : 'Speak answer or say "read my answer"'}
                      </span>
                    ) : voiceError ? (
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">{voiceError}</span>
                    ) : lastVoiceNote ? (
                      <span>{lastVoiceNote}</span>
                    ) : (
                      <span>Say &ldquo;read my answer&rdquo;, &ldquo;clear answer&rdquo;, or &ldquo;next question&rdquo;</span>
                    )}
                  </div>
                )}
              </div>

              {/* Answer Entry Controls based on Question Type */}
              <div ref={answerContainerRef} className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
                {/* MCQ Question Type */}
                {currentQ.question_type === 'mcq' && (
                  <div className="space-y-3" role="radiogroup" aria-labelledby={`q-${currentQ.id}-legend`}>
                    <span id={`q-${currentQ.id}-legend`} className="sr-only">
                      Select one of the following multiple choice options:
                    </span>
                    {currentQ.options.map((opt) => {
                      const isSelected = currentAnswer?.selected_option_id === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-start gap-4 p-4 rounded-2xl border-2 cursor-pointer transition-all ${isSelected
                            ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-100 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                          <input
                            type="radio"
                            name={`question-${currentQ.id}`}
                            checked={isSelected}
                            onChange={() => handleOptionSelect(opt.id)}
                            className="mt-1 w-4 h-4 text-teal-600 border-slate-300 focus:ring-teal-500"
                            aria-label={`Option ${opt.option_label}: ${opt.option_text}`}
                          />
                          <div className="flex-1">
                            <span className="font-black mr-2 text-sm">{opt.option_label}.</span>
                            <span className="text-sm font-semibold">{opt.option_text}</span>
                          </div>
                          {isSelected && (
                            <span className="text-teal-600 dark:text-teal-400 font-bold text-xs shrink-0 flex items-center gap-1">
                              <Check className="w-4 h-4" /> Selected
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Descriptive Question Type */}
                {currentQ.question_type === 'descriptive' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="descriptive-answer" className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Type Your Response
                      </label>
                      <span className="text-xs text-slate-400">
                        {(currentAnswer?.text_response || '').trim().split(/\s+/).filter(Boolean).length} words
                      </span>
                    </div>
                    <textarea
                      id="descriptive-answer"
                      aria-label="Your answer, type your response"
                      rows={8}
                      value={currentAnswer?.text_response || ''}
                      onChange={(e) => handleTextChange(e.target.value)}
                      placeholder="Type your structured academic explanation here..."
                      className="w-full p-4 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-teal-400 focus:outline-none"
                    />
                  </div>
                )}

                {/* Programming Question Type */}
                {currentQ.question_type === 'programming' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="code-answer" className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Code Implementation Editor
                      </label>
                      <span className="text-[11px] text-slate-400">
                        Tab safe: Press Tab for indentation, or Escape then Tab to exit field
                      </span>
                    </div>
                    <textarea
                      id="code-answer"
                      aria-label="Your answer, code implementation editor"
                      rows={12}
                      value={currentAnswer?.code_response || ''}
                      onChange={(e) => handleCodeChange(e.target.value)}
                      onBlur={() => {
                        codeTabExitArmedRef.current = false;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          codeTabExitArmedRef.current = true;
                          announceToScreenReader('Escape pressed. Press Tab now to exit the code editor.');
                          return;
                        }
                        if (e.key === 'Tab') {
                          if (codeTabExitArmedRef.current) {
                            codeTabExitArmedRef.current = false;
                            return;
                          }
                          e.preventDefault();
                          const el = e.currentTarget;
                          const start = el.selectionStart;
                          const end = el.selectionEnd;
                          const value = el.value;
                          const nextValue = value.substring(0, start) + '  ' + value.substring(end);
                          handleCodeChange(nextValue);
                          window.setTimeout(() => {
                            el.selectionStart = el.selectionEnd = start + 2;
                          }, 0);
                          return;
                        }
                        codeTabExitArmedRef.current = false;
                      }}
                      placeholder="# Write your Python or algorithmic implementation here&#10;def solution():&#10;    pass"
                      className="w-full p-4 rounded-2xl font-mono text-sm border border-slate-300 dark:border-slate-600 bg-slate-950 text-emerald-400 focus:ring-4 focus:ring-teal-400 focus:outline-none leading-relaxed"
                    />
                  </div>
                )}

                {/* Numerical Question Type */}
                {currentQ.question_type === 'numerical' && (
                  <div className="space-y-2">
                    <label htmlFor="numerical-answer" className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Numerical Value Entry
                    </label>
                    <input
                      id="numerical-answer"
                      aria-label="Your answer, numerical value entry"
                      type="number"
                      step="any"
                      value={currentAnswer?.text_response || ''}
                      onChange={(e) => handleTextChange(e.target.value)}
                      placeholder="Enter numerical solution (e.g. 42.5)..."
                      className="w-full p-4 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base font-bold focus:ring-4 focus:ring-teal-400 focus:outline-none"
                    />
                  </div>
                )}

                {/* Mathematical Question Type */}
                {currentQ.question_type === 'mathematical' && (
                  <div className="space-y-2">
                    <label htmlFor="math-answer" className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Step-by-Step Mathematical Derivation & Bound
                    </label>
                    <textarea
                      id="math-answer"
                      rows={7}
                      value={currentAnswer?.text_response || ''}
                      onChange={(e) => handleTextChange(e.target.value)}
                      placeholder="Write your algebraic derivation and asymptotic bound (e.g., Theta(n log n))..."
                      className="w-full p-4 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-teal-400 focus:outline-none"
                    />
                  </div>
                )}

                {/* Diagram / Image response if not MCQ */}
                {(currentQ.question_type === 'image' || currentQ.question_type === 'diagram') && (
                  <div className="space-y-2">
                    <label htmlFor="diagram-explanation-answer" className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Your Analysis of the Diagram / Visual Representation
                    </label>
                    <textarea
                      id="diagram-explanation-answer"
                      rows={6}
                      value={currentAnswer?.text_response || ''}
                      onChange={(e) => handleTextChange(e.target.value)}
                      placeholder="Type your explanation based on the diagram labels and structural features..."
                      className="w-full p-4 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:ring-4 focus:ring-teal-400 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Navigation Controls */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-200 dark:border-slate-700">
                <button
                  onClick={handlePrev}
                  disabled={currentIndex === 0}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-30 hover:bg-slate-50 dark:hover:bg-slate-700"
                  aria-label="Previous question (Alt + P)"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous (Alt+P)
                </button>

                <div className="text-xs font-semibold text-slate-500 text-center space-y-1">
                  <div>
                    Alt+N (Next) • Alt+P (Prev) • Alt+A (Answer) • 1–9 / A–D (Pick MCQ) • Alt+S (Save) • Alt+F (Flag)
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowShortcutLegend((v) => !v)}
                      aria-expanded={showShortcutLegend}
                      className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 hover:underline font-bold"
                    >
                      <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
                      {showShortcutLegend ? 'Hide All Exam Shortcuts' : 'View All Exam Shortcuts'}
                    </button>
                    <button
                      type="button"
                      onClick={triggerKeyboardShortcutsModal}
                      className="text-blue-700 dark:text-blue-300 hover:underline font-bold"
                    >
                      Full Shortcuts Guide (Alt+K)
                    </button>
                    <button
                      type="button"
                      aria-pressed={singleKeyMcqEnabled}
                      onClick={() => {
                        setSingleKeyMcqEnabled((v) => {
                          const next = !v;
                          announceToScreenReader(
                            next
                              ? 'Single-key MCQ shortcuts 1 through 9 and A through F enabled.'
                              : 'Single-key MCQ shortcuts disabled for screen-reader Browse Mode. Alt+1 through Alt+9 and arrow keys remain active.'
                          );
                          return next;
                        });
                      }}
                      className="text-slate-700 dark:text-slate-300 hover:underline font-bold"
                    >
                      Single-Key MCQ (1-9/A-D): {singleKeyMcqEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>

                {currentIndex < questions.length - 1 ? (
                  <button
                    onClick={handleNext}
                    className="w-full sm:w-auto px-6 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm"
                    aria-label="Next question (Alt + N)"
                  >
                    Next (Alt+N) <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    onClick={openConfirmSubmitModal}
                    className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-black flex items-center justify-center gap-1.5 shadow-md"
                    aria-label="Review & Submit examination"
                  >
                    Review & Submit <Send className="w-4 h-4" />
                  </button>
                )}
              </div>

              {showShortcutLegend && (
                <section
                  aria-label="Examination keyboard shortcuts reference"
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-2"
                >
                  <h3 className="font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                    Examination Keyboard Shortcuts
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+N</kbd> / <kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+P</kbd>: Next / Previous question</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+A</kbd>: Focus answer input area</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">1-9</kbd> / <kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">A-D</kbd>: Select MCQ option</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+L</kbd>: Listen to question aloud</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+V</kbd>: Start/stop Voice-to-Text dictation</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+W</kbd>: Read out written answer</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+U</kbd>: Read progress &amp; unanswered summary</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+S</kbd> / <kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+F</kbd>: Save / Flag question</div>
                    <div><kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+M</kbd> / <kbd className="font-mono font-bold px-1.5 py-0.5 bg-white dark:bg-slate-800 border rounded">Alt+Enter</kbd>: Questions map / Submit</div>
                  </div>
                </section>
              )}
            </div>
          )}
        </main>

        {/* Right: Question Navigation Matrix & Filter */}
        <aside className="lg:col-span-1 space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <h2
              ref={questionsMapRef}
              tabIndex={-1}
              className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded"
            >
              <span>Questions Map</span>
              <span className="text-xs text-teal-600 font-black">
                {answeredCount}/{questions.length} Answered
              </span>
            </h2>

            {/* Filter Buttons */}
            <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl text-[11px] font-bold" role="tablist" aria-label="Filter questions map">
              {(
                [
                  { id: 'all', label: `All (${questions.length})` },
                  { id: 'unanswered', label: `Empty (${unansweredCount})` },
                  { id: 'flagged', label: `Flagged (${flaggedCount})` },
                ] as const
              ).map((tab, idx, arr) => {
                const selected = paletteFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      filterTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setPaletteFilter(tab.id)}
                    onKeyDown={(e) => {
                      let nextIdx = -1;
                      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % arr.length;
                      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + arr.length) % arr.length;
                      else if (e.key === 'Home') nextIdx = 0;
                      else if (e.key === 'End') nextIdx = arr.length - 1;
                      if (nextIdx >= 0) {
                        e.preventDefault();
                        setPaletteFilter(arr[nextIdx].id);
                        filterTabRefs.current[nextIdx]?.focus();
                      }
                    }}
                    className={`flex-1 py-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${selected ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                      }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Matrix Grid */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              {filteredQuestions.map((q) => {
                const qIndex = questions.findIndex((item) => item.id === q.id);
                const isAns = isQuestionAnswered(q.id);
                const isCur = qIndex === currentIndex;
                const isFlagged = flaggedQuestions.has(q.id);

                return (
                  <button
                    key={q.id}
                    onClick={() => handleJumpToQuestion(qIndex)}
                    className={`h-11 rounded-xl text-xs font-black flex items-center justify-center border-2 transition-all relative ${isCur
                      ? 'border-teal-500 bg-teal-600 text-white shadow-md'
                      : isFlagged
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300'
                        : isAns
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    aria-label={`Question ${qIndex + 1}: ${isCur ? 'Current' : ''} ${isFlagged ? 'Flagged for review' : ''} ${isAns ? 'Answered' : 'Unanswered'}`}
                  >
                    <span>{qIndex + 1}</span>
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-purple-600" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Color-Independent Legend */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-2 text-[11px] text-slate-600 dark:text-slate-400 font-semibold">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded bg-teal-600 text-white flex items-center justify-center text-[9px] font-black">●</span>
                <span>Current Question</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded bg-emerald-500 text-white flex items-center justify-center text-[9px] font-black">✓</span>
                <span>Answered & Saved</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded bg-purple-600 text-white flex items-center justify-center text-[9px] font-black">⚑</span>
                <span>Flagged for Review</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded border border-slate-400 text-slate-500 flex items-center justify-center text-[9px] font-black">○</span>
                <span>Unanswered</span>
              </div>
            </div>

            <div className="pt-4">
              <button
                onClick={openConfirmSubmitModal}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-teal-400 font-black text-xs rounded-xl border border-teal-500 transition-all flex items-center justify-center gap-2 focus:ring-4 focus:ring-teal-400"
              >
                <Send className="w-4 h-4" />
                Review & Final Submit
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Confirmation Modal */}
      {showConfirmSubmit && (
        <div
          ref={confirmDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg bg-white dark:bg-slate-800 rounded-3xl p-6 md:p-8 border-2 border-slate-200 dark:border-slate-700 shadow-2xl space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div>
              <h2 id="confirm-modal-title" className="text-2xl font-black text-slate-900 dark:text-white">
                Confirm Examination Submission
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Please review your progress before finalizing. Once submitted, answers cannot be modified.
              </p>
            </div>

            {/* Answer Progress Breakdown */}
            <div className="grid grid-cols-3 gap-3 p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-center text-xs">
              <div>
                <span className="text-slate-500 block font-medium">Answered</span>
                <strong className="text-emerald-600 text-lg font-bold">{answeredCount}</strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">Unanswered</span>
                <strong className={`text-lg font-bold ${unansweredCount > 0 ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300'}`}>
                  {unansweredCount}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">Flagged</span>
                <strong className="text-purple-600 text-lg font-bold">{flaggedCount}</strong>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div className="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-2xl text-xs text-rose-800 dark:text-rose-300 space-y-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>You have {unansweredCount} unanswered {unansweredCount === 1 ? 'question' : 'questions'}:</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {questions.map((q, idx) => {
                    if (!isQuestionAnswered(q.id)) {
                      return (
                        <button
                          key={q.id}
                          onClick={() => {
                            setShowConfirmSubmit(false);
                            handleJumpToQuestion(idx);
                          }}
                          className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-700 rounded-lg text-rose-700 dark:text-rose-300 font-bold hover:underline"
                        >
                          Q{idx + 1}
                        </button>
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            )}

            <div className="flex gap-4 pt-2">
              <button
                ref={confirmReturnBtnRef}
                onClick={closeConfirmSubmitModal}
                className="flex-1 py-3 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-700 focus:ring-4 focus:ring-teal-400"
              >
                Return to Exam
              </button>
              <button
                onClick={handleFinalSubmit}
                disabled={submitting}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm rounded-xl shadow-md transition-all flex items-center justify-center gap-2 focus:ring-4 focus:ring-emerald-300"
              >
                {submitting ? 'Submitting...' : 'Yes, Finalize & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
