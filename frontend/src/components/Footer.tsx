import React from 'react';
import { ShieldCheck, HeartHandshake, Sparkles } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-slate-900 text-slate-400 py-12 border-t border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center gap-3 text-white font-black text-xl mb-3">
              <img
                src="/logo.png"
                alt="Examora Logo"
                className="w-8 h-8 object-contain shrink-0 drop-shadow-sm"
              />
              <span>EXAMORA</span>
            </div>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              AI-Assisted Accessible Digital Examination Platform designed to empower students with blindness, low vision, and color blindness through personalized testing environments and proactive faculty validation.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-teal-400">
              <Sparkles className="w-4 h-4" />
              <span>Targeting WCAG 2.2 Level AA & WAI-ARIA Best Practices</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-3">
              Visual Accommodations
            </h3>
            <ul className="space-y-2 text-sm">
              <li>Blind Mode (Screen Reader & Key Nav)</li>
              <li>Low Vision Mode (Zoom & High Contrast)</li>
              <li>Color Blind Mode (Pattern Dual Coding)</li>
              <li>Interactive Reading Guide Ruler</li>
              <li>Speech Synthesis Text-to-Speech</li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-3">
              Faculty & Security
            </h3>
            <ul className="space-y-2 text-sm">
              <li>Deterministic Rule-based Validator</li>
              <li>AI Multimodal Vision Assistant</li>
              <li>Server-Enforced Timers & Auto-Save</li>
              <li>Full Audit Logging & RBAC Security</li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <p>© 2026 Examora Digital Assessment Platform. Designed for universal education.</p>
          <div className="flex items-center gap-1 text-slate-400">
            <span>Built with care for accessibility and equity</span>
            <HeartHandshake className="w-4 h-4 text-rose-400" />
          </div>
        </div>
      </div>
    </footer>
  );
};
