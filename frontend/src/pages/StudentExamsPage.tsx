import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../services/api';
import { Exam } from '../types';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useDialogFocusTrap } from '../accessibility/useDialogFocusTrap';
import { useAuth } from '../contexts/AuthContext';
import {
  BookOpen, Clock, Award, ArrowRight, ShieldCheck, AlertCircle,
  Info, CheckCircle, Flag, Sliders, X, CheckSquare, Sparkles, HelpCircle
} from 'lucide-react';

export const StudentExamsPage: React.FC = () => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<number | null>(null);

  // Instructions modal state
  const [selectedExamForInstructions, setSelectedExamForInstructions] = useState<Exam | null>(null);
  const [hasAcknowledgedInstructions, setHasAcknowledgedInstructions] = useState<boolean>(false);
  const instructionsDialogRef = useRef<HTMLDivElement>(null);
  const instructionsCloseBtnRef = useRef<HTMLButtonElement>(null);

  const navigate = useNavigate();
  const { user } = useAuth();
  const { category, theme, fontSize, announce } = useAccessibility();

  useEffect(() => {
    const fetchExams = async () => {
      try {
        const data = await api.getStudentAvailableExams();
        setExams(data);
      } catch (err: any) {
        setError(err.message || 'Failed to load examinations.');
      } finally {
        setLoading(false);
      }
    };
    fetchExams();
  }, []);

  const openInstructionsModal = (exam: Exam) => {
    setSelectedExamForInstructions(exam);
    setHasAcknowledgedInstructions(false);
    announce(`Examination instructions modal opened for ${exam.title}. Press Escape to close.`, 'polite');
  };

  const closeInstructionsModal = useCallback(() => {
    setSelectedExamForInstructions(null);
    setHasAcknowledgedInstructions(false);
    announce('Examination instructions modal closed.', 'polite');
  }, [announce]);

  useDialogFocusTrap(
    Boolean(selectedExamForInstructions),
    instructionsDialogRef,
    closeInstructionsModal,
    instructionsCloseBtnRef
  );

  const handleStartExam = async (examId: number) => {
    setStartingId(examId);
    try {
      const res = await api.startExam(examId);
      closeInstructionsModal();
      navigate(`/student/exam/${res.submission_id}`);
    } catch (err: any) {
      alert(err.message || 'Unable to start examination.');
    } finally {
      setStartingId(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center" role="status" aria-live="polite">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-slate-600 dark:text-slate-400 font-semibold">Loading available examinations...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-3 tracking-tight">
          <BookOpen className="w-7 h-7 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
          Available Examinations
        </h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300 text-sm">
          Active university examinations published for your enrolled courses, academic year, and semester. Your personalized accessibility profile is automatically applied.
        </p>
        {(user?.academic_year || user?.semester || (user?.enrolled_courses && user.enrolled_courses.length > 0)) && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {user?.academic_year && (
              <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800 font-bold">
                {user.academic_year}{user.semester ? ` • ${user.semester}` : ''}
              </span>
            )}
            {user?.enrolled_courses?.map((c) => (
              <span key={c} className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 font-bold">
                Course: {c}
              </span>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm flex gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Accommodations Applied Banner */}
      <div className="p-5 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
          <div className="text-sm text-indigo-900 dark:text-indigo-200 leading-relaxed">
            <strong>Active Accessibility Settings:</strong> Profile Category: <span className="font-bold uppercase tracking-wider">{category.replace('_', ' ')}</span> (Theme: {theme}, Font Scale: {fontSize}). Interfaces feature keyboard navigation, color-independent instructions, and server-side synchronized timers.
          </div>
        </div>
        <Link
          to="/student/profile"
          className="shrink-0 px-4 py-2 bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold hover:bg-indigo-50 flex items-center gap-1.5 transition-all"
        >
          <Sliders className="w-4 h-4" /> Adjust Profile
        </Link>
      </div>

      {exams.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-slate-500 dark:text-slate-400 font-medium">No published examinations currently available.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {exams.map((exam) => (
            <div
              key={exam.id}
              tabIndex={0}
              data-speech-card="true"
              aria-label={`${exam.title}. ${exam.subject}. Duration: ${exam.duration_minutes} minutes. ${exam.questions_count || 4} questions. Total: ${exam.total_marks} marks.`}
              className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft hover:shadow-elevated transition-all flex flex-col justify-between focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {exam.subject}
                  </span>
                  <div className="flex items-center gap-1 text-xs font-bold text-indigo-700 dark:text-indigo-400">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verified Accessible</span>
                  </div>
                </div>

                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white leading-snug">
                  {exam.title}
                </h2>

                <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2">
                  {exam.description || 'Comprehensive evaluation assessment.'}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                    <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>{exam.duration_minutes} mins</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                    <Award className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>{exam.total_marks} marks</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                    <BookOpen className="w-4 h-4 text-blue-500 shrink-0" />
                    <span>{exam.questions_count || 4} questions</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {exam.attempts_used ?? 0}/{exam.max_attempts ?? 1} used
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-6 mt-4 flex gap-3">
                {exam.can_attempt === false ? (
                  <button
                    disabled
                    className="flex-1 py-3 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400 font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-not-allowed"
                    aria-label={`Attempt limit reached for ${exam.title}`}
                  >
                    <span>
                      Attempt Limit Reached ({exam.attempts_used ?? (exam.max_attempts ?? 1)} / {exam.max_attempts ?? 1})
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={() => openInstructionsModal(exam)}
                    className="flex-1 py-3 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-sm rounded-xl shadow-md transition-all flex items-center justify-center gap-2 focus:ring-4 focus:ring-indigo-300"
                    aria-label={
                      exam.has_in_progress_attempt
                        ? `Resume examination: ${exam.title}`
                        : `View instructions and start examination: ${exam.title}`
                    }
                  >
                    <span>{exam.has_in_progress_attempt ? 'Resume Examination' : 'Start Examination'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Examination Instructions Modal */}
      {selectedExamForInstructions && (
        <div
          ref={instructionsDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-instructions-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 border-2 border-slate-200 dark:border-slate-700 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                  {selectedExamForInstructions.subject}
                </span>
                <h2 id="exam-instructions-title" className="font-display text-2xl font-black text-slate-900 dark:text-white mt-1">
                  Examination Instructions: {selectedExamForInstructions.title}
                </h2>
              </div>
              <button
                ref={instructionsCloseBtnRef}
                onClick={closeInstructionsModal}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white focus:ring-2 focus:ring-indigo-500"
                aria-label="Close instructions modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-center text-xs">
              <div>
                <span className="text-slate-500 block font-medium">Duration</span>
                <strong className="text-slate-900 dark:text-white text-base font-bold">{selectedExamForInstructions.duration_minutes} Minutes</strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">Total Marks</span>
                <strong className="text-slate-900 dark:text-white text-base font-bold">{selectedExamForInstructions.total_marks} Marks</strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">Passing Threshold</span>
                <strong className="text-slate-900 dark:text-white text-base font-bold">
                  {selectedExamForInstructions.pass_grade
                    ? `Grade ${selectedExamForInstructions.pass_grade}`
                    : `${selectedExamForInstructions.passing_marks} Marks`}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">Attempts Allowed</span>
                <strong className="text-slate-900 dark:text-white text-base font-bold">
                  {selectedExamForInstructions.attempts_used ?? 0} / {selectedExamForInstructions.max_attempts ?? 1} Used
                </strong>
              </div>
            </div>

            {/* Color-Independent Status Instructions */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                Color-Independent Question Status Guide
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl border-2 border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shrink-0">✓</span>
                  <div>
                    <strong className="block text-emerald-900 dark:text-emerald-200">Answered Question</strong>
                    <span className="text-emerald-700 dark:text-emerald-400 text-[11px]">Checkmark icon with filled border</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border-2 border-purple-500 bg-purple-50/50 dark:bg-purple-950/30 flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold text-xs shrink-0">⚑</span>
                  <div>
                    <strong className="block text-purple-900 dark:text-purple-200">Flagged for Review</strong>
                    <span className="text-purple-700 dark:text-purple-400 text-[11px]">Flag icon with violet highlight</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg border-2 border-slate-400 text-slate-500 flex items-center justify-center font-bold text-xs shrink-0">○</span>
                  <div>
                    <strong className="block text-slate-900 dark:text-slate-200">Unanswered Question</strong>
                    <span className="text-slate-500 text-[11px]">Circle icon with neutral outline</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Keyboard Shortcuts Table */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-blue-600" />
                Accessible Keyboard Shortcuts
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + N</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Next Question</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + P</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Previous Question</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + A</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Jump to Answer</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">1–9 / A–D</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Select MCQ Option</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + L</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Listen Aloud</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + S</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Instant Auto-Save</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + F</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Flag for Review</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + M</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Questions Map</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + Enter</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Review &amp; Submit</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Alt + K</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Full Shortcuts Guide</span>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center col-span-2">
                  <kbd className="px-2 py-1 bg-white dark:bg-slate-900 border rounded font-mono font-bold shadow-xs">Esc then Tab</kbd>
                  <span className="block mt-1 text-slate-600 dark:text-slate-400 text-[11px]">Exit Code Editor safely</span>
                </div>
              </div>
            </div>

            {/* Auto-Save & Timer Rules */}
            <div className="p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <strong className="block font-bold text-sm">Server-Enforced Timer & Auto-Save Policy:</strong>
              <ul className="list-disc pl-5 space-y-1">
                <li>Your examination timer runs strictly against the university server clock.</li>
                <li>Answers are automatically preserved continuously on option selection and debounced typing.</li>
                <li>If your browser disconnects or refreshes, previous answers are securely recovered upon returning.</li>
                <li>When the countdown timer expires, your responses will be submitted automatically by the backend.</li>
              </ul>
            </div>

            {/* Acknowledgment Checkbox */}
            <label className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                aria-label="I acknowledge examination rules and server-synchronized timer policy"
                checked={hasAcknowledgedInstructions}
                onChange={(e) => setHasAcknowledgedInstructions(e.target.checked)}
                className="mt-1 w-5 h-5 text-indigo-700 rounded border-slate-300 focus:ring-indigo-500"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-semibold">
                I have read and understand the examination rules, keyboard navigation instructions, and server-side timer policy.
              </span>
            </label>

            {/* Action Buttons */}
            <div className="flex gap-4 pt-2">
              <button
                onClick={closeInstructionsModal}
                className="flex-1 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel / Return
              </button>
              <button
                onClick={() => handleStartExam(selectedExamForInstructions.id)}
                disabled={!hasAcknowledgedInstructions || startingId === selectedExamForInstructions.id}
                aria-label="Begin examination, starts timer"
                className="flex-1 py-3 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white font-black text-sm rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 focus:ring-4 focus:ring-indigo-300"
              >
                {startingId === selectedExamForInstructions.id ? (
                  'Launching Environment...'
                ) : (
                  <>
                    <span>Begin Examination (Starts Timer)</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
