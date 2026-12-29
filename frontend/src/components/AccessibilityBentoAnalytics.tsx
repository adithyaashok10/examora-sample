import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Exam } from '../types';
import {
  ShieldCheck,
  Image as ImageIcon,
  Sigma,
  Table2,
  BookOpen,
  Contrast,
  Keyboard,
  Wrench,
  GraduationCap,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';

export interface AccessibilityAnalyticsSummary {
  total_exams: number;
  validated_exams: number;
  published_exams: number;
  average_accessibility_score: number;
  total_issues: number;
  resolved_issues: number;
  unresolved_issues: number;
  category_averages: Record<string, number>;
  top_issue_codes: Array<{
    issue_code: string;
    category: string;
    severity: string;
    total: number;
    unresolved: number;
    resolved: number;
  }>;
  exam_performance: Array<{
    exam_id: number;
    title: string;
    subject: string;
    status: string;
    accessibility_score: number;
    submission_count: number;
    evaluated_count: number;
    pass_rate_pct: number | null;
    average_score_pct: number | null;
  }>;
}

type AccommodationLens = 'all' | 'blind' | 'low_vision' | 'color_blind';

const LENS_CATEGORIES: Record<AccommodationLens, string[] | null> = {
  all: null,
  blind: ['images', 'mathematics', 'tables', 'keyboard'],
  low_vision: ['text_readability', 'color_contrast'],
  color_blind: ['images', 'color_contrast'],
};

interface Props {
  exams: Exam[];
  analytics: AccessibilityAnalyticsSummary | null;
}

export const AccessibilityBentoAnalytics: React.FC<Props> = ({ exams, analytics }) => {
  const [lens, setLens] = useState<AccommodationLens>('all');

  const computed = useMemo(() => {
    const validatedCount =
      analytics?.validated_exams ?? exams.filter((e) => Boolean(e.last_validated_at)).length;
    const publishedCount =
      analytics?.published_exams ?? exams.filter((e) => e.status === 'published').length;
    const scoredExams = exams.filter((e) => typeof e.accessibility_score === 'number');
    const fallbackAvg =
      scoredExams.length > 0
        ? Math.round(
            (scoredExams.reduce((acc, e) => acc + (e.accessibility_score || 0), 0) /
              scoredExams.length) *
              10
          ) / 10
        : 0;
    const avgScore = analytics?.average_accessibility_score ?? fallbackAvg;

    const resolvedIssues = analytics?.resolved_issues ?? 0;
    const unresolvedIssues = analytics?.unresolved_issues ?? 0;

    const perfRows = analytics?.exam_performance ?? [];
    const evalWithPass = perfRows.filter((r) => typeof r.pass_rate_pct === 'number');
    const avgPassRate =
      evalWithPass.length > 0
        ? Math.round(
            (evalWithPass.reduce((acc, r) => acc + (r.pass_rate_pct || 0), 0) /
              evalWithPass.length) *
              10
          ) / 10
        : null;

    return {
      validatedCount,
      publishedCount,
      avgScore,
      resolvedIssues,
      unresolvedIssues,
      avgPassRate,
      categories: analytics?.category_averages ?? {},
      topIssues: analytics?.top_issue_codes ?? [],
      perfRows,
    };
  }, [exams, analytics]);

  const domains = [
    { key: 'images', label: 'Alt Text', icon: ImageIcon },
    { key: 'mathematics', label: 'MathML', icon: Sigma },
    { key: 'tables', label: 'Tables', icon: Table2 },
    { key: 'text_readability', label: 'Readability', icon: BookOpen },
    { key: 'color_contrast', label: 'Contrast', icon: Contrast },
    { key: 'keyboard', label: 'Keyboard Nav', icon: Keyboard },
  ];

  const highlightedKeys = LENS_CATEGORIES[lens];

  const filteredIssues = useMemo(() => {
    if (!highlightedKeys) return computed.topIssues;
    return computed.topIssues.filter((iss) => highlightedKeys.includes(iss.category));
  }, [computed.topIssues, highlightedKeys]);

  // Build SVG trend coordinates from actual scored exams (oldest -> newest)
  const trendPoints = useMemo(() => {
    const scores = [...exams]
      .reverse()
      .map((e) => Math.max(0, Math.min(100, e.accessibility_score || 0)))
      .slice(-6);
    const pts = scores.length >= 2 ? scores : [Math.max(50, computed.avgScore - 10), computed.avgScore || 85];
    return pts
      .map((val, idx) => {
        const x = 20 + (idx * 380) / Math.max(1, pts.length - 1);
        const y = 82 - (val / 100) * 64;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [exams, computed.avgScore]);

  return (
    <section aria-label="Accessibility Analytics Bento Overview" className="space-y-5">
      {/* Global Accommodation Lens Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-soft">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mr-1">
            Accommodation Lens:
          </span>
          <div role="group" aria-label="Accommodation Lens filter" className="inline-flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Domains' },
                { id: 'blind', label: 'Blind Mode' },
                { id: 'low_vision', label: 'Low Vision' },
                { id: 'color_blind', label: 'Color Blind' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={lens === opt.id}
                onClick={() => setLens(opt.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                  lens === opt.id
                    ? 'bg-indigo-700 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
          Highlighting{' '}
          <strong className="text-slate-900 dark:text-white">
            {lens === 'all'
              ? 'all 6 WCAG 2.2 AA audit domains'
              : `${highlightedKeys?.length || 0} lens-critical domains`}
          </strong>
        </div>
      </div>

      {/* Main 12-Column Asymmetric Bento Grid (Variant 2) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Hero Card: Dark Obsidian Institutional Score & Validation Trend */}
        <article className="lg:col-span-5 bg-[#090D16] text-white rounded-2xl p-6 border border-slate-800 shadow-elevated flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-indigo-300 text-[11px] font-bold mb-2.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                WCAG 2.2 AA Readiness
              </span>
              <h2 className="font-display text-xl font-extrabold text-white">
                Institutional Score
              </h2>
            </div>
            <div className="text-right">
              <p className="font-mono text-4xl font-bold tabular-nums text-white">
                {computed.avgScore}%
              </p>
              <p className="text-xs text-indigo-300 font-semibold mt-0.5">
                {computed.validatedCount} validated
              </p>
            </div>
          </div>

          <div className="bg-slate-950/80 rounded-2xl p-4 border border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Courseware Accessibility Trend
              </span>
              <span className="font-mono text-xs tabular-nums text-indigo-300">
                {computed.resolvedIssues + computed.unresolvedIssues > 0
                  ? `${Math.round(
                      (computed.resolvedIssues /
                        (computed.resolvedIssues + computed.unresolvedIssues)) *
                        100
                    )}% fixed`
                  : 'Baseline'}
              </span>
            </div>
            <svg
              viewBox="0 0 420 96"
              className="w-full h-24 overflow-visible"
              role="img"
              aria-label={`Institutional accessibility score trend currently at ${computed.avgScore} percent`}
            >
              <line x1="10" y1="20" x2="410" y2="20" stroke="#1E293B" strokeWidth="1" />
              <line x1="10" y1="55" x2="410" y2="55" stroke="#1E293B" strokeWidth="1" />
              <polyline
                fill="none"
                stroke="#6366F1"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={trendPoints}
              />
              <text x="20" y="92" fill="#94A3B8" fontSize="10">
                Earliest
              </text>
              <text x="400" y="92" textAnchor="end" fill="#F8FAFC" fontSize="10" fontWeight="700">
                Latest ({computed.avgScore}%)
              </text>
            </svg>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Validated Exams
              </span>
              <span className="font-mono text-xl font-bold tabular-nums text-white">
                {computed.validatedCount} / {exams.length}
              </span>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Published Active
              </span>
              <span className="font-mono text-xl font-bold tabular-nums text-indigo-300">
                {computed.publishedCount} live
              </span>
            </div>
          </div>
        </article>

        {/* Right Cluster: 2 Micro KPIs + 6-Domain Category Compliance Matrix */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-12 gap-5">
          {/* Micro KPI 1: Barriers */}
          <article className="sm:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-amber-600 rounded-2xl p-5 shadow-soft flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Resolved vs Unresolved Barriers
              </span>
              <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {computed.resolvedIssues} / {computed.unresolvedIssues}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold mt-1">
                {computed.unresolvedIssues} open barrier{computed.unresolvedIssues === 1 ? '' : 's'} tracked
              </p>
            </div>
          </article>

          {/* Micro KPI 2: Student Pass Rate */}
          <article className="sm:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-emerald-600 rounded-2xl p-5 shadow-soft flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Student Cohort Pass Rate
              </span>
              <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {computed.avgPassRate !== null ? `${computed.avgPassRate}%` : '—'}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold mt-1">
                {computed.avgPassRate !== null
                  ? 'Across evaluated student submissions'
                  : 'Awaiting graded student submissions'}
              </p>
            </div>
          </article>

          {/* 6-Tile Category Compliance Matrix */}
          <article className="sm:col-span-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-soft">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Category Compliance Matrix
              </h3>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                WCAG 2.2 AA Domains
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {domains.map((dom) => {
                const val = computed.categories[dom.key];
                const pct = typeof val === 'number' ? val : null;
                const isEmphasized = !highlightedKeys || highlightedKeys.includes(dom.key);
                const needsAttention = pct !== null && pct < 85;
                return (
                  <div
                    key={dom.key}
                    className={`p-3 rounded-xl border transition-opacity ${
                      isEmphasized ? 'opacity-100' : 'opacity-45'
                    } bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                        <dom.icon
                          className={`w-3.5 h-3.5 ${
                            needsAttention
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-indigo-700 dark:text-indigo-400'
                          }`}
                          aria-hidden="true"
                        />
                        {dom.label}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {pct !== null ? `${pct}%` : '—'}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct === null
                            ? 'bg-slate-300 dark:bg-slate-600'
                            : needsAttention
                            ? 'bg-amber-600 pattern-hatch'
                            : 'bg-indigo-600'
                        }`}
                        style={{ width: `${pct ?? 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        </div>
      </div>

      {/* Bottom Bento Row: Cohort Performance Snapshot + Top Recurring WCAG Issues */}
      {(computed.perfRows.length > 0 || filteredIssues.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Cohort Performance Feed */}
          <article className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-soft overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Exam &amp; Cohort Performance
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                {computed.perfRows.length} tracked exams
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3">Exam Title</th>
                    <th className="px-4 py-3 text-right">Sub.</th>
                    <th className="px-4 py-3 text-right">Pass Rate</th>
                    <th className="px-4 py-3 text-right">A11y</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {computed.perfRows.slice(0, 4).map((row) => (
                    <tr key={row.exam_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white">
                        <Link
                          to={`/faculty/exams/${row.exam_id}/submissions`}
                          className="hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline inline-flex items-center gap-1"
                        >
                          <span>{row.title}</span>
                          <ArrowUpRight className="w-3 h-3 opacity-60" aria-hidden="true" />
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.submission_count}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.pass_rate_pct !== null ? `${row.pass_rate_pct}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                        {row.accessibility_score}%
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            row.accessibility_score >= 85
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : row.accessibility_score >= 60
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {row.accessibility_score >= 85 ? (
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          ) : row.accessibility_score >= 60 ? (
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <AlertCircle className="w-3 h-3" aria-hidden="true" />
                          )}
                          {row.accessibility_score >= 85
                            ? 'Compliant'
                            : row.accessibility_score >= 60
                            ? 'Moderate'
                            : 'Needs Fix'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          {/* Top Recurring WCAG Issues */}
          <article className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-soft space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Top Recurring WCAG Issues
              </h3>
              <span className="font-mono text-xs tabular-nums px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-bold">
                {computed.unresolvedIssues} open
              </span>
            </div>

            {filteredIssues.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400 py-4">
                No recurring barriers detected under the selected accommodation lens.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredIssues.slice(0, 3).map((iss) => {
                  const firstFlaggedExam =
                    computed.perfRows.find((r) => r.accessibility_score < 90)?.exam_id ??
                    computed.perfRows[0]?.exam_id ??
                    exams[0]?.id;
                  return (
                    <div
                      key={iss.issue_code}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold mb-1 ${
                            iss.severity === 'critical'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200'
                          }`}
                        >
                          {iss.severity.toUpperCase()} &bull; {iss.total}
                        </span>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {iss.issue_code.replace(/_/g, ' ')}
                        </p>
                      </div>
                      {firstFlaggedExam && (
                        <Link
                          to={`/faculty/exams/${firstFlaggedExam}/accessibility`}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-xs font-bold"
                        >
                          Review &amp; Fix
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </div>
      )}
    </section>
  );
};
