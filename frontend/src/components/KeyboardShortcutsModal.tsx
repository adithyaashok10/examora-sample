import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, X, Compass, Volume2, FileCheck2, ShieldCheck } from 'lucide-react';
import { useDialogFocusTrap } from '../accessibility/useDialogFocusTrap';

export const OPEN_SHORTCUTS_EVENT = 'examora:open-shortcuts';

export function triggerKeyboardShortcutsModal(): void {
  window.dispatchEvent(new CustomEvent(OPEN_SHORTCUTS_EVENT));
}

interface ShortcutItem {
  keys: string;
  description: string;
}

const GLOBAL_SHORTCUTS: ShortcutItem[] = [
  { keys: 'Tab / Shift + Tab', description: 'Move forward or backward between interactive buttons, links, and form fields' },
  { keys: 'Enter / Space', description: 'Activate the focused button, link, checkbox, or toggle switch' },
  { keys: 'Esc', description: 'Close the active dialog, menu, or panel and return focus where you left off' },
  { keys: 'Alt + K', description: 'Open or close this full Keyboard Shortcuts Guide from any page' },
];

const SPEECH_SHORTCUTS: ShortcutItem[] = [
  { keys: 'Alt + R', description: 'Read the main content of the current page aloud (when Read Aloud is enabled)' },
  { keys: 'Alt + S / Esc', description: 'Stop active text-to-speech playback immediately' },
  { keys: 'Alt + H / Alt + Shift + H', description: 'Jump to and read the next or previous heading' },
  { keys: 'Alt + ↓ / Alt + ↑', description: 'Step forward or backward through content blocks and paragraphs' },
];

const EXAM_SHORTCUTS: ShortcutItem[] = [
  { keys: 'Alt + N / Alt + P', description: 'Move to the Next or Previous question (focus moves directly to the prompt)' },
  { keys: 'Alt + A', description: 'Jump focus directly into the answer area (MCQ options, text box, or code editor)' },
  { keys: '1 – 9 or A – D (or Alt + 1–9)', description: 'Select an MCQ option directly (single keys can be toggled off for screen-reader Browse Mode)' },
  { keys: '↑ / ↓ (Arrow keys)', description: 'Navigate between MCQ options once inside an option group' },
  { keys: 'Alt + L', description: 'Listen to the current question, options, and image description read aloud' },
  { keys: 'Alt + V', description: 'Start or stop Voice-to-Text answer dictation (when Voice-to-Text is enabled)' },
  { keys: 'Alt + W', description: 'Read out your currently written or selected answer aloud' },
  { keys: 'Alt + U', description: 'Speak exam progress summary (answered, unanswered & flagged counts)' },
  { keys: 'Alt + S', description: 'Save the current answer immediately with status announcement' },
  { keys: 'Alt + F', description: 'Flag or unflag the current question for review' },
  { keys: 'Alt + M', description: 'Jump focus to the Questions Map palette (use ← / → on filter tabs)' },
  { keys: 'Alt + Enter', description: 'Open the Review & Submit Examination modal' },
  { keys: 'Tab / Esc then Tab (Code)', description: 'Insert 2-space indentation in code editor; press Esc then Tab to leave editor' },
];

function ShortcutSection({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: ShortcutItem[];
}) {
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
        {icon}
        <span>{title}</span>
      </h3>
      <ul className="divide-y divide-slate-200 dark:divide-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
        {items.map((item) => (
          <li
            key={item.keys}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
          >
            <span className="text-slate-700 dark:text-slate-200">{item.description}</span>
            <kbd className="self-start sm:self-center shrink-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-slate-900 dark:text-white shadow-xs">
              {item.keys}
            </kbd>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const KeyboardShortcutsModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  useDialogFocusTrap(isOpen, dialogRef, handleClose, closeBtnRef);

  useEffect(() => {
    const openModal = () => {
      setIsOpen(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener(OPEN_SHORTCUTS_EVENT, openModal);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, openModal);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="keyboard-shortcuts-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl max-h-[88vh] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300">
              <Keyboard className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="keyboard-shortcuts-modal-title" className="text-lg font-extrabold text-slate-900 dark:text-white">
                Keyboard Navigation &amp; Shortcuts Guide
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete keyboard controls for screen-reader, blind, and keyboard-only users
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleClose}
            aria-label="Close keyboard shortcuts guide"
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 text-xs text-slate-800 dark:text-slate-200 space-y-1">
            <div className="flex items-center gap-1.5 font-extrabold text-indigo-900 dark:text-indigo-200">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>WCAG 2.0 Level A &amp; AA Keyboard Guarantee</span>
            </div>
            <p>
              All controls work via keyboard (2.1.1), focus stays inside open dialogs with no keyboard trap (2.1.2, 2.4.3), Skip to Main Content bypasses menus (2.4.1), focus rings remain visible (2.4.7), and live status updates announce cleanly (4.1.2).
            </p>
          </div>
          <ShortcutSection
            title="Global Navigation"
            icon={<Compass className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />}
            items={GLOBAL_SHORTCUTS}
          />
          <ShortcutSection
            title="Screen Reader & Read Aloud (TTS)"
            icon={<Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />}
            items={SPEECH_SHORTCUTS}
          />
          <ShortcutSection
            title="Examination Taking & Answering"
            icon={<FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
            items={EXAM_SHORTCUTS}
          />
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Works alongside NVDA, JAWS, and VoiceOver. Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 font-mono">Esc</kbd> anytime to close.
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
