import React, { useEffect, useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { AccessibilityIssue, AISuggestion, Exam } from '../types';
import {
  ShieldCheck, AlertTriangle, AlertCircle, CheckCircle2,
  Sparkles, RefreshCw, Download, Check, X, Edit3, ArrowLeft,
  Send, Eye, Filter, Search, CheckSquare, HelpCircle
} from 'lucide-react';

export const FacultyAccessibilityReviewPage: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();

  const [exam, setExam] = useState<Exam | null>(null);
  const [issues, setIssues] = useState<AccessibilityIssue[]>([]);
  const [categoryScores, setCategoryScores] = useState<Record<string, number>>({});
  const [validationHistory, setValidationHistory] = useState<Array<{
    id: number;
    run_at: string | null;
    overall_score: number;
    passed_checks: number;
    failed_checks: number;
    critical_issues: number;
    high_issues: number;
  }>>([]);
  const [passedChecks, setPassedChecks] = useState<number>(0);
  const [failedChecks, setFailedChecks] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [revalidating, setRevalidating] = useState<boolean>(false);
  const [remediating, setRemediating] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);

  // Filters & Search
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unresolved' | 'resolved' | 'manual'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // AI Suggestions per issue ID
  const [aiSuggestions, setAiSuggestions] = useState<Record<number, AISuggestion>>({});
  const [generatingAi, setGeneratingAi] = useState<Record<number, boolean>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editedText, setEditedText] = useState<string>('');

  const loadData = async () => {
    if (!examId) return;
    try {
      const examData = await api.getExam(parseInt(examId));
      setExam(examData);
      const issuesData = await api.getExamIssues(parseInt(examId));
      setIssues(issuesData);
      const report = await api.getAccessibilityReport(parseInt(examId));
      setCategoryScores(report?.category_scores || {});
      setValidationHistory(Array.isArray(report?.validation_history) ? report.validation_history : []);
      setPassedChecks(report?.passed_checks || 0);
      setFailedChecks(report?.failed_checks || issuesData.length);
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [examId]);

  const handleRevalidate = async () => {
    if (!examId) return;
    setRevalidating(true);
    try {
      const res = await api.validateExam(parseInt(examId));
      setExam((prev) => (prev ? { ...prev, accessibility_score: res.overall_score } : null));
      setIssues(res.issues);
      setCategoryScores(res.category_scores);
      setPassedChecks(res.passed_checks);
      setFailedChecks(res.failed_checks);
    } catch (err: any) {
      alert(err.message || 'Validation failed');
    } finally {
      setRevalidating(false);
    }
  };

  const handleApplyRemediation = async () => {
    if (!examId) return;
    setRemediating(true);
    try {
      const res = await api.remediateExam(parseInt(examId));
      await loadData();
      const updatedScore = res?.score_after ?? res?.new_score ?? exam?.accessibility_score ?? 0;
      alert(`Remediation applied successfully! New accessibility score: ${updatedScore}%.`);
    } catch (err: any) {
      alert(err.message || 'Remediation failed');
    } finally {
      setRemediating(false);
    }
  };

  const handleGenerateAI = async (issueId: number) => {
    setGeneratingAi((prev) => ({ ...prev, [issueId]: true }));
    try {
      const sugg = await api.generateAISuggestion(issueId);
      setAiSuggestions((prev) => ({ ...prev, [issueId]: sugg }));
    } catch (err: any) {
      alert(err.message || 'AI Assistant unavailable');
    } finally {
      setGeneratingAi((prev) => ({ ...prev, [issueId]: false }));
    }
  };

  const handleDecideAI = async (
    issueId: number,
    suggestionId: number,
    decision: 'accepted' | 'edited' | 'rejected',
    content?: string
  ) => {
    try {
      const updatedSugg = await api.decideAISuggestion(suggestionId, decision, content);
      setAiSuggestions((prev) => ({ ...prev, [issueId]: updatedSugg }));
      setEditingId(null);
      await handleRevalidate();
    } catch (err: any) {
      alert(err.message || 'Failed to apply decision');
    }
  };

  const handleManualResolve = async (issueId: number) => {
    try {
      await api.resolveIssue(issueId, 'resolved');
      await handleRevalidate();
    } catch (err: any) {
      alert(err.message || 'Could not resolve issue');
    }
  };

  const handlePublish = async () => {
    if (!examId) return;
    setPublishing(true);
    try {
      await api.publishExam(parseInt(examId));
      alert('Examination successfully published! Students can now attempt it.');
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Publishing blocked: Unresolved critical issues.');
    } finally {
      setPublishing(false);
    }
  };

  // Severity Counts across all issues
  const unresolvedIssues = issues.filter((i) => i.status === 'unresolved');
  const criticalCount = unresolvedIssues.filter((i) => i.severity === 'critical').length;
  const highCount = unresolvedIssues.filter((i) => i.severity === 'high').length;
  const mediumCount = unresolvedIssues.filter((i) => i.severity === 'medium').length;
  const lowCount = unresolvedIssues.filter((i) => i.severity === 'low').length;
  const manualReviewCount = issues.filter((i) => i.requires_manual_review).length;

  // Filtered Issues Pipeline
  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      // Severity Filter
      if (severityFilter !== 'all' && issue.severity !== severityFilter) {
        return false;
      }
      // Category Filter
      if (categoryFilter !== 'all' && issue.category !== categoryFilter) {
        return false;
      }
      // Status Filter
      if (statusFilter === 'unresolved' && issue.status !== 'unresolved') return false;
      if (statusFilter === 'resolved' && issue.status !== 'resolved') return false;
      if (statusFilter === 'manual' && !issue.requires_manual_review) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchDesc = issue.description?.toLowerCase().includes(q);
        const matchCode = issue.issue_code?.toLowerCase().includes(q);
        const matchFix = issue.suggested_correction?.toLowerCase().includes(q);
        const matchCat = issue.category?.toLowerCase().includes(q);
        if (!matchDesc && !matchCode && !matchFix && !matchCat) return false;
      }

      return true;
    });
  }, [issues, severityFilter, categoryFilter, statusFilter, searchQuery]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-24 text-center" role="status" aria-live="polite">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="font-bold text-slate-700 dark:text-slate-300">Auditing accessibility compliance...</p>
      </div>
    );
  }

  const score = exam?.accessibility_score || 0;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Top Header & Navigation */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <Link
            to="/faculty/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 mb-2 focus:ring-2 focus:ring-indigo-500 rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Back to Faculty Dashboard
          </Link>
          <h1 className="font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            Accessibility Audit & Remediation
          </h1>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            <strong>{exam?.title}</strong> &bull; {exam?.subject}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleApplyRemediation}
            disabled={remediating}
            className="px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black rounded-xl shadow-md transition-all flex items-center gap-2 focus:ring-4 focus:ring-indigo-300 disabled:opacity-50"
            title="Automatically dual-code visual questions, add descriptive alt text, and tag formulas"
          >
            <Sparkles className={`w-4 h-4 ${remediating ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{remediating ? 'Remediating...' : 'Apply Verified Remediation'}</span>
          </button>

          <button
            onClick={handleRevalidate}
            disabled={revalidating}
            className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 text-slate-900 dark:text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-2 focus:ring-4 focus:ring-indigo-400"
          >
            <RefreshCw className={`w-4 h-4 ${revalidating ? 'animate-spin text-indigo-600' : ''}`} aria-hidden="true" />
            <span>Re-validate Paper</span>
          </button>

          {examId && (
            <Link
              to={`/faculty/exams/${examId}/preview`}
              className="px-4 py-2.5 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100 text-xs font-bold rounded-xl shadow-sm flex items-center gap-2 focus:ring-4 focus:ring-indigo-300"
              title="Preview Student Visual Accommodations"
            >
              <Eye className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Simulated Preview</span>
            </Link>
          )}

          {examId && (
            <a
              href={typeof api.getDownloadReportUrl === 'function' ? api.getDownloadReportUrl(parseInt(examId)) : `#`}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 bg-obsidian hover:bg-slate-800 text-indigo-300 text-xs font-bold rounded-xl border border-indigo-500/70 shadow-sm flex items-center gap-2 focus:ring-4 focus:ring-indigo-400"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download PDF Audit Report</span>
            </a>
          )}

          <button
            onClick={handlePublish}
            disabled={publishing || criticalCount > 0}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-40 focus:ring-4 focus:ring-emerald-300"
            title={criticalCount > 0 ? 'Resolve critical barriers before publishing' : 'Publish examination'}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{exam?.status === 'published' ? 'Published' : 'Publish Examination'}</span>
          </button>
        </div>
      </div>

      {/* Critical Blocker Alert */}
      {criticalCount > 0 && (
        <div role="alert" className="p-4 bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-400 dark:border-rose-800 rounded-2xl flex items-center gap-3 text-rose-900 dark:text-rose-200 text-sm font-semibold">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />
          <span>
            <strong>Publication Blocked:</strong> {criticalCount} Critical accessibility barrier(s) detected. Blind and low-vision students will encounter severe blockers unless these issues are resolved.
          </span>
        </div>
      )}

      {/* Score Overview & Category Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Overall Score Card */}
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Examora WCAG 2.2 Score
              </span>
              <span className={`text-xs font-black uppercase px-2.5 py-1 rounded-full border ${
                score >= 90
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : score >= 80
                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-200'
                  : 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200'
              }`}>
                {score >= 90 ? 'WCAG AA Exceeded' : score >= 80 ? 'Compliant' : 'Remediation Required'}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-6xl font-black text-slate-900 dark:text-white">{score}%</span>
            </div>

            {/* Checks Passed / Failed Summary Chips */}
            <div className="mt-4 flex items-center gap-3 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" aria-hidden="true" /> {passedChecks} Checks Passed
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-800 flex items-center gap-1">
                <X className="w-3.5 h-3.5" aria-hidden="true" /> {failedChecks} Detections
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-6 border-t border-slate-200 dark:border-slate-700 text-center">
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900">
              <div className="text-lg font-black text-rose-700 dark:text-rose-300">{criticalCount}</div>
              <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300 uppercase">Critical</div>
            </div>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
              <div className="text-lg font-black text-amber-700 dark:text-amber-300">{highCount}</div>
              <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">High</div>
            </div>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900">
              <div className="text-lg font-black text-blue-700 dark:text-blue-300">{mediumCount}</div>
              <div className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase">Medium</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700/50 border border-slate-300 dark:border-slate-600">
              <div className="text-lg font-black text-slate-800 dark:text-slate-200">{lowCount}</div>
              <div className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase">Low</div>
            </div>
          </div>
        </div>

        {/* Category Breakdown Matrix */}
        <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center justify-between">
            <span>Category Compliance Breakdown</span>
            <span className="text-xs text-slate-600 dark:text-slate-400 font-semibold">{Object.keys(categoryScores).length} Categories Audited</span>
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {Object.entries(categoryScores).map(([cat, cScore]) => (
              <div key={cat} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 capitalize">
                  {cat.replace('_', ' ')}
                </div>
                <div className="text-xl font-black text-slate-900 dark:text-white">
                  {cScore}%
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      cScore >= 90 ? 'bg-emerald-500' : cScore >= 80 ? 'bg-indigo-600' : cScore >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${cScore}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Scoring Methodology & Mandatory Legal Non-Certification Disclaimer */}
      <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
          <div className="font-extrabold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
            <span>Deterministic Scoring Algorithm:</span>
            <span className="font-mono text-indigo-700 dark:text-indigo-400">Weighted Category Score - 0.4 * Severity Penalties</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Critical (-12), High (-6), Medium (-2.5), Low (-1)
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          <strong>Mandatory WCAG Disclosure:</strong> The Examora Accessibility Score is an automated and AI-assisted educational evaluation tool designed to assist faculty remediation. It does not constitute an official third-party WCAG certification. Accessible delivery must be corroborated through manual verification with native assistive technologies (NVDA, JAWS, VoiceOver) and human student evaluations.
        </p>
      </div>

      {/* Validation History & Issue Progression */}
      {validationHistory.length > 0 && (
        <section
          aria-labelledby="validation-history-heading"
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 id="validation-history-heading" className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Validation Progression & Resolved vs. Unresolved History
            </h2>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {validationHistory.length} Audit Run(s)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {validationHistory.slice(-4).map((run, idx) => (
              <div
                key={run.id || idx}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                  <span>Run #{validationHistory.indexOf(run) + 1}</span>
                  <span className="text-indigo-700 dark:text-indigo-300 font-black">{run.overall_score}%</span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Passed: <strong>{run.passed_checks}</strong> &bull; Issues: <strong>{run.failed_checks}</strong>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Critical: {run.critical_issues} &bull; High: {run.high_issues}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Issues Remediation Section with Advanced Multi-Attribute Filters */}
      <section className="space-y-4" aria-labelledby="remediation-heading">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 id="remediation-heading" className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>Detected Accessibility Barriers</span>
              <span className="text-sm font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                {filteredIssues.length} of {issues.length}
              </span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Filter by severity, category, or review status. AI-assisted suggestions remain subject to faculty verification.
            </p>
          </div>

          {/* Search Box */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search issues, rules..."
              aria-label="Filter issues by text"
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-4 text-xs font-bold">
          {/* Severity Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter by issue severity">
            <span className="text-slate-700 dark:text-slate-300 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" /> Severity:
            </span>
            {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                aria-pressed={severityFilter === sev}
                className={`px-3 py-1.5 rounded-lg border uppercase tracking-wider text-[11px] font-bold ${
                  severityFilter === sev
                    ? 'bg-obsidian text-white dark:bg-indigo-600 dark:text-white border-transparent shadow-sm'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" aria-hidden="true" />

          {/* Category Dropdown Filter */}
          <div className="flex items-center gap-2">
            <label htmlFor="filter-category-select" className="text-slate-700 dark:text-slate-300">
              Category:
            </label>
            <select
              id="filter-category-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Categories</option>
              <option value="images">Images & Diagrams</option>
              <option value="mathematics">Mathematics (KaTeX)</option>
              <option value="tables">Tables & Grids</option>
              <option value="color_contrast">Color & Contrast</option>
              <option value="headings">Headings & Structure</option>
              <option value="keyboard">Keyboard & Choices</option>
              <option value="links">Hyperlinks</option>
              <option value="text_readability">Text Readability</option>
            </select>
          </div>

          <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" aria-hidden="true" />

          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter by review status">
            <span className="text-slate-700 dark:text-slate-300 mr-1">Status:</span>
            {[
              { id: 'all', label: 'All' },
              { id: 'unresolved', label: `Unresolved (${unresolvedIssues.length})` },
              { id: 'resolved', label: 'Resolved' },
              { id: 'manual', label: `Requires Review (${manualReviewCount})` },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setStatusFilter(st.id as any)}
                aria-pressed={statusFilter === st.id}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold ${
                  statusFilter === st.id
                    ? 'bg-indigo-700 text-white border-indigo-700 shadow-sm'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Issues List */}
        {filteredIssues.length === 0 ? (
          <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" aria-hidden="true" />
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              No Issues Match Selected Filters
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Clear search or reset filters to display examination barrier records.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredIssues.map((issue) => {
              const sugg = aiSuggestions[issue.id];
              const isGen = generatingAi[issue.id];

              return (
                <div
                  key={issue.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-6 border shadow-soft space-y-4 ${
                    issue.status === 'resolved'
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/20'
                      : issue.severity === 'critical'
                      ? 'border-rose-300 dark:border-rose-900/60'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Redundant Color + Icon Severity Badge */}
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border ${
                          issue.severity === 'critical'
                            ? 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-800'
                            : issue.severity === 'high'
                            ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800'
                            : issue.severity === 'medium'
                            ? 'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-800'
                            : 'bg-slate-100 text-slate-900 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {issue.severity === 'critical' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-700 dark:text-rose-300" aria-hidden="true" />
                        ) : issue.severity === 'high' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                        ) : (
                          <HelpCircle className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" aria-hidden="true" />
                        )}
                        <span>{issue.severity} Severity</span>
                      </span>

                      {/* Location Badge */}
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        {issue.category.replace('_', ' ').toUpperCase()} &bull; Q{issue.page_or_q_number || '1'}
                      </span>

                      {/* Detection Method Indicator */}
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                        {issue.detection_method === 'rule_based' ? 'Rule-Based Engine' : 'AI Analysis'}
                      </span>

                      {/* Manual Review Required Badge */}
                      {issue.requires_manual_review && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800 flex items-center gap-1">
                          <CheckSquare className="w-3 h-3" aria-hidden="true" /> Requires Manual Review
                        </span>
                      )}

                      {/* Resolution Status */}
                      {issue.status === 'resolved' && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                          <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" /> Faculty Verified / Resolved
                        </span>
                      )}
                    </div>

                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {issue.wcag_guideline || 'WCAG 2.2 AA'}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                    {issue.description}
                  </p>

                  {issue.suggested_correction && (
                    <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 leading-normal">
                      <strong className="text-slate-900 dark:text-white font-bold">Recommended Correction:</strong> {issue.suggested_correction}
                    </div>
                  )}

                  {/* AI Suggestion Box */}
                  {sugg && (
                    <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                          <Sparkles className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                          <span>AI Assistant Generated Suggestion</span>
                          {sugg.is_demo_generation && (
                            <span className="text-[10px] bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300 font-semibold">
                              Demo Simulator
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-mono font-bold text-indigo-800 dark:text-indigo-300">
                          Confidence: {Math.round(sugg.confidence_score * 100)}%
                        </span>
                      </div>

                      {editingId === sugg.id ? (
                        <textarea
                          rows={3}
                          value={editedText}
                          onChange={(e) => setEditedText(e.target.value)}
                          className="w-full p-3 rounded-xl border border-indigo-400 text-xs text-slate-900 dark:text-white bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      ) : (
                        <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-200 dark:border-indigo-900 text-xs text-slate-900 dark:text-slate-100 font-medium leading-relaxed">
                          {sugg.suggested_content}
                        </div>
                      )}

                      {sugg.rationale && (
                        <div className="text-[11px] text-slate-700 dark:text-slate-300 italic">
                          <strong>Rationale:</strong> {sugg.rationale}
                        </div>
                      )}

                      {/* Decision buttons */}
                      {sugg.faculty_decision === 'pending' && (
                        <div className="flex items-center gap-2 pt-1 flex-wrap">
                          {editingId === sugg.id ? (
                            <button
                              onClick={() => handleDecideAI(issue.id, sugg.id, 'edited', editedText)}
                              className="px-3.5 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm focus:ring-2 focus:ring-indigo-400"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" /> Apply Edited Content
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => handleDecideAI(issue.id, sugg.id, 'accepted')}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm focus:ring-2 focus:ring-emerald-400"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" /> Accept Suggestion
                              </button>
                              <button
                                onClick={() => {
                                  setEditingId(sugg.id);
                                  setEditedText(sugg.suggested_content);
                                }}
                                className="px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-900 dark:text-white rounded-lg text-xs font-bold flex items-center gap-1 focus:ring-2 focus:ring-slate-400"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" /> Edit Suggestion
                              </button>
                              <button
                                onClick={() => handleDecideAI(issue.id, sugg.id, 'rejected')}
                                className="px-3.5 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-lg text-xs font-bold flex items-center gap-1 focus:ring-2 focus:ring-rose-400"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" /> Reject
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions Bar */}
                  <div className="flex items-center justify-between pt-2">
                    {!sugg && issue.status !== 'resolved' && (
                      <button
                        onClick={() => handleGenerateAI(issue.id)}
                        disabled={isGen}
                        className="px-4 py-2 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-800 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-800 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm focus:ring-2 focus:ring-indigo-400 disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                        <span>{isGen ? 'Generating AI Fix...' : 'Generate AI Suggestion'}</span>
                      </button>
                    )}

                    {issue.status !== 'resolved' && (
                      <button
                        onClick={() => handleManualResolve(issue.id)}
                        className="text-xs font-bold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white underline ml-auto focus:ring-2 focus:ring-indigo-500 rounded"
                      >
                        Mark as Faculty Verified / Resolved
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
