import React from 'react';
import { HeartHandshake, ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-slate-950 text-slate-300 py-14 border-t border-slate-800/80 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-10">
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center gap-3 text-white font-display font-bold text-xl mb-3">
              <img
                src="/logo.png"
                alt="Examora Logo"
                className="w-9 h-9 object-contain shrink-0 rounded-lg"
              />
              <span className="tracking-tight">EXAMORA</span>
            </div>
            <p className="text-sm text-slate-300 max-w-md leading-relaxed">
              AI-Assisted Accessible Digital Examination Platform built to empower students with blindness, low vision, and color blindness through adaptive assessment workspaces and automated WCAG validation.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-950/80 border border-teal-800 text-xs font-semibold text-teal-300">
              <ShieldCheck className="w-4 h-4 text-teal-400" aria-hidden="true" />
              <span>WCAG 2.0 &amp; 2.2 Level AA Conformance Architecture</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-widest mb-4">
              Visual Accommodations
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>Blind Mode &amp; Voice-to-Text Dictation</li>
              <li>Low Vision Zoom &amp; Contrast Themes</li>
              <li>Color Blind Pattern Dual-Coding</li>
              <li>Reading Guide Ruler &amp; MathML Speech</li>
              <li>Full WCAG Keyboard Shortcuts (Alt+K)</li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-widest mb-4">
              Faculty &amp; Security
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>Hybrid PDF &amp; Scanned OCR Extraction</li>
              <li>Rule-Based &amp; Vision Accessibility Audit</li>
              <li>Attempt Limits &amp; Course Targeting</li>
              <li>Server-Enforced Timers &amp; Audit Logs</li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800/90 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
          <p>&copy; 2026 Examora Digital Assessment Platform. Built for inclusive academic evaluation.</p>
          <div className="flex items-center gap-1.5 text-slate-300">
            <span>Engineered for educational equity &amp; accessibility</span>
            <HeartHandshake className="w-4 h-4 text-rose-400" aria-hidden="true" />
          </div>
        </div>
      </div>
    </footer>
  );
};
