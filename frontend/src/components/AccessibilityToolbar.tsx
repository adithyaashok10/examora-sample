import React, { useState, useRef, useCallback } from 'react';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useDialogFocusTrap } from '../accessibility/useDialogFocusTrap';
import { Eye, Type, Contrast, Volume2, X, Sliders, Check, Activity, VolumeX, Play, Mic } from 'lucide-react';

export const AccessibilityToolbar: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const {
    category,
    fontSize,
    fontSpacing,
    theme,
    readingRuler,
    ttsEnabled,
    voiceToTextEnabled,
    reducedMotion,
    speechRate,
    speechVolume,
    speechVoice,
    availableVoices,
    setFontSize,
    setFontSpacing,
    setTheme,
    setReadingRuler,
    setTtsEnabled,
    setVoiceToTextEnabled,
    setReducedMotion,
    setSpeechRate,
    setSpeechVolume,
    setSpeechVoice,
    testVoice,
    stopSpeaking,
    applyPresetCategory,
    saveProfileToBackend,
    speakText,
  } = useAccessibility();

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  useDialogFocusTrap(isOpen, dialogRef, handleClose, closeBtnRef);

  const handleCategoryChange = (newCat: any) => {
    applyPresetCategory(newCat);
    // Never start speech automatically on a profile change. A screen reader will announce
    // the focused control/state; speech is available only through explicit user actions.
  };

  return (
    <>
      {/* Floating Accessible Toggle Button */}
      <button
        ref={triggerBtnRef}
        id="btn-accessibility-toolbar"
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 bg-[#090D16] text-white font-semibold rounded-xl shadow-elevated border border-indigo-500/70 hover:bg-slate-900 focus:ring-4 focus:ring-indigo-400 transition-all"
        aria-label="Open accessibility accommodations settings menu"
        aria-expanded={isOpen}
      >
        <Sliders className="w-4 h-4 text-indigo-400" aria-hidden="true" />
        <span className="text-xs font-bold tracking-wide">Accessibility</span>
      </button>

      {/* Accessible Accommodations Drawer/Modal */}
      {isOpen && (
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="accessibility-menu-title"
          className="fixed bottom-20 right-5 z-50 w-96 max-w-[90vw] bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[80vh] text-slate-900 dark:text-slate-100"
        >
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 id="accessibility-menu-title" className="font-display text-lg font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <Eye className="w-5 h-5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              Accessibility Controls
            </h2>
            <button
              ref={closeBtnRef}
              onClick={handleClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white focus:ring-2 focus:ring-indigo-500"
              aria-label="Close accessibility accommodations menu (Escape)"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" aria-labelledby="keyboard-help-title">
            <h3 id="keyboard-help-title" className="font-bold">Keyboard navigation guide</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li><kbd>Alt + K</kbd>: open the full Keyboard Shortcuts Guide anywhere.</li>
              <li><kbd>Tab</kbd> / <kbd>Shift + Tab</kbd>: move between links, inputs, and buttons.</li>
              <li><kbd>Enter</kbd> or <kbd>Space</kbd>: activate a button, option, or switch.</li>
              <li><kbd>Arrow keys</kbd>: move inside MCQ options or question filter tabs.</li>
              <li><kbd>Alt + R</kbd> / <kbd>Alt + H</kbd>: read page aloud or jump by heading (TTS).</li>
              <li><kbd>Alt + N</kbd> / <kbd>Alt + P</kbd> / <kbd>Alt + A</kbd>: next/previous question or jump to answer during exams.</li>
              <li><kbd>Alt + L</kbd> / <kbd>Alt + F</kbd> / <kbd>Alt + S</kbd>: listen aloud, flag, or save exam answers.</li>
              <li><kbd>Alt + V</kbd> / <kbd>Alt + W</kbd>: dictate answer (Voice-to-Text) or read out written answer.</li>
              <li><kbd>1</kbd>–<kbd>9</kbd> or <kbd>A</kbd>–<kbd>D</kbd>: pick MCQ options directly (outside text fields).</li>
              <li><kbd>Esc</kbd>: close this settings panel or active dialog.</li>
              <li>Use the “Skip to main content” link to bypass navigation.</li>
            </ul>
            <p className="mt-2">For blind users, use your preferred screen reader (such as NVDA, JAWS, or VoiceOver). Examora announces question transitions and saves politely via live regions.</p>
          </section>

          {/* Quick Presets */}
          <div className="mt-4">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Accommodation Preset
            </label>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {[
                { id: 'none', label: 'Standard' },
                { id: 'blind', label: 'Blind Mode' },
                { id: 'low_vision', label: 'Low Vision' },
                { id: 'color_blind', label: 'Color Blind' },
              ].map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleCategoryChange(preset.id)}
                  aria-pressed={category === preset.id}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border text-left flex items-center justify-between ${category === preset.id
                      ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-bold'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                >
                  <span>{preset.label}</span>
                  {category === preset.id && <Check className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>

          {/* Text Size */}
          <div className="mt-5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Type className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" /> Font Size Scale
            </label>
            <div className="grid grid-cols-4 gap-1.5 mt-2">
              {(['normal', 'large', 'x-large', 'xx-large'] as const).map((size) => (
                <button
                  key={size}
                  onClick={() => setFontSize(size)}
                  aria-pressed={fontSize === size}
                  className={`py-1.5 text-xs rounded border ${fontSize === size
                      ? 'bg-obsidian text-white dark:bg-indigo-600 dark:text-white border-transparent font-bold'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold'
                    }`}
                >
                  {size === 'normal' ? '100%' : size === 'large' ? '125%' : size === 'x-large' ? '150%' : '175%'}
                </button>
              ))}
            </div>
          </div>

          {/* Color Themes & High Contrast */}
          <div className="mt-5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Contrast className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" /> Themes & High Contrast
            </label>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {[
                { id: 'light', label: 'Default Light' },
                { id: 'dark', label: 'Dark Mode' },
                { id: 'high-contrast', label: 'High Contrast' },
                { id: 'black-yellow', label: 'Black on Yellow (optional)' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id as any)}
                  aria-pressed={theme === t.id}
                  className={`py-2 px-3 text-xs font-semibold rounded border text-left ${theme === t.id
                      ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-bold'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reading Ruler Toggle */}
          <div className="mt-5 flex items-center justify-between">
            <span id="label-reading-ruler" className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Reading Guide Ruler
            </span>
            <button
              role="switch"
              aria-checked={readingRuler}
              aria-labelledby="label-reading-ruler"
              onClick={() => setReadingRuler(!readingRuler)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 ${readingRuler ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
                }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${readingRuler ? 'translate-x-6' : 'translate-x-1'
                  }`}
              />
            </button>
          </div>

          {/* Global Speech Synthesis (TTS) Toggle & Controls */}
          <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span id="label-tts" className="text-sm font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                <Volume2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                Global Speech (TTS)
              </span>
              <button
                role="switch"
                aria-checked={ttsEnabled}
                aria-labelledby="label-tts"
                onClick={() => setTtsEnabled(!ttsEnabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 ${ttsEnabled ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${ttsEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                />
              </button>
            </div>

            {ttsEnabled && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                {/* Voice Selection */}
                <div>
                  <label htmlFor="toolbar-voice-select" className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Voice
                  </label>
                  <select
                    id="toolbar-voice-select"
                    value={speechVoice}
                    onChange={(e) => setSpeechVoice(e.target.value)}
                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500"
                    aria-label="Synthesizer voice"
                  >
                    {availableVoices.length === 0 ? (
                      <option value="">Browser Default Voice</option>
                    ) : (
                      availableVoices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Speech Rate & Volume */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between items-center text-[10px] text-slate-600 dark:text-slate-400 mb-1">
                      <span>Speed</span>
                      <span className="font-bold text-indigo-700 dark:text-indigo-400">{speechRate.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="2.0"
                      step="0.1"
                      value={speechRate}
                      onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded cursor-pointer accent-indigo-700"
                      aria-label={`Speech rate: ${speechRate.toFixed(2)}x`}
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center text-[10px] text-slate-600 dark:text-slate-400 mb-1">
                      <span>Volume</span>
                      <span className="font-bold text-indigo-700 dark:text-indigo-400">{Math.round(speechVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={speechVolume}
                      onChange={(e) => setSpeechVolume(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded cursor-pointer accent-indigo-700"
                      aria-label={`Speech volume: ${Math.round(speechVolume * 100)} percent`}
                    />
                  </div>
                </div>

                {/* Test & Stop Buttons */}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={testVoice}
                    className="flex-1 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 shadow-sm"
                    aria-label="Test voice"
                  >
                    <Play className="w-3 h-3" /> Test Voice
                  </button>
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="px-2.5 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-rose-100 hover:text-rose-600 text-slate-700 dark:text-slate-300 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1"
                    aria-label="Stop speech"
                  >
                    <VolumeX className="w-3 h-3" /> Stop
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Reduced Motion Toggle */}
          <div className="mt-4 flex items-center justify-between">
            <span id="label-reduced-motion" className="text-sm font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
              <Activity className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              Reduced Motion
            </span>
            <button
              role="switch"
              aria-checked={reducedMotion}
              aria-labelledby="label-reduced-motion"
              onClick={() => setReducedMotion(!reducedMotion)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 ${reducedMotion ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
                }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${reducedMotion ? 'translate-x-6' : 'translate-x-1'
                  }`}
              />
            </button>
          </div>

          {/* Voice-to-Text (Speech Dictation for Blind / Hands-Free Mode) */}
          <div className="mt-4 flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <span id="label-voice-to-text" className="text-sm font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                <Mic className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                Voice-to-Text (Blind Mode)
              </span>
              <span className="block text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Dictate exam answers &amp; say &ldquo;read my answer&rdquo;
              </span>
            </div>
            <button
              role="switch"
              aria-checked={voiceToTextEnabled}
              aria-labelledby="label-voice-to-text"
              onClick={() => setVoiceToTextEnabled(!voiceToTextEnabled)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 shrink-0 ${voiceToTextEnabled ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
                }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${voiceToTextEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
              />
            </button>
          </div>

          {/* Save Profile Button */}
          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={async () => {
                await saveProfileToBackend();
                handleClose();
              }}
              className="w-full py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-sm rounded-xl transition-all shadow-md focus:ring-4 focus:ring-indigo-300"
            >
              Save As My Default
            </button>
          </div>
        </div>
      )}
    </>
  );
};
