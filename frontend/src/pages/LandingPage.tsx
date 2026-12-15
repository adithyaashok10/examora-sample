import React from 'react';
import { Link } from 'react-router-dom';
import { useAccessibility } from '../contexts/AccessibilityContext';
import {
  ShieldCheck, Sparkles, Eye, Glasses, Palette, CheckCircle,
  ArrowRight, FileCheck, Cpu, Clock, BarChart3, Lock
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { applyPresetCategory } = useAccessibility();

  return (
    <div className="space-y-24 py-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-4xl mx-auto space-y-8">
          <div className="flex justify-center mb-2">
            <img
              src="/logo.png"
              alt="Examora Logo"
              className="w-24 h-24 sm:w-28 sm:h-28 object-contain drop-shadow-md hover:scale-105 transition-transform select-none"
            />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-xs sm:text-sm font-bold shadow-sm">
            <Sparkles className="w-4 h-4 text-teal-500 animate-pulse" />
            <span>Next-Gen WCAG 2.2 AA Academic Assessment Engine</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 dark:text-white tracking-tight leading-tight sm:leading-none">
            Examinations Designed for <span className="bg-gradient-to-r from-blue-700 via-teal-600 to-cyan-500 bg-clip-text text-transparent">Everyone</span>
          </h1>

          <p className="text-lg sm:text-xl text-slate-600 dark:text-slate-300 font-normal leading-relaxed max-w-3xl mx-auto">
            Examora uses AI-assisted accessibility validation and personalized examination interfaces to make digital assessments more inclusive for students with diverse visual needs.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <Link
              to="/register"
              id="btn-hero-get-started"
              className="px-8 py-4 bg-teal-600 hover:bg-teal-500 text-white font-extrabold text-base rounded-2xl shadow-xl shadow-teal-600/25 transition-all transform hover:-translate-y-0.5 focus:ring-4 focus:ring-teal-300 flex items-center gap-2"
            >
              Get Started
              <ArrowRight className="w-5 h-5" />
            </Link>
            <a
              href="#features"
              id="btn-hero-explore-features"
              className="px-8 py-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-base rounded-2xl border border-slate-300 dark:border-slate-700 shadow-sm transition-all focus:ring-4 focus:ring-slate-300"
            >
              Explore Features
            </a>
          </div>

          {/* Quick Interactive Accommodation Tester */}
          <div className="pt-8 border-t border-slate-200 dark:border-slate-800 mt-12">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
              Test Accommodation Modalities In Real-Time
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => applyPresetCategory('blind')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold flex items-center gap-2 hover:border-teal-500 shadow-sm"
              >
                <Eye className="w-4 h-4 text-teal-600" />
                Preview Blind Mode (Screen Reader / Key Nav)
              </button>
              <button
                onClick={() => applyPresetCategory('low_vision')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold flex items-center gap-2 hover:border-teal-500 shadow-sm"
              >
                <Glasses className="w-4 h-4 text-amber-500" />
                Preview Low Vision Mode (Large Font & High Contrast)
              </button>
              <button
                onClick={() => applyPresetCategory('color_blind')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold flex items-center gap-2 hover:border-teal-500 shadow-sm"
              >
                <Palette className="w-4 h-4 text-indigo-500" />
                Preview Color Blind Mode (Pattern Coding)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            How Examora Works
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
            A cohesive two-way pipeline uniting faculty exam authoring with personalized student testing.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {[
            {
              step: '01',
              title: 'Upload or Author',
              desc: 'Faculty uploads PDF/DOCX question paper or authors questions with mathematical LaTeX formulas.',
              icon: FileCheck,
            },
            {
              step: '02',
              title: 'AI & Rule Validation',
              desc: 'Deterministic validator checks alt text, table headers, math tags, and sensory color dependency.',
              icon: Cpu,
            },
            {
              step: '03',
              title: 'Faculty Remediation',
              desc: 'Faculty reviews AI suggestions, accepts or edits fixes, re-validates, and downloads compliance audit report.',
              icon: ShieldCheck,
            },
            {
              step: '04',
              title: 'Adaptive Testing',
              desc: 'Students receive personalized interfaces with auto-save, accessible math speech, and server deadline enforcement.',
              icon: CheckCircle,
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="relative p-6 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="text-4xl font-black text-teal-600/20 dark:text-teal-400/20 mb-3">
                {item.step}
              </div>
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950 flex items-center justify-center text-teal-600 dark:text-teal-400 mb-4">
                <item.icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{item.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 bg-slate-100/50 dark:bg-slate-800/30 py-16 rounded-3xl">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Engineered for Comprehensive Accessibility
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
            Adhering strictly to WCAG 2.2 AA and Section 508 electronic accessibility guidelines.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-6">
              <Eye className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">Blind Accommodations</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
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

          <div className="p-8 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-6">
              <Glasses className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">Low-Vision Accommodations</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Adjustable font scales (100% to 175%)</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Yellow-on-black & high contrast themes</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Interactive mouse-follow reading guide ruler</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>3px high-visibility focus indicators</span>
              </li>
            </ul>
          </div>

          <div className="p-8 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950 flex items-center justify-center text-teal-600 dark:text-teal-400 mb-6">
              <Palette className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">Color-Blind Accommodations</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Detection of color-dependent questions</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Dual-coded symbols, letters, and hatch patterns</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Protanopia, deuteranopia, and tritanopia support</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-teal-500 mt-0.5 shrink-0" />
                <span>Color-independent charts & diagrams</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Call to Action */}
      <section className="max-w-5xl mx-auto px-4 text-center py-12">
        <div className="p-12 rounded-3xl bg-gradient-to-tr from-slate-900 via-blue-950 to-slate-900 text-white shadow-2xl border border-slate-800">
          <h2 className="text-3xl sm:text-4xl font-black mb-4">
            Ready to make university examinations accessible?
          </h2>
          <p className="text-slate-300 max-w-2xl mx-auto mb-8 text-base">
            Join faculty members creating barrier-free question papers and students testing in personalized environments.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link
              to="/register"
              className="px-8 py-3.5 bg-teal-500 hover:bg-teal-400 text-slate-900 font-extrabold rounded-xl shadow-lg transition-all"
            >
              Create Free Account
            </Link>
            <Link
              to="/login"
              className="px-8 py-3.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl border border-slate-700 transition-all"
            >
              Sign In with Demo Credentials
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
