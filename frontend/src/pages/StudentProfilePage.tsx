import React, { useState } from 'react';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { MathRenderer } from '../components/MathRenderer';
import {
  Eye, Glasses, Palette, Check, Save, Volume2, Type, Sliders, CheckCircle2, Activity,
  VolumeX, Play, RotateCcw, Sparkles, Navigation, Mic
} from 'lucide-react';

export const StudentProfilePage: React.FC = () => {
  const {
    category,
    fontSize,
    fontSpacing,
    theme,
    readingRuler,
    ttsEnabled,
    voiceToTextEnabled,
    timerAnnouncement,
    reducedMotion,
    speechRate,
    speechVolume,
    speechPitch,
    speechVoice,
    speechLang,
    availableVoices,
    setFontSize,
    setFontSpacing,
    setTheme,
    setReadingRuler,
    setTtsEnabled,
    setVoiceToTextEnabled,
    setTimerAnnouncement,
    setReducedMotion,
    setSpeechRate,
    setSpeechVolume,
    setSpeechPitch,
    setSpeechVoice,
    setSpeechLang,
    speakText,
    stopSpeaking,
    testVoice,
    applyPresetCategory,
    saveProfileToBackend,
  } = useAccessibility();

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveProfileToBackend();
      setSavedSuccess(true);
      speakText('Your accessibility preferences have been successfully updated.');
      setTimeout(() => setSavedSuccess(false), 4000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
          <Sliders className="w-8 h-8 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
          Student Accessibility Profile
        </h1>
        <p className="mt-2 text-slate-700 dark:text-slate-300 text-sm">
          Personalize your digital examination environment. Your settings persist in the database and automatically adapt every examination interface you launch.
        </p>
      </div>

      {savedSuccess && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-2xl flex items-center gap-3 text-emerald-800 dark:text-emerald-200 font-semibold text-sm"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>Accessibility profile persisted successfully. Settings are now active.</span>
        </div>
      )}

      {/* Category Presets */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Primary Accommodation Category</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            {
              id: 'none',
              label: 'Standard Mode',
              desc: 'Default university examination interface layout.',
              icon: Type,
            },
            {
              id: 'blind',
              label: 'Blind Mode',
              desc: 'High contrast, screen reader semantics, keyboard nav, speech audio.',
              icon: Eye,
            },
            {
              id: 'low_vision',
              label: 'Low Vision Mode',
              desc: 'Scaled fonts, reading ruler, high visibility focus outlines.',
              icon: Glasses,
            },
            {
              id: 'color_blind',
              label: 'Color Blind Mode',
              desc: 'Dual-coded patterns, shape symbols, and color-independent charts.',
              icon: Palette,
            },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => applyPresetCategory(cat.id as any)}
              aria-pressed={category === cat.id}
              className={`p-5 rounded-2xl border-2 text-left flex flex-col justify-between transition-all focus:ring-4 focus:ring-indigo-400 ${
                category === cat.id
                  ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 shadow-md'
                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div>
                <cat.icon className="w-6 h-6 text-indigo-700 dark:text-indigo-400 mb-3" aria-hidden="true" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">{cat.label}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{cat.desc}</p>
              </div>
              {category === cat.id && (
                <div className="mt-4 flex items-center gap-1 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  <Check className="w-4 h-4" aria-hidden="true" /> Active
                </div>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* Fine-Tuning Accommodations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Typography & Spacing</h2>
          
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 block">
              Font Scale
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(['normal', 'large', 'x-large', 'xx-large'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setFontSize(s)}
                  aria-pressed={fontSize === s}
                  className={`py-2 text-xs font-bold rounded-xl border ${
                    fontSize === s
                      ? 'bg-indigo-700 text-white border-indigo-700'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {s === 'normal' ? 'Normal (16px)' : s === 'large' ? 'Large (20px)' : s === 'x-large' ? 'XL (24px)' : 'XXL (30px)'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 block">
              Font Spacing
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['normal', 'relaxed', 'wide'] as const).map((sp) => (
                <button
                  key={sp}
                  onClick={() => setFontSpacing(sp)}
                  aria-pressed={fontSpacing === sp}
                  className={`py-2 text-xs font-bold rounded-xl border ${
                    fontSpacing === sp
                      ? 'bg-indigo-700 text-white border-indigo-700'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {sp.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 block">
              Contrast & Themes
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'light', label: 'Default Light' },
                { id: 'dark', label: 'Dark Mode' },
                { id: 'high-contrast', label: 'High Contrast (Pure Black)' },
                { id: 'yellow-black', label: 'Yellow on Black' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id as any)}
                  aria-pressed={theme === t.id}
                  className={`p-3 text-xs font-bold rounded-xl border text-left ${
                    theme === t.id
                      ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Assistive Overlays & Audio</h2>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
            <div>
              <div id="profile-label-ruler" className="font-bold text-sm text-slate-900 dark:text-white">Reading Guide Ruler</div>
              <div className="text-xs text-slate-600 dark:text-slate-400">Yellow horizontal tracking ruler for reading line focus</div>
            </div>
            <button
              role="switch"
              aria-checked={readingRuler}
              aria-labelledby="profile-label-ruler"
              onClick={() => setReadingRuler(!readingRuler)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 ${
                readingRuler ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  readingRuler ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Global Speech Synthesis (TTS) Section */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div id="profile-label-tts" className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                  <span>Global Text-to-Speech (TTS) & Automatic Speech</span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Reads aloud focused items, mouse-hovered controls, questions, headings, and system alerts throughout Examora
                </div>
              </div>
              <button
                role="switch"
                aria-checked={ttsEnabled}
                aria-labelledby="profile-label-tts"
                onClick={() => setTtsEnabled(!ttsEnabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 shrink-0 ${
                  ttsEnabled ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    ttsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Expanded Speech Configuration Controls */}
            {ttsEnabled && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                {/* Voice Selection */}
                <div>
                  <label htmlFor="speech-voice-select" className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                    Synthesizer Voice ({availableVoices.length > 0 ? `${availableVoices.length} Available` : 'Default System Voice'})
                  </label>
                  <select
                    id="speech-voice-select"
                    value={speechVoice}
                    onChange={(e) => setSpeechVoice(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    aria-label="Select text-to-speech voice"
                  >
                    {availableVoices.length === 0 ? (
                      <option value="">Browser Default System Voice</option>
                    ) : (
                      availableVoices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang}){v.default ? ' — [Default]' : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Rate & Volume Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Speech Rate */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-xs">
                      <label htmlFor="speech-rate-slider" className="font-bold text-slate-700 dark:text-slate-300">
                        Speech Rate (Speed)
                      </label>
                      <span className="font-mono text-indigo-700 dark:text-indigo-400 font-bold">
                        {speechRate.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      id="speech-rate-slider"
                      type="range"
                      min="0.5"
                      max="2.0"
                      step="0.1"
                      value={speechRate}
                      onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                      className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-700"
                      aria-label={`Speech rate: ${speechRate.toFixed(2)} times normal speed`}
                    />
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>0.5x Slow</span>
                      <span>1.0x Normal</span>
                      <span>2.0x Fast</span>
                    </div>
                  </div>

                  {/* Speech Volume */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-xs">
                      <label htmlFor="speech-volume-slider" className="font-bold text-slate-700 dark:text-slate-300">
                        Speech Volume
                      </label>
                      <span className="font-mono text-indigo-700 dark:text-indigo-400 font-bold">
                        {Math.round(speechVolume * 100)}%
                      </span>
                    </div>
                    <input
                      id="speech-volume-slider"
                      type="range"
                      min="0.0"
                      max="1.0"
                      step="0.05"
                      value={speechVolume}
                      onChange={(e) => setSpeechVolume(parseFloat(e.target.value))}
                      className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-700"
                      aria-label={`Speech volume: ${Math.round(speechVolume * 100)} percent`}
                    />
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Mute</span>
                      <span>50%</span>
                      <span>100%</span>
                    </div>
                  </div>
                </div>

                {/* Test Voice & Stop Speech Actions */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={testVoice}
                    className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all focus:ring-2 focus:ring-indigo-400 shadow-sm"
                    aria-label="Test Selected Voice"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Test Selected Voice</span>
                  </button>

                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="px-3.5 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950 text-slate-800 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all focus:ring-2 focus:ring-indigo-400 border border-slate-300 dark:border-slate-700"
                    aria-label="Stop speech output immediately"
                  >
                    <VolumeX className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                    <span>Stop Speech Immediately (Esc)</span>
                  </button>
                </div>

                {/* Keyboard and Mouse Guidance Box */}
                <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-400">
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Spoken Navigation Guide</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 pl-1">
                    <li><kbd>Tab</kbd> / <kbd>Shift+Tab</kbd>: Navigate through links, buttons, inputs, and cards to hear them read aloud.</li>
                    <li><strong>Mouse Hover</strong>: Move pointer over controls to hear their labels announced automatically.</li>
                    <li><kbd>Alt + H</kbd> / <kbd>Alt + Shift + H</kbd>: Jump forward and backward through document headings.</li>
                    <li><kbd>Alt + Arrow Down</kbd> / <kbd>Alt + Arrow Up</kbd>: Read next or previous content blocks and summaries.</li>
                    <li><kbd>Escape</kbd> or <kbd>Alt + S</kbd>: Instantly cancel and silence speech.</li>
                  </ul>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
            <div>
              <div id="profile-label-timer" className="font-bold text-sm text-slate-900 dark:text-white">Timer Audio Announcements</div>
              <div className="text-xs text-slate-600 dark:text-slate-400">Spoken updates every 5 minutes and at 5m/1m warnings</div>
            </div>
            <button
              role="switch"
              aria-checked={timerAnnouncement}
              aria-labelledby="profile-label-timer"
              onClick={() => setTimerAnnouncement(!timerAnnouncement)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 ${
                timerAnnouncement ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  timerAnnouncement ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
            <div>
              <div id="profile-label-voice-to-text" className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Mic className="w-4 h-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                <span>Voice-to-Text Dictation (Blind Mode)</span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Speak exam answers hands-free, pick options by voice, or say &ldquo;read my answer&rdquo; during exams
              </div>
            </div>
            <button
              role="switch"
              aria-checked={voiceToTextEnabled}
              aria-labelledby="profile-label-voice-to-text"
              onClick={() => setVoiceToTextEnabled(!voiceToTextEnabled)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 shrink-0 ${
                voiceToTextEnabled ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  voiceToTextEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
            <div>
              <div id="profile-label-motion" className="font-bold text-sm text-slate-900 dark:text-white">Reduced Motion</div>
              <div className="text-xs text-slate-600 dark:text-slate-400">Minimizes animated transitions and eliminates vestibular triggers</div>
            </div>
            <button
              role="switch"
              aria-checked={reducedMotion}
              aria-labelledby="profile-label-motion"
              onClick={() => setReducedMotion(!reducedMotion)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:ring-2 focus:ring-indigo-500 ${
                reducedMotion ? 'bg-indigo-700' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  reducedMotion ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>
      </div>

      {/* Live Preview of Questions with Current Accommodations */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center justify-between">
          <span>Live Examination Preview with Your Accommodations</span>
          <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950 px-3 py-1 rounded-full border border-indigo-200 dark:border-indigo-800">
            Theme: {theme} | Scale: {fontSize}
          </span>
        </h2>
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">Question 1 (5 Marks)</span>
            {ttsEnabled && (
              <button
                onClick={() => speakText("Solve the recurrence relation using the Master Theorem:")}
                className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" /> Listen
              </button>
            )}
          </div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            Solve the recurrence relation using the Master Theorem:
          </p>
          <div className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
            <MathRenderer
              latex="T(n) = 2T\left(\frac{n}{2}\right) + O(n)"
              displayMode={true}
              speechText="T of n equals 2 times T of n over 2 plus Big-O of n"
            />
          </div>
        </div>
      </section>

      {/* Save Button */}
      <div className="flex justify-end pt-4">
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-8 py-3.5 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-sm rounded-xl shadow-lg transition-all focus:ring-4 focus:ring-indigo-300 flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" aria-hidden="true" />
          {saving ? 'Saving...' : 'Save Accessibility Profile'}
        </button>
      </div>
    </div>
  );
};
