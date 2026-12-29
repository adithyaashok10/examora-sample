import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { MathRenderer } from '../components/MathRenderer';
import {
  ShieldCheck, Eye, Glasses, Palette, CheckCircle,
  ArrowRight, ArrowUpRight, Mic, CheckCircle2, Lock, FileCheck2
} from 'lucide-react';

type HeroRoleTab = 'student' | 'blind' | 'faculty';

export const LandingPage: React.FC = () => {
  const { applyPresetCategory } = useAccessibility();
  const [activePreviewTab, setActivePreviewTab] = useState<HeroRoleTab>('blind');

  return (
    <div className="space-y-20 pb-16">
      {/* Split Architectural Hero */}
      <section className="relative border-b border-slate-200/80 dark:border-slate-800/80 pt-10 pb-16 sm:pt-14 sm:pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Editorial Headline + CTAs + Modality Tester */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold shadow-xs">
                <span className="w-2 h-2 rounded-full bg-indigo-600" aria-hidden="true" />
                <span>Precision Academic Assessment Studio</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold text-slate-900 dark:text-white tracking-tight leading-[1.06]">
                Assessments engineered for{' '}
                <span className="text-indigo-700 dark:text-indigo-400">every mind.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mx-auto lg:mx-0">
                An examination portal built for universal equity. Author accessible question papers from PDF/OCR scans and deliver timed assessments with voice-to-text dictation, MathML speech, and WCAG 2.2 AA precision contrast.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <Link
                  to="/register"
                  id="btn-hero-get-started"
                  className="px-6 py-3 bg-indigo-700 hover:bg-indigo-600 text-white font-bold text-sm rounded-xl shadow-soft transition-all hover:-translate-y-0.5 flex items-center gap-2"
                >
                  <span>Get Started</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <a
                  href="#features"
                  id="btn-hero-explore-features"
                  className="px-6 py-3 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-sm rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs transition-all flex items-center gap-2"
                >
                  <span>Explore Features</span>
                  <ArrowRight className="w-4 h-4 text-slate-500" aria-hidden="true" />
                </a>
              </div>

              {/* Live Accommodation Modality Preview Strip */}
              <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-400 mb-3">
                  Preview Live Accessibility Modality
                </p>
                <div className="flex flex-wrap justify-center lg:justify-start gap-2">
                  <button
                    onClick={() => applyPresetCategory('blind')}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 hover:border-indigo-600 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                    <span>Preview Blind Mode (Screen Reader / Key Nav)</span>
                  </button>
                  <button
                    onClick={() => applyPresetCategory('low_vision')}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 hover:border-indigo-600 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 transition-colors"
                  >
                    <Glasses className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>Preview Low Vision Mode (Large Font &amp; High Contrast)</span>
                  </button>
                  <button
                    onClick={() => applyPresetCategory('color_blind')}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 hover:border-indigo-600 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 transition-colors"
                  >
                    <Palette className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Preview Color Blind Mode (Pattern Coding)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Interactive Obsidian Exam Portal Live Frame */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl bg-[#090D16] text-white p-5 sm:p-6 border border-slate-800 shadow-elevated space-y-4">
                {/* Frame Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-bold text-white">CS-304 &middot; Algorithms &amp; Complexity</div>
                      <div className="text-[11px] text-slate-400 font-mono">Question 04 / 24 &middot; 10 Marks</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[11px] font-bold">
                      WCAG 2.2 AA
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-900 border border-slate-700 font-mono text-xs font-bold text-white tabular-nums">
                      01:18:45
                    </span>
                  </div>
                </div>

                {/* Role Switcher Inside Portal Frame */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-semibold">
                  {(
                    [
                      { id: 'blind', label: 'Blind + Voice View' },
                      { id: 'student', label: 'Adaptive MathML' },
                      { id: 'faculty', label: 'Faculty OCR Gate' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActivePreviewTab(t.id)}
                      className={`flex-1 py-1.5 px-2 rounded-md transition-colors ${
                        activePreviewTab === t.id
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Preview Body */}
                {activePreviewTab === 'blind' && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 font-semibold">Master Theorem Analysis</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-mono">Mode: Blind + Voice</span>
                      </div>
                      <p className="text-sm text-slate-100 leading-relaxed font-medium">
                        Determine the tight asymptotic upper and lower bound for the recurrence relation below:
                      </p>
                      <div className="p-2.5 rounded-lg bg-[#05070B] border border-slate-800 text-center text-white">
                        <MathRenderer
                          latex="T(n) = 2T\left(\frac{n}{2}\right) + \Theta(n \log n)"
                          speechText="T of n equals 2 T of fraction n over 2 plus Theta of n log n"
                        />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-900/90 border border-indigo-500/40 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
                        <Mic className="w-4 h-4 text-white" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-indigo-300">Voice-to-Text Active</div>
                        <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                          &ldquo;By Case 2 of the Master Theorem, T(n) resolves to Theta of n log squared n...&rdquo;
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activePreviewTab === 'student' && (
                  <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3 text-left">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-emerald-300 font-bold">W3C Presentation MathML + Phonetic Speech</span>
                      <span className="font-mono text-slate-400">Alt+L · Alt+W</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Every LaTeX equation compiles into structural MathML (`&lt;mfrac&gt;`, `&lt;msup&gt;`, `&lt;msqrt&gt;`) paired with spoken natural English so NVDA, JAWS, and VoiceOver announce nested fractions accurately.
                    </p>
                    <div className="p-2.5 rounded-lg bg-[#05070B] border border-slate-800 font-mono text-[11px] text-indigo-300 overflow-x-auto">
                      &lt;math&gt;&lt;mfrac&gt;&lt;mrow&gt;&lt;mi&gt;n&lt;/mi&gt;&lt;/mrow&gt;&lt;mrow&gt;&lt;mn&gt;2&lt;/mn&gt;&lt;/mrow&gt;&lt;/mfrac&gt;&lt;/math&gt;
                    </div>
                  </div>
                )}

                {activePreviewTab === 'faculty' && (
                  <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3 text-left">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-amber-300 font-bold">Hybrid PDF/OCR &amp; Pre-Publish Gate</span>
                      <span className="font-mono text-emerald-300">94.8% Score</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Automatically detects scanned papers, deskews pages, extracts OR alternatives and datasets, generates color-blind image descriptions, and blocks publishing until critical WCAG barriers are resolved.
                    </p>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono text-[11px]">
                      <div className="p-2 rounded bg-[#05070B] border border-slate-800 text-emerald-300">Alt Text 100%</div>
                      <div className="p-2 rounded bg-[#05070B] border border-slate-800 text-indigo-300">MathML 96%</div>
                      <div className="p-2 rounded bg-[#05070B] border border-slate-800 text-slate-200">Tables 100%</div>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Alt+L Listen &middot; Alt+V Dictate &middot; Alt+W Read Answer</span>
                  <span className="text-emerald-400">Auto-saved</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Bento Row */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Engineered for zero-barrier rigor
          </h2>
          <p className="mt-2.5 text-slate-600 dark:text-slate-300 text-base">
            Three native accessibility architectures built directly into the examination core.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex flex-col justify-between gap-6">
            <div>
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-700 dark:text-indigo-400 mb-5">
                <Eye className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2.5">
                Blind &amp; Voice Dictation
              </h3>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>ARIA-live keyboard navigation (`Alt+N/P/A/M`)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Speech-to-text dictation (`Alt+V`) &amp; instant answer readback (`Alt+W`)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>LaTeX MathML speech synthesis &amp; audible timer alerts</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500">Alt+V / Alt+W</span>
              <span className="font-bold text-indigo-700 dark:text-indigo-400">Screen Reader Ready</span>
            </div>
          </article>

          <article className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex flex-col justify-between gap-6">
            <div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-100 dark:border-amber-900 flex items-center justify-center text-amber-700 dark:text-amber-400 mb-5">
                <Glasses className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2.5">
                Low Vision Precision Themes
              </h3>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Fluid typography scales (100% to 175%) &amp; line spacing</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>High-contrast, black-on-yellow &amp; dark polarity presets</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Interactive mouse-follow Reading Guide Ruler &amp; 3px focus ring</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500">4.5:1+ Contrast</span>
              <span className="font-bold text-indigo-700 dark:text-indigo-400">Reflow Safe</span>
            </div>
          </article>

          <article className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex flex-col justify-between gap-6">
            <div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-900 flex items-center justify-center text-emerald-700 dark:text-emerald-400 mb-5">
                <Palette className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2.5">
                Color-Independent Dual Coding
              </h3>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>AI pixel color descriptions for extracted exam diagrams</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Detects color-only MCQ &amp; question instructions pre-publish</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Protanopia, deuteranopia &amp; tritanopia faculty preview filters</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500">Icon + Shape + Label</span>
              <span className="font-bold text-indigo-700 dark:text-indigo-400">Zero Color-Only</span>
            </div>
          </article>
        </div>
      </section>

      {/* 4-Step Examination Workflow Strip */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-700 dark:text-indigo-400">
              End-to-End Pipeline
            </span>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              How Examora Works
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
            Uniting hybrid question extraction, WCAG verification, and adaptive student testing in one portal.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            { step: '01', title: 'Authenticate & Target', desc: 'Role-scoped login with course, year & semester enrollment targeting.', icon: Lock },
            { step: '02', title: 'Extract & Validate', desc: 'Upload scanned PDF/DOCX papers and audit WCAG 2.2 AA barriers.', icon: FileCheck2 },
            { step: '03', title: 'Remediate & Preview', desc: 'Refine AI image/color descriptions and simulate student modalities.', icon: ShieldCheck },
            { step: '04', title: 'Execute & Grade', desc: 'Timed exam delivery with voice dictation, auto-save & pass grading.', icon: CheckCircle2 },
          ].map((item) => (
            <div
              key={item.step}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft flex items-start gap-3.5"
            >
              <span className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                {item.step}
              </span>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Final Call to Action */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-12 rounded-2xl bg-[#090D16] text-white border border-slate-800 shadow-elevated flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Ready to launch accessible examinations?
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Create your faculty or student workspace, or sign in immediately with pre-configured demo personas.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/register"
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl transition-all"
            >
              Create Account
            </Link>
            <Link
              to="/login"
              className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm rounded-xl border border-slate-700 transition-all"
            >
              Sign In with Demo Credentials
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
