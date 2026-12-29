import React, { useEffect, useState, useRef, useCallback } from 'react';
import { api } from '../services/api';
import { StudentResultDetail, StudentSubmissionResultReview } from '../types';
import { MathRenderer } from '../components/MathRenderer';
import { useDialogFocusTrap } from '../accessibility/useDialogFocusTrap';
import {
  Award, CheckCircle2, XCircle, Clock, Calendar, ArrowLeft,
  FileText, Check, ChevronRight, X, Printer, BookOpen, AlertCircle
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const StudentResultsPage: React.FC = () => {
  const [results, setResults] = useState<StudentResultDetail[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedReview, setSelectedReview] = useState<StudentSubmissionResultReview | null>(null);
  const [reviewLoading, setReviewLoading] = useState<boolean>(false);
  const reviewDialogRef = useRef<HTMLDivElement>(null);
  const closeReviewBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    api.getStudentResults()
      .then((data) => setResults(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleCloseReview = useCallback(() => {
    setSelectedReview(null);
  }, []);

  useDialogFocusTrap(
    Boolean(selectedReview),
    reviewDialogRef,
    handleCloseReview,
    closeReviewBtnRef
  );

  const handleOpenReview = async (submissionId: number) => {
    setReviewLoading(true);
    try {
      const reviewData = await api.getSubmissionResult(submissionId);
      setSelectedReview(reviewData);
    } catch (err: any) {
      alert(err.message || 'Unable to load detailed scorecard breakdown.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center" role="status" aria-live="polite">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="font-bold text-slate-600 dark:text-slate-400">Loading your academic results...</p>
      </div>
    );
  }

  // Summary calculations
  const totalExams = results.length;
  const passedExams = results.filter((r) => r.is_passed).length;
  const avgPercentage = totalExams > 0
    ? Math.round(results.reduce((acc, r) => acc + r.percentage, 0) / totalExams)
    : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-3 tracking-tight">
            <Award className="w-7 h-7 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            My Examination Results
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Official academic assessment transcripts, objective evaluations, and performance analytics.
          </p>
        </div>

        <Link
          to="/student/exams"
          className="inline-flex items-center gap-2 text-sm font-bold text-indigo-700 dark:text-indigo-400 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Available Exams
        </Link>
      </div>

      {/* Summary KPI Cards */}
      {totalExams > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div
            tabIndex={0}
            role="region"
            aria-label={`Total Attempts: ${totalExams}.`}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex items-center gap-4 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          >
            <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 flex items-center justify-center font-bold">
              <BookOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <span className="text-xs text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">Total Attempts</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white">{totalExams}</div>
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label={`Passed Assessments: ${passedExams} of ${totalExams}.`}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex items-center gap-4 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          >
            <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <span className="text-xs text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">Passed Assessments</span>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400">{passedExams} of {totalExams}</div>
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label={`Average Score: ${avgPercentage} percent.`}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex items-center gap-4 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          >
            <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold">
              <Award className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <span className="text-xs text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">Average Score</span>
              <div className="text-2xl font-black text-amber-700 dark:text-amber-400">{avgPercentage}%</div>
            </div>
          </div>
        </div>
      )}

      {/* Results List */}
      {results.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-slate-700 dark:text-slate-300 font-medium">
            You haven't submitted any examinations yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {results.map((res) => (
            <div
              key={res.result_id}
              tabIndex={0}
              data-speech-card="true"
              aria-label={`${res.exam_title}. ${res.subject}. Status: ${res.is_passed ? 'Passed' : 'Requires Retake'}. Marks: ${res.marks_obtained} out of ${res.total_marks}. Percentage: ${res.percentage} percent.`}
              className="bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-soft flex flex-col md:flex-row md:items-center md:justify-between gap-6 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                    {res.subject}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border ${
                      res.is_passed
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800'
                        : 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200 border-rose-300 dark:border-rose-800'
                    }`}
                  >
                    {res.is_passed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Passed
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Requires Retake
                      </>
                    )}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {res.exam_title}
                </h2>

                <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 font-medium">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    {new Date(res.submission_time).toLocaleDateString()}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    {new Date(res.submission_time).toLocaleTimeString()}
                  </span>
                  <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    Status: {res.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {/* Score Display Card & Review Action */}
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex items-center gap-5 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <div className="text-center">
                    <div className="text-xl font-black text-slate-900 dark:text-white">
                      {res.marks_obtained} / {res.total_marks}
                    </div>
                    <div className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Marks Awarded
                    </div>
                  </div>

                  <div className="h-8 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

                  <div className="text-center">
                    <div className="text-xl font-black text-indigo-700 dark:text-indigo-300">
                      {res.percentage}%
                    </div>
                    <div className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Percentage
                    </div>
                  </div>

                  <div className="h-8 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

                  <div className="text-center">
                    <div className="text-xl font-black text-amber-700 dark:text-amber-400">
                      {res.grade || 'A'}
                    </div>
                    <div className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Grade
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => handleOpenReview(res.result_id)}
                  disabled={reviewLoading}
                  className="w-full sm:w-auto px-4 py-3 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all focus:ring-4 focus:ring-indigo-300"
                  aria-label={`View detailed scorecard breakdown for ${res.exam_title}`}
                >
                  <FileText className="w-4 h-4" />
                  <span>View Breakdown</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detailed Scorecard Breakdown Modal */}
      {selectedReview && (
        <div
          ref={reviewDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="scorecard-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 border-2 border-slate-200 dark:border-slate-700 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                  {selectedReview.subject}
                </span>
                <h2 id="scorecard-title" className="font-display text-2xl font-black text-slate-900 dark:text-white mt-1">
                  Official Scorecard: {selectedReview.exam_title}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrint}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                  title="Print official transcript"
                  aria-label="Print scorecard transcript"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  ref={closeReviewBtnRef}
                  onClick={handleCloseReview}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white focus:ring-2 focus:ring-indigo-500"
                  aria-label="Close scorecard modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scorecard Performance Overview */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-center">
              <div>
                <span className="text-slate-500 text-xs block font-bold">Total Marks</span>
                <strong className="text-slate-900 dark:text-white text-lg font-black">{selectedReview.marks_obtained} / {selectedReview.total_marks}</strong>
              </div>
              <div>
                <span className="text-slate-500 text-xs block font-bold">Percentage</span>
                <strong className="text-indigo-700 dark:text-indigo-400 text-lg font-black">{selectedReview.percentage}%</strong>
              </div>
              <div>
                <span className="text-slate-500 text-xs block font-bold">Grade</span>
                <strong className="text-amber-500 text-lg font-black">{selectedReview.grade || 'N/A'}</strong>
              </div>
              <div>
                <span className="text-slate-500 text-xs block font-bold">Outcome</span>
                <strong className={`text-lg font-black ${selectedReview.is_passed ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {selectedReview.is_passed ? 'PASSED' : 'RETAKE REQUIRED'}
                </strong>
              </div>
            </div>

            {/* Question by Question Review */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Submitted Answers & Evaluation Breakdown
              </h3>

              <div className="space-y-4">
                {selectedReview.answers.map((ans, idx) => (
                  <div
                    key={ans.question_id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 space-y-3"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                      <span className="font-black text-indigo-700 dark:text-indigo-400 uppercase">
                        Question {idx + 1} [{ans.marks} {ans.marks === 1 ? 'Mark' : 'Marks'}]
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold uppercase tracking-wider text-[10px]">
                          {ans.question_type}
                        </span>
                        {ans.is_evaluated && (
                          <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            (ans.marks_awarded || 0) > 0
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}>
                            Score: {ans.marks_awarded} / {ans.marks}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                      {ans.question_text}
                    </p>

                    {ans.latex_content && (
                      <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl text-center">
                        <MathRenderer latex={ans.latex_content} displayMode={true} />
                      </div>
                    )}

                    {/* Student Submitted Response Display */}
                    <div className="pt-2 text-xs space-y-1">
                      <span className="font-bold text-slate-500 uppercase tracking-wider block">Your Submitted Response:</span>
                      {ans.question_type === 'mcq' ? (
                        <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl font-semibold text-slate-800 dark:text-slate-200">
                          {ans.selected_option_label ? (
                            <span>Selected Option {ans.selected_option_label}: {ans.selected_option_text}</span>
                          ) : (
                            <span className="text-rose-500 italic">No option selected (Unanswered)</span>
                          )}
                        </div>
                      ) : ans.question_type === 'programming' ? (
                        <pre className="p-3 bg-slate-950 text-emerald-400 rounded-xl font-mono text-xs overflow-x-auto">
                          {ans.code_response || 'No code provided'}
                        </pre>
                      ) : (
                        <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl text-slate-800 dark:text-slate-200">
                          {ans.text_response || <span className="text-rose-500 italic">No answer provided</span>}
                        </div>
                      )}
                    </div>

                    {ans.evaluator_comments && (
                      <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl text-xs text-blue-900 dark:text-blue-200">
                        <strong>Faculty Feedback:</strong> {ans.evaluator_comments}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Close Button */}
            <div className="pt-2 flex justify-end">
              <button
                onClick={handleCloseReview}
                className="px-6 py-2.5 bg-slate-900 dark:bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-800"
              >
                Close Scorecard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
