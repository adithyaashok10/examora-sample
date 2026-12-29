import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { ExamSubmissionsOverview, FacultySubmissionSummary, StudentSubmissionResultReview } from '../types';
import { MathRenderer } from '../components/MathRenderer';
import { useDialogFocusTrap } from '../accessibility/useDialogFocusTrap';
import {
  ArrowLeft, Users, CheckCircle2, Award, FileText,
  Clock, Search, Edit3, Check, X, ShieldCheck, ChevronRight, Volume2
} from 'lucide-react';
import { speechService } from '../accessibility/speechService';

export const FacultySubmissionsPage: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();

  const [overview, setOverview] = useState<ExamSubmissionsOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'submitted' | 'evaluated' | 'in_progress'>('all');

  // Active Submission Modal for Detailed Review & Grading
  const [selectedSubId, setSelectedSubId] = useState<number | null>(null);
  const [submissionDetail, setSubmissionDetail] = useState<StudentSubmissionResultReview | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [gradesMap, setGradesMap] = useState<Record<number, { marks: number; comments: string }>>({});
  const [facultyFeedback, setFacultyFeedback] = useState<string>('');
  const [savingGrades, setSavingGrades] = useState<boolean>(false);
  const subDialogRef = useRef<HTMLDivElement>(null);
  const subCloseBtnRef = useRef<HTMLButtonElement>(null);
  const closeSubmissionModal = useCallback(() => {
    setSelectedSubId(null);
    setSubmissionDetail(null);
  }, []);
  useDialogFocusTrap(Boolean(selectedSubId), subDialogRef, closeSubmissionModal, subCloseBtnRef);

  const fetchSubmissions = async () => {
    if (!examId) return;
    try {
      const data = await api.getExamSubmissions(parseInt(examId));
      setOverview(data);
    } catch (err: any) {
      alert(err.message || 'Failed to load examination submissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [examId]);

  const handleOpenDetail = async (subId: number) => {
    if (!examId) return;
    setSelectedSubId(subId);
    setLoadingDetail(true);
    try {
      const detail = await api.getExamSubmissionDetail(parseInt(examId), subId);
      setSubmissionDetail(detail);

      // Prepopulate grades map
      const gMap: Record<number, { marks: number; comments: string }> = {};
      detail.answers.forEach((ans) => {
        gMap[ans.question_id] = {
          marks: (ans.marks_awarded !== null && ans.marks_awarded !== undefined) ? ans.marks_awarded : 0,
          comments: ans.evaluator_comments || ''
        };
      });
      setGradesMap(gMap);
    } catch (err: any) {
      alert(err.message || 'Failed to load submission details.');
      setSelectedSubId(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveGrades = async () => {
    if (!selectedSubId || !submissionDetail) return;
    setSavingGrades(true);
    try {
      const gradesPayload = Object.entries(gradesMap).map(([qId, val]) => ({
        question_id: parseInt(qId),
        marks_awarded: val.marks,
        evaluator_comments: val.comments
      }));

      await api.gradeSubmission(selectedSubId, gradesPayload, facultyFeedback);
      alert('Examination evaluation saved and scorecard published successfully!');
      setSelectedSubId(null);
      setSubmissionDetail(null);
      await fetchSubmissions();
    } catch (err: any) {
      alert(err.message || 'Failed to submit grades.');
    } finally {
      setSavingGrades(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="font-bold text-slate-600 dark:text-slate-400">Loading Student Submissions...</p>
      </div>
    );
  }

  const submissions = overview?.submissions || [];
  const filteredSubmissions = submissions.filter((s) => {
    const matchesSearch =
      s.student_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.student_email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      filterStatus === 'all' || s.status.toLowerCase().includes(filterStatus);
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Top Header */}
      <div>
        <Link
          to="/faculty/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-700 dark:hover:text-indigo-400 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Faculty Dashboard
        </Link>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
              <Users className="w-8 h-8 text-indigo-700 dark:text-indigo-400" />
              Examination Submissions & Grading
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {overview?.exam_title} &bull; {overview?.subject} &bull; Total Marks: {overview?.total_marks}
            </p>
          </div>

          <Link
            to={`/faculty/exams/${examId}/preview`}
            className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 text-slate-800 dark:text-white text-xs font-bold rounded-xl shadow-sm self-start md:self-auto"
          >
            Student Experience Preview
          </Link>
        </div>
      </div>

      {/* Analytics Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Submissions</span>
          <div className="text-3xl font-black text-slate-900 dark:text-white">{overview?.total_submissions}</div>
          <div className="text-xs text-slate-500">Recorded student sessions</div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Evaluated Records</span>
          <div className="text-3xl font-black text-emerald-600">{overview?.evaluated_submissions}</div>
          <div className="text-xs text-slate-500">Graded and published</div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Class Average</span>
          <div className="text-3xl font-black text-indigo-700 dark:text-indigo-400">{overview?.average_score} Marks</div>
          <div className="text-xs text-slate-500">
            {overview && overview.total_marks > 0
              ? `${Math.round((overview.average_score / overview.total_marks) * 100)}% overall performance`
              : 'N/A'}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Total Marks</span>
          <div className="text-3xl font-black text-amber-600">{overview?.total_marks}</div>
          <div className="text-xs text-slate-500">Maximum assessment score</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search by student name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">Status:</span>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="p-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value="all">All Submissions</option>
              <option value="submitted">Submitted</option>
              <option value="evaluated">Evaluated</option>
              <option value="in_progress">In Progress</option>
            </select>
          </div>
        </div>

        {/* Submissions Table */}
        {filteredSubmissions.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs font-medium">
            No submissions found matching criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs" role="table">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-6 py-3.5">Student</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Score / Marks</th>
                  <th className="px-6 py-3.5">Grade</th>
                  <th className="px-6 py-3.5">Submission Time</th>
                  <th className="px-6 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-medium">
                {filteredSubmissions.map((sub) => (
                  <tr key={sub.submission_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 dark:text-white">{sub.student_name}</div>
                      <div className="text-[11px] text-slate-400">{sub.student_email}</div>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          sub.status === 'evaluated'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : sub.status === 'submitted'
                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {sub.status.replace('_', ' ')}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      {sub.total_score !== null ? (
                        <div className="font-black text-slate-900 dark:text-white">
                          {sub.total_score} / {sub.total_marks}
                          <span className="text-slate-400 font-medium text-[11px] ml-1.5">
                            ({sub.percentage}%)
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Pending evaluation</span>
                      )}
                    </td>

                    <td className="px-6 py-4">
                      {sub.grade ? (
                        <span
                          className={`font-black px-2 py-0.5 rounded text-xs ${
                            sub.is_passed ? 'bg-emerald-50 text-emerald-700 font-bold' : 'bg-rose-50 text-rose-700 font-bold'
                          }`}
                        >
                          Grade {sub.grade} {sub.is_passed ? '(Pass)' : '(Fail)'}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-slate-500 text-[11px]">
                      {sub.submitted_at
                        ? new Date(sub.submitted_at).toLocaleString()
                        : 'In progress'}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => handleOpenDetail(sub.submission_id)}
                        className="px-3.5 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-bold border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1 shadow-sm"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Review & Grade</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detailed Grading Modal */}
      {selectedSubId && (
        <div
          ref={subDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="submission-evaluation-modal-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 id="submission-evaluation-modal-title" className="text-xl font-black text-slate-900 dark:text-white">
                  Student Submission Evaluation
                </h2>
                <p className="text-xs text-slate-500">
                  {submissionDetail?.exam_title} &bull; Submission ID #{selectedSubId}
                </p>
              </div>
              <button
                ref={subCloseBtnRef}
                type="button"
                aria-label="Close submission evaluation modal"
                onClick={closeSubmissionModal}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-12 text-center text-xs font-bold text-slate-500">
                Loading student responses...
              </div>
            ) : (
              <div className="space-y-6">
                {/* Questions and Student Responses */}
                <div className="space-y-6">
                  {submissionDetail?.answers.map((ans) => {
                    const currentGrade = gradesMap[ans.question_id] || { marks: 0, comments: '' };

                    return (
                      <div
                        key={ans.question_id}
                        className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2.5 py-1 bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 font-black text-xs rounded-lg uppercase">
                            Q{ans.question_number} &bull; {ans.question_type} ({ans.marks} Marks)
                          </span>
                          <span className="text-xs font-semibold text-slate-500">
                            Evaluated: {ans.is_evaluated ? 'Yes' : 'Pending'}
                          </span>
                        </div>

                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {ans.question_text}
                        </div>

                        {ans.latex_content && (
                          <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border text-xs">
                            <MathRenderer latex={ans.latex_content} />
                          </div>
                        )}

                        {/* Student Response Display */}
                        <div className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                              Student Response:
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const ansText =
                                  ans.question_type === 'mcq'
                                    ? ans.selected_option_text
                                      ? `Option ${ans.selected_option_label}: ${ans.selected_option_text}`
                                      : 'Not answered'
                                    : ans.question_type === 'programming'
                                    ? ans.code_response || 'No code submitted'
                                    : ans.text_response || 'No written answer submitted';
                                speechService.speak(
                                  `Student response for Question ${ans.question_number}: ${ansText}`,
                                  { priority: 'high', interrupt: true }
                                );
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline"
                            >
                              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Read Answer Aloud
                            </button>
                          </div>
                          {ans.question_type === 'mcq' ? (
                            <div className="text-xs font-black text-indigo-700 dark:text-indigo-400">
                              Selected: Option {ans.selected_option_label} - {ans.selected_option_text || '(Not Answered)'}
                            </div>
                          ) : ans.question_type === 'programming' ? (
                            <pre className="p-2.5 bg-slate-900 text-emerald-400 rounded-lg font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                              {ans.code_response || '// No code submitted'}
                            </pre>
                          ) : (
                            <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                              {ans.text_response || '(No written answer submitted)'}
                            </div>
                          )}
                        </div>

                        {/* Marks & Comments Form */}
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                              Marks Awarded (Max {ans.marks}):
                            </label>
                            <input
                              type="number"
                              min="0"
                              max={ans.marks}
                              step="0.5"
                              value={currentGrade.marks}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setGradesMap((prev) => ({
                                  ...prev,
                                  [ans.question_id]: {
                                    ...prev[ans.question_id],
                                    marks: Math.min(ans.marks, Math.max(0, val))
                                  }
                                }));
                              }}
                              className="w-20 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-black text-center"
                            />
                          </div>

                          <div className="flex-1">
                            <input
                              type="text"
                              placeholder="Feedback / evaluator comments for question..."
                              value={currentGrade.comments}
                              onChange={(e) => {
                                setGradesMap((prev) => ({
                                  ...prev,
                                  [ans.question_id]: {
                                    ...prev[ans.question_id],
                                    comments: e.target.value
                                  }
                                }));
                              }}
                              className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Overall Faculty Feedback */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    Overall Evaluator Summary Feedback:
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Provide constructive feedback for the student's overall performance..."
                    value={facultyFeedback}
                    onChange={(e) => setFacultyFeedback(e.target.value)}
                    className="w-full p-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                {/* Submit Action */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    onClick={() => {
                      setSelectedSubId(null);
                      setSubmissionDetail(null);
                    }}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveGrades}
                    disabled={savingGrades}
                    className="px-6 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-extrabold shadow-md flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingGrades ? 'Saving Evaluation...' : 'Save & Publish Evaluation'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
