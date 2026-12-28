import React from 'react';
import { Link } from 'react-router-dom';
import { useAccessibility } from '../contexts/AccessibilityContext';
import {
  ShieldCheck, Sparkles, Eye, Glasses, Palette, CheckCircle,
  ArrowRight, FileCheck, Cpu, Mic, Sigma
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { applyPresetCategory } = useAccessibility();

  return (
    <div className="space-y-24 pb-16">
      {/* Executive Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/40 pt-12 pb-16 sm:pt-16 sm:pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left: Value Proposition & Primary Actions */}
            <div className="lg:col-span-7 space-y-7 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-xs font-bold shadow-xs">
                <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                <span>WCAG 2.0 &amp; 2.2 AA Accessible Examination Platform</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-[1.08]">
                Examinations Designed for{' '}
                <span className="bg-gradient-to-r from-teal-700 via-teal-600 to-blue-700 dark:from-teal-400 dark:to-sky-400 bg-clip-text text-transparent">
                  Everyone
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto lg:mx-0">
                Examora pairs hybrid PDF &amp; OCR question extraction with deterministic accessibility validation, MathML speech synthesis, and personalized student interfaces for blind, low-vision, and color-blind learners.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-1">
                <Link
                  to="/register"
                  id="btn-hero-get-started"
                  className="px-7 py-3.5 bg-teal-700 hover:bg-teal-600 text-white font-bold text-sm sm:text-base rounded-xl shadow-elevated transition-all hover:-translate-y-0.5 focus:ring-4 focus:ring-teal-300 flex items-center gap-2"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <a
                  href="#features"
                  id="btn-hero-explore-features"
                  className="px-7 py-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-sm sm:text-base rounded-xl border border-slate-300 dark:border-slate-700 shadow-soft transition-all focus:ring-4 focus:ring-slate-300"
                >
                  Explore Features
                </a>
              </div>

              {/* Quick Interactive Accommodation Tester */}
              <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-400 mb-3">
                  Test Accommodation Modalities Live
                </p>
                <div className="flex flex-wrap justify-center lg:justify-start gap-2.5">
                  <button
                    onClick={() => applyPresetCategory('blind')}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 hover:border-teal-600 hover:bg-teal-50/50 dark:hover:bg-teal-950/30 shadow-xs transition-colors"
                  >
                    <Eye className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>Preview Blind Mode (Screen Reader / Key Nav)</span>
                  </button>
                  <button
                    onClick={() => applyPresetCategory('low_vision')}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 hover:border-amber-600 hover:bg-amber-50/50 dark:hover:bg-amber-950/30 shadow-xs transition-colors"
                  >
                    <Glasses className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>Preview Low Vision Mode (Large Font &amp; High Contrast)</span>
                  </button>
                  <button
                    onClick={() => applyPresetCategory('color_blind')}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 hover:border-indigo-600 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 shadow-xs transition-colors"
                  >
                    <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span>Preview Color Blind Mode (Pattern Coding)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Editorial Live Capabilities Showcase Card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-slate-900 text-white p-6 sm:p-7 border border-slate-800 shadow-elevated space-y-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src="/logo.png"
                      alt="Examora Emblem"
                      className="w-10 h-10 object-contain rounded-xl bg-white/10 p-1"
                    />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-teal-400">Platform Telemetry</div>
                      <div className="font-display font-bold text-base text-white">Pre-Publish Accessibility Gate</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                    WCAG 2.2 AA
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-left">
                  <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-teal-400 text-xs font-bold">
                      <Mic className="w-4 h-4" aria-hidden="true" />
                      <span>Voice Dictation</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-snug">
                      Hands-free answer entry &amp; spoken playback on demand.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-sky-400 text-xs font-bold">
                      <Sigma className="w-4 h-4" aria-hidden="true" />
                      <span>LaTeX &amp; MathML</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-snug">
                      Structural MathML &amp; phonetic screen-reader speech.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-amber-400 text-xs font-bold">
                      <FileCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Hybrid PDF/OCR</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-snug">
                      Extracts questions, tables &amp; color-aware diagrams.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-indigo-400 text-xs font-bold">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      <span>Cohort Targeting</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-snug">
                      Course, year &amp; semester delivery with attempt control.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
                  <span>Keyboard Shortcuts Modal</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-teal-300">Alt + K</kbd>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <span className="text-xs font-bold uppercase tracking-widest text-teal-700 dark:text-teal-400">End-to-End Pipeline</span>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            How Examora Works
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
            A cohesive workflow uniting faculty exam authoring with personalized student testing.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            {
              step: '01',
              title: 'Upload or Author',
              desc: 'Faculty uploads PDF/DOCX question papers or authors questions with LaTeX and MathML.',
              icon: FileCheck,
            },
            {
              step: '02',
              title: 'AI & Rule Validation',
              desc: 'Deterministic checks inspect alt text, contrast ratios, readability, tables, and color reliance.',
              icon: Cpu,
            },
            {
              step: '03',
              title: 'Faculty Remediation',
              desc: 'Faculty reviews AI drafts, applies verified fixes, re-validates, and exports audit reports.',
              icon: ShieldCheck,
            },
            {
              step: '04',
              title: 'Adaptive Testing',
              desc: 'Students take exams with voice dictation, speech playback, keyboard nav, and server timers.',
              icon: CheckCircle,
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="relative p-6 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-soft hover:shadow-elevated transition-all"
            >
              <div className="flex items-center justify-between mb-5">
                <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-100 dark:border-teal-900 flex items-center justify-center text-teal-700 dark:text-teal-400">
                  <item.icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="font-mono text-2xl font-bold text-slate-300 dark:text-slate-700 tabular-nums">
                  {item.step}
                </span>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2">{item.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-8 sm:p-12 shadow-soft">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-teal-700 dark:text-teal-400">Universal Design</span>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Engineered for Comprehensive Accessibility
            </h2>
            <p className="mt-3 text-slate-600 dark:text-slate-300">
              Built around WCAG 2.0 &amp; 2.2 AA requirements for screen-reader, low-vision, and color-vision equity.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-7 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-700 dark:text-blue-400 mb-5">
                <Eye className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-4">Blind Accommodations</h3>
              <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Screen-reader semantic HTML & ARIA roles</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Keyboard-only navigation with skip links</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>LaTeX equation speech synthesis & KaTeX tags</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Audible timer interval announcements</span>
              </li>
            </ul>
          </div>

          <div className="p-7 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950 flex items-center justify-center text-amber-700 dark:text-amber-400 mb-5">
              <Glasses className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-4">Low-Vision Accommodations</h3>
            <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Adjustable font scales (100% to 175%)</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Yellow-on-black &amp; high contrast themes</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Interactive mouse-follow reading guide ruler</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>3px high-visibility focus indicators</span>
              </li>
            </ul>
          </div>

          <div className="p-7 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="w-11 h-11 rounded-xl bg-teal-100 dark:bg-teal-950 flex items-center justify-center text-teal-700 dark:text-teal-400 mb-5">
              <Palette className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-4">Color-Blind Accommodations</h3>
            <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Detection of color-dependent questions</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Dual-coded symbols, letters, and hatch patterns</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Protanopia, deuteranopia, and tritanopia support</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Color-aware image descriptions &amp; charts</span>
              </li>
            </ul>
          </div>
          </div>
        </div>
      </section>

      {/* Call to Action */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="p-10 sm:p-14 rounded-3xl bg-slate-900 text-white shadow-elevated border border-slate-800 relative overflow-hidden">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold mb-4 tracking-tight">
            Ready to make university examinations accessible?
          </h2>
          <p className="text-slate-300 max-w-2xl mx-auto mb-8 text-base leading-relaxed">
            Join faculty authoring barrier-free papers and students taking examinations in personalized accessible workspaces.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link
              to="/register"
              className="px-7 py-3.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold rounded-xl shadow-lg transition-all"
            >
              Create Free Account
            </Link>
            <Link
              to="/login"
              className="px-7 py-3.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl border border-slate-700 transition-all"
            >
              Sign In with Demo Credentials
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
