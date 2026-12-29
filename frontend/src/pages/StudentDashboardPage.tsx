import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { api } from '../services/api';
import { Exam, StudentResultDetail } from '../types';
import {
  GraduationCap, BookOpen, Award, CheckCircle2, Clock,
  ArrowRight, Sliders, Sparkles
} from 'lucide-react';

export const StudentDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { category, fontSize, theme, readingRuler, ttsEnabled } = useAccessibility();
  const navigate = useNavigate();

  const [availableExams, setAvailableExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<StudentResultDetail[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [examsData, resultsData] = await Promise.all([
          api.getStudentAvailableExams(),
          api.getStudentResults(),
        ]);
        setAvailableExams(examsData);
        setResults(resultsData);
      } catch {
        // Handled gracefully
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const completedCount = results.length;
  const passedCount = results.filter((r) => r.is_passed).length;
  const avgPercentage = results.length > 0
    ? Math.round(results.reduce((acc, r) => acc + r.percentage, 0) / results.length)
    : 0;

  const getCategoryLabel = () => {
    switch (category) {
      case 'blind':
        return 'Blind Accommodation Mode (Screen-Reader & Keyboard Nav)';
      case 'low_vision':
        return 'Low Vision Accommodation Mode (Enlarged Text & Reading Ruler)';
      case 'color_blind':
        return 'Color-Blind Accommodation Mode (Pattern & Symbol Coding)';
      default:
        return 'Standard Visual Mode';
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-20 text-center" role="status" aria-live="polite">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="font-bold text-slate-700 dark:text-slate-300">Loading student assessment workspace...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Student Welcome Header & Active Accommodations Banner */}
      <div className="bg-[#090D16] rounded-2xl p-6 sm:p-8 text-white shadow-elevated border border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold uppercase tracking-wider mb-1">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>Student Assessment Center</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back, {user?.full_name || 'Student'}
            </h1>
            <p className="text-slate-300 text-sm mt-1 max-w-2xl">
              Your examination workspace is automatically calibrated according to your registered accessibility profile.
            </p>
          </div>

          <Link
            to="/student/profile"
            className="px-4 py-2.5 bg-indigo-700 hover:bg-indigo-600 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 self-start md:self-auto focus:ring-2 focus:ring-indigo-400"
          >
            <Sliders className="w-4 h-4" aria-hidden="true" />
            <span>Customize Accommodations</span>
          </Link>
        </div>

        {/* Accommodation Status Chips */}
        <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-bold text-slate-300">Active Accommodations:</span>
          <span className="px-3 py-1 bg-indigo-950 text-indigo-200 rounded-lg font-semibold border border-indigo-800 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
            {getCategoryLabel()}
          </span>
          <span className="px-2.5 py-0.5 bg-white/15 text-slate-100 rounded-lg font-medium">
            Scale: {fontSize}
          </span>
          <span className="px-2.5 py-0.5 bg-white/15 text-slate-100 rounded-lg font-medium">
            Theme: {theme}
          </span>
          {readingRuler && (
            <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-200 rounded-lg border border-amber-500/30 font-semibold">
              Reading Ruler ON
            </span>
          )}
          {ttsEnabled && (
            <span className="px-2.5 py-0.5 bg-cyan-500/20 text-cyan-200 rounded-lg border border-cyan-500/30 font-semibold">
              Text-to-Speech ON
            </span>
          )}
          {user?.academic_year && (
            <span className="px-2.5 py-0.5 bg-indigo-500/25 text-indigo-100 rounded-lg border border-indigo-400/30 font-semibold">
              {user.academic_year}{user.semester ? ` • ${user.semester}` : ''}
            </span>
          )}
          {user?.enrolled_courses && user.enrolled_courses.length > 0 && (
            <span className="px-2.5 py-0.5 bg-emerald-500/25 text-emerald-100 rounded-lg border border-emerald-400/30 font-semibold">
              Courses: {user.enrolled_courses.join(', ')}
            </span>
          )}
        </div>
      </div>

      {/* Overview Stat Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div
          tabIndex={0}
          role="region"
          aria-label={`Available Examinations: ${availableExams.length}. Ready for student attempts.`}
          className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-indigo-600 shadow-soft space-y-1.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
            Available Examinations
          </span>
          <div className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {availableExams.length}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">Ready for student attempts</div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label={`Examinations Completed: ${completedCount}. Submissions evaluated.`}
          className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-slate-500 shadow-soft space-y-1.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Examinations Completed
          </span>
          <div className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {completedCount}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">Submissions evaluated</div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label={`Assessments Passed: ${passedCount} of ${completedCount}. Passing criteria met.`}
          className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-emerald-600 shadow-soft space-y-1.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Assessments Passed
          </span>
          <div className="font-display text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {passedCount}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">Passing criteria met</div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label={`Average Score: ${avgPercentage} percent. Cumulative academic standing.`}
          className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-amber-600 shadow-soft space-y-1.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            Average Score
          </span>
          <div className="font-display text-3xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
            {avgPercentage}%
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">Cumulative academic standing</div>
        </div>
      </div>

      {/* Available Examinations Ready to Attempt */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-soft space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              <span>Available Examinations</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Select an examination to launch with your personalized accommodations.
            </p>
          </div>

          <Link
            to="/student/exams"
            className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1 focus:ring-2 focus:ring-indigo-500 rounded"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        {availableExams.length === 0 ? (
          <div className="p-8 text-center text-slate-600 dark:text-slate-400 text-sm bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-700">
            No published examinations currently scheduled. Check back soon.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableExams.slice(0, 4).map((exam) => (
              <div
                key={exam.id}
                tabIndex={0}
                data-speech-card="true"
                aria-label={`${exam.title}. ${exam.subject}. Duration: ${exam.duration_minutes} minutes. Total: ${exam.total_marks} Marks.`}
                className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 transition-all flex flex-col justify-between gap-4 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-indigo-800 dark:text-indigo-200 bg-indigo-100 dark:bg-indigo-950 px-2.5 py-0.5 rounded-md">
                      {exam.subject}
                    </span>
                    <span className="text-xs text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {exam.duration_minutes} mins
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {exam.title}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {exam.description || 'Comprehensive university evaluation examination.'}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Total: {exam.total_marks} Marks
                  </span>

                  <button
                    onClick={async () => {
                      try {
                        const sub = await api.startExam(exam.id);
                        navigate(`/student/exam/${sub.submission_id}`);
                      } catch (err: any) {
                        alert(err.message || 'Unable to start examination');
                      }
                    }}
                    className="px-4 py-2 bg-indigo-700 hover:bg-indigo-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 focus:ring-4 focus:ring-indigo-300"
                    aria-label={`Start Examination: ${exam.title}`}
                  >
                    <span>Start Exam</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Submissions & Transcripts */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-soft space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              <span>Recent Academic Performance</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Verified evaluation transcripts and marks breakdown.
            </p>
          </div>

          <Link
            to="/student/results"
            className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1 focus:ring-2 focus:ring-indigo-500 rounded"
          >
            <span>Full Transcript</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        {results.length === 0 ? (
          <div className="p-8 text-center text-slate-600 dark:text-slate-400 text-sm bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-700">
            No examinations submitted yet. Start an available examination above to generate results.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {results.slice(0, 3).map((res) => (
              <div key={res.result_id} className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">{res.subject}</span>
                    <span
                      className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                        res.is_passed
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                      }`}
                    >
                      {res.is_passed ? 'Passed' : 'Retake Required'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {res.exam_title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Submitted: {new Date(res.submission_time).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-4 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
                  <div className="text-center">
                    <div className="text-lg font-black text-slate-900 dark:text-white">
                      {res.marks_obtained}/{res.total_marks}
                    </div>
                    <div className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400">Marks</div>
                  </div>
                  <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                  <div className="text-center">
                    <div className="text-lg font-black text-indigo-700 dark:text-indigo-300">
                      {res.percentage}%
                    </div>
                    <div className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400">Score</div>
                  </div>
                  <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                  <div className="text-center">
                    <div className="text-lg font-black text-amber-700 dark:text-amber-400">
                      {res.grade || 'A'}
                    </div>
                    <div className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400">Grade</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
