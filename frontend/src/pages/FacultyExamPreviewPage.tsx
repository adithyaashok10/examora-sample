import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { Exam, Question } from '../types';
import { MathRenderer, latexToAccessibleSpeech } from '../components/MathRenderer';
import { voiceRecognitionService, parseSpokenExamInput } from '../accessibility/voiceRecognitionService';
import {
  ArrowLeft, Eye, Volume2, ShieldAlert, Sparkles,
  CheckCircle2, AlertTriangle, HelpCircle, ZoomIn, ZoomOut,
  Maximize2, Play, Square, Layers, Palette, Compass, RefreshCw, Mic, MicOff
} from 'lucide-react';

type PreviewMode = 'blind' | 'low_vision' | 'color_blind' | 'standard';
type ColorBlindFilter = 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia' | 'achromatopsia';

export const FacultyExamPreviewPage: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();

  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState<number>(0);

  // Preview Mode State
  const [previewMode, setPreviewMode] = useState<PreviewMode>('blind');
  const [colorBlindFilter, setColorBlindFilter] = useState<ColorBlindFilter>('deuteranopia');

  // Low Vision Accommodations
  const [fontScale, setFontScale] = useState<number>(150); // percentage (100 - 200)
  const [lowVisionTheme, setLowVisionTheme] = useState<'high_contrast' | 'yellow_black' | 'black_yellow' | 'dark'>('high_contrast');
  const [rulerActive, setRulerActive] = useState<boolean>(true);
  const [rulerY, setRulerY] = useState<number>(200);

  // Screen Reader Speech Synthesis & Voice-to-Text Simulation
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [speechTranscript, setSpeechTranscript] = useState<string>('');
  const [speechLog, setSpeechLog] = useState<string[]>([]);
  const [previewVoiceToText, setPreviewVoiceToText] = useState<boolean>(true);
  const [previewVoiceListening, setPreviewVoiceListening] = useState<boolean>(false);
  const [previewVoiceInterim, setPreviewVoiceInterim] = useState<string>('');
  const [sampleAnswers, setSampleAnswers] = useState<Record<number, { selectedLabel?: string; text?: string }>>({});
  const sampleAnswersRef = useRef(sampleAnswers);
  sampleAnswersRef.current = sampleAnswers;
  const synthRef = useRef<SpeechSynthesis | null>(null);

  useEffect(() => {
    const unsub = voiceRecognitionService.subscribe((st) => {
      setPreviewVoiceListening(st.listening);
      setPreviewVoiceInterim(st.interimTranscript);
    });
    return () => {
      unsub();
      voiceRecognitionService.stop();
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      synthRef.current = window.speechSynthesis;
    }
    return () => {
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!examId) return;
    const fetchExam = async () => {
      try {
        const examData = await api.getExam(parseInt(examId));
        setExam(examData);
        const qData = await api.getExamQuestions(parseInt(examId));
        setQuestions(qData);
      } catch (err: any) {
        alert(err.message || 'Failed to load examination for preview.');
      } finally {
        setLoading(false);
      }
    };
    fetchExam();
  }, [examId]);

  const activeQuestion = questions[activeQuestionIdx];

  // Synthesize acoustic screen reader simulation for the current question
  const generateScreenReaderReadout = (q?: Question): string => {
    if (!q) return '';
    const parts: string[] = [];
    parts.push(`Question number ${q.question_number} of ${questions.length}.`);
    parts.push(`Worth ${q.marks} marks.`);
    parts.push(`Question type: ${q.question_type.toUpperCase()}.`);
    parts.push(`Prompt: ${q.question_text}.`);

    if (q.latex_content) {
      parts.push(`Mathematical equation: ${latexToAccessibleSpeech(q.latex_content)}.`);
    }

    if (q.image_url) {
      if (q.image_alt_text && q.image_alt_text.trim()) {
        parts.push(`Image Description: ${q.image_alt_text}.`);
      } else {
        parts.push(`Accessibility alert: Image is missing alternative text.`);
      }
    }

    if (q.diagram_description) {
      parts.push(`Diagram structural overview: ${q.diagram_description}.`);
    }

    if (q.table_data && q.table_data.headers) {
      parts.push(`Data table with ${q.table_data.headers.length} columns: ${q.table_data.headers.join(', ')}.`);
    }

    if (q.question_type === 'mcq' && q.options && q.options.length > 0) {
      parts.push(`Radio group with ${q.options.length} options:`);
      q.options.forEach((opt) => {
        parts.push(`Option ${opt.option_label}: ${opt.option_text}.`);
      });
    }

    return parts.join(' ');
  };

  useEffect(() => {
    if (activeQuestion) {
      const readout = generateScreenReaderReadout(activeQuestion);
      setSpeechTranscript(readout);
    }
  }, [activeQuestion, questions.length]);

  const speakCurrentReadout = () => {
    if (!synthRef.current || !speechTranscript) return;
    synthRef.current.cancel();

    const utterance = new SpeechSynthesisUtterance(speechTranscript);
    utterance.rate = 0.95;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    synthRef.current.speak(utterance);
    setSpeechLog((prev) => [
      `[${new Date().toLocaleTimeString()}] Q${activeQuestion?.question_number}: Readout triggered`,
      ...prev.slice(0, 9)
    ]);
  };

  const stopSpeaking = () => {
    if (synthRef.current) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    }
  };

  const speakWrittenPreviewAnswer = () => {
    if (!activeQuestion) return;
    const ans = sampleAnswersRef.current[activeQuestion.id];
    let msg = '';
    if (activeQuestion.question_type === 'mcq') {
      const opt = activeQuestion.options?.find((o) => o.option_label === ans?.selectedLabel);
      msg = opt
        ? `Selected answer for Question ${activeQuestion.question_number} is Option ${opt.option_label}: ${opt.option_text}.`
        : `No option selected yet for Question ${activeQuestion.question_number}.`;
    } else {
      const txt = (ans?.text || '').trim();
      msg = txt
        ? `Written answer for Question ${activeQuestion.question_number} is: ${txt}`
        : `No answer has been written yet for Question ${activeQuestion.question_number}.`;
    }

    if (synthRef.current) {
      synthRef.current.cancel();
      const utterance = new SpeechSynthesisUtterance(msg);
      utterance.rate = 0.95;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      synthRef.current.speak(utterance);
    }
    setSpeechLog((prev) => [
      `[${new Date().toLocaleTimeString()}] Q${activeQuestion.question_number}: ${msg}`,
      ...prev.slice(0, 9),
    ]);
  };

  const togglePreviewVoiceDictation = () => {
    if (!previewVoiceToText || !activeQuestion) return;
    if (previewVoiceListening) {
      voiceRecognitionService.stop();
      return;
    }
    voiceRecognitionService.start((spokenText) => {
      const parsed = parseSpokenExamInput(spokenText, activeQuestion.question_type === 'mcq');
      if (parsed.type === 'read_answer') {
        speakWrittenPreviewAnswer();
        return;
      }
      if (parsed.type === 'clear_answer') {
        setSampleAnswers((prev) => ({ ...prev, [activeQuestion.id]: {} }));
        return;
      }
      if (parsed.type === 'select_option') {
        setSampleAnswers((prev) => ({
          ...prev,
          [activeQuestion.id]: { ...prev[activeQuestion.id], selectedLabel: parsed.label },
        }));
        return;
      }
      if (parsed.type === 'dictation_text') {
        setSampleAnswers((prev) => {
          const existing = (prev[activeQuestion.id]?.text || '').trim();
          const nextText = existing ? `${existing} ${parsed.text}` : parsed.text;
          return { ...prev, [activeQuestion.id]: { ...prev[activeQuestion.id], text: nextText } };
        });
      }
    });
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="font-bold text-slate-600 dark:text-slate-400">Loading Student-View Preview...</p>
      </div>
    );
  }

  // Filter Styles for Color Vision Deficiencies
  const getColorBlindFilterStyle = (): React.CSSProperties => {
    if (previewMode !== 'color_blind') return {};
    switch (colorBlindFilter) {
      case 'deuteranopia':
        // Simulates green cone deficiency
        return { filter: 'url(#deuteranopia-filter)' };
      case 'protanopia':
        // Simulates red cone deficiency
        return { filter: 'url(#protanopia-filter)' };
      case 'tritanopia':
        // Simulates blue cone deficiency
        return { filter: 'url(#tritanopia-filter)' };
      case 'achromatopsia':
        // Monochromacy (greyscale)
        return { filter: 'grayscale(100%) contrast(110%)' };
      default:
        return {};
    }
  };

  // Low Vision Theme Classes
  const getLowVisionClasses = (): string => {
    if (previewMode !== 'low_vision') return '';
    switch (lowVisionTheme) {
      case 'yellow_black':
        return 'bg-black text-[#FFFF00] border-[#FFFF00] font-bold';
      case 'black_yellow':
        return 'bg-[#FFFF00] text-black border-black font-bold';
      case 'high_contrast':
        return 'bg-black text-white border-white font-bold';
      case 'dark':
        return 'bg-slate-950 text-slate-100 border-slate-700';
      default:
        return '';
    }
  };

  return (
    <div
      className="max-w-7xl mx-auto px-4 py-8 space-y-6"
      onMouseMove={(e) => {
        if (previewMode === 'low_vision' && rulerActive) {
          setRulerY(e.clientY);
        }
      }}
    >
      {/* SVG Color Deficiency Simulation Filter Definitions */}
      <svg className="hidden" aria-hidden="true">
        <defs>
          {/* Deuteranopia (Green-blindness) matrix */}
          <filter id="deuteranopia-filter">
            <feColorMatrix
              type="matrix"
              values="0.625, 0.375, 0,   0, 0
                      0.70,  0.30,  0,   0, 0
                      0,     0.30,  0.70,0, 0
                      0,     0,     0,   1, 0"
            />
          </filter>
          {/* Protanopia (Red-blindness) matrix */}
          <filter id="protanopia-filter">
            <feColorMatrix
              type="matrix"
              values="0.567, 0.433, 0,     0, 0
                      0.558, 0.442, 0,     0, 0
                      0,     0.242, 0.758, 0, 0
                      0,     0,     0,     1, 0"
            />
          </filter>
          {/* Tritanopia (Blue-blindness) matrix */}
          <filter id="tritanopia-filter">
            <feColorMatrix
              type="matrix"
              values="0.95, 0.05,  0,     0, 0
                      0,    0.433, 0.567, 0, 0
                      0,    0.475, 0.525, 0, 0
                      0,    0,     0,     1, 0"
            />
          </filter>
        </defs>
      </svg>

      {/* Reading Ruler Guide Line Overlay for Low Vision */}
      {previewMode === 'low_vision' && rulerActive && (
        <div
          className="fixed left-0 right-0 pointer-events-none z-50 border-y-2 border-amber-400 bg-amber-400/15"
          style={{
            top: `${rulerY - 24}px`,
            height: '48px',
            backdropFilter: 'contrast(120%)'
          }}
          aria-hidden="true"
        />
      )}

      {/* Top Breadcrumb & Disclaimer */}
      <div>
        <Link
          to={`/faculty/exams/${examId}/review`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-700 dark:hover:text-indigo-400 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Accessibility Review
        </Link>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
              <Eye className="w-8 h-8 text-indigo-700 dark:text-indigo-400" />
              Student-View Accessibility Preview
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {exam?.title} &bull; {exam?.subject} ({questions.length} Questions)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={`/faculty/exams/${examId}/edit`}
              className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 text-slate-800 dark:text-white text-xs font-bold rounded-xl shadow-sm"
            >
              Edit Questions
            </Link>
            <Link
              to={`/faculty/exams/${examId}/review`}
              className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl shadow-sm"
            >
              Audit Report
            </Link>
          </div>
        </div>
      </div>

      {/* Mandatory Simulated Preview Disclaimer (Requirement 9 & 13) */}
      <div role="region" aria-label="Simulated Preview Notice" className="p-4 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-800 rounded-2xl flex items-start gap-3 text-indigo-900 dark:text-indigo-200 text-xs">
        <Compass className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-extrabold uppercase tracking-wider text-[11px] text-indigo-800 dark:text-indigo-300">
            Simulated Accessibility Preview Engine
          </p>
          <p>
            This multi-modal simulator models how students with visual impairments experience the examination.
            <strong> Note:</strong> A simulated preview is an inspection aid and does not constitute official WCAG certification or replace verification with certified assistive technologies (NVDA, JAWS, VoiceOver) and real students.
          </p>
        </div>
      </div>

      {/* Simulation Persona Selector Toolbar */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-slate-400 mr-2">
            Simulated Persona:
          </span>

          <button
            onClick={() => setPreviewMode('blind')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${previewMode === 'blind'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>Blind (Screen Reader & Audio)</span>
          </button>

          <button
            onClick={() => setPreviewMode('low_vision')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${previewMode === 'low_vision'
              ? 'bg-amber-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
          >
            <ZoomIn className="w-4 h-4" />
            <span>Low Vision (Large Font & Themes)</span>
          </button>

          <button
            onClick={() => setPreviewMode('color_blind')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${previewMode === 'color_blind'
              ? 'bg-indigo-700 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
          >
            <Palette className="w-4 h-4" />
            <span>Color Blindness (CVD Filters)</span>
          </button>

          <button
            onClick={() => setPreviewMode('standard')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${previewMode === 'standard'
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-md'
              : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
          >
            <span>Standard Baseline View</span>
          </button>
        </div>

        {/* Mode-Specific Sub-Controls */}
        {previewMode === 'color_blind' && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">Deficiency:</span>
            <select
              value={colorBlindFilter}
              onChange={(e) => setColorBlindFilter(e.target.value as ColorBlindFilter)}
              className="p-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value="deuteranopia">Deuteranopia (Green-Blind / 6% population)</option>
              <option value="protanopia">Protanopia (Red-Blind / 2% population)</option>
              <option value="tritanopia">Tritanopia (Blue-Yellow Blind)</option>
              <option value="achromatopsia">Achromatopsia (Monochrome / Grayscale)</option>
            </select>
          </div>
        )}

        {previewMode === 'low_vision' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-500">Scale:</span>
              <button
                onClick={() => setFontScale((prev) => Math.max(100, prev - 25))}
                className="p-1.5 bg-slate-100 dark:bg-slate-700 rounded-lg hover:bg-slate-200 text-xs font-bold"
                title="Decrease font scale"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-black w-12 text-center">{fontScale}%</span>
              <button
                onClick={() => setFontScale((prev) => Math.min(225, prev + 25))}
                className="p-1.5 bg-slate-100 dark:bg-slate-700 rounded-lg hover:bg-slate-200 text-xs font-bold"
                title="Increase font scale"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <select
              value={lowVisionTheme}
              onChange={(e) => setLowVisionTheme(e.target.value as any)}
              className="p-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value="yellow_black">Yellow on Black (High Legibility)</option>
              <option value="black_yellow">Black on Yellow</option>
              <option value="high_contrast">High Contrast White on Black</option>
              <option value="dark">Deep Charcoal Dark</option>
            </select>

            <button
              onClick={() => setRulerActive(!rulerActive)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${rulerActive
                ? 'bg-amber-100 border-amber-400 text-amber-900 font-black'
                : 'bg-slate-100 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                }`}
            >
              Reading Ruler: {rulerActive ? 'ON' : 'OFF'}
            </button>
          </div>
        )}

        {previewMode === 'blind' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={previewVoiceToText}
              onClick={() => {
                const next = !previewVoiceToText;
                setPreviewVoiceToText(next);
                if (!next && previewVoiceListening) voiceRecognitionService.stop();
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border ${previewVoiceToText
                ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-600 text-indigo-900 dark:text-indigo-200'
                : 'bg-slate-100 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                }`}
            >
              {previewVoiceToText ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>Voice-to-Text: {previewVoiceToText ? 'ON' : 'OFF'}</span>
            </button>

            {!isSpeaking ? (
              <button
                onClick={speakCurrentReadout}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Simulate Speech Synthesis</span>
              </button>
            ) : (
              <button
                onClick={stopSpeaking}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm animate-pulse"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Speech</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Preview Container with Simulated Filter */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Question Paper Content Simulated */}
        <div
          className="lg:col-span-2 space-y-6"
          style={getColorBlindFilterStyle()}
        >
          {questions.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <p className="text-sm font-bold text-slate-500">No questions found in this examination.</p>
            </div>
          ) : (
            <div
              className={`p-8 rounded-2xl border shadow-soft transition-all ${previewMode === 'low_vision'
                ? getLowVisionClasses()
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
                }`}
              style={{
                fontSize: previewMode === 'low_vision' ? `${fontScale}%` : '100%',
                lineHeight: previewMode === 'low_vision' ? '1.8' : '1.6'
              }}
            >
              {/* Question Header & Points */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700/50 mb-6">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 font-black text-xs uppercase tracking-wider rounded-lg">
                    Question {activeQuestion?.question_number} of {questions.length}
                  </span>
                  <span className="text-xs font-bold text-slate-400 capitalize">
                    {activeQuestion?.question_type}
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-500">
                  {activeQuestion?.marks} Marks
                </span>
              </div>

              {/* Question Prompt */}
              <div className="space-y-4">
                <div className="font-semibold">
                  {activeQuestion?.question_text}
                </div>

                {/* Mathematical Formula Preview */}
                {activeQuestion?.latex_content && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 my-4">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block mb-2">
                      Mathematical Expression (KaTeX + Phonetic Translation):
                    </span>
                    <MathRenderer latex={activeQuestion.latex_content} displayMode={true} />
                  </div>
                )}

                {/* Visual Image & Alt Text Inspection */}
                {activeQuestion?.image_url && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                      Visual Content & Alt Text Inspection:
                    </span>
                    <img
                      src={activeQuestion.image_url}
                      alt={activeQuestion.image_alt_text || ''}
                      className="max-h-60 rounded-xl border object-contain bg-white mx-auto"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150" viewBox="0 0 300 150"><rect width="300" height="150" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="12" fill="%2364748b">Exam Visual Diagram</text></svg>';
                      }}
                    />
                    <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border text-xs">
                      <strong className="text-slate-600 dark:text-slate-300">Alternative Text:</strong>{' '}
                      {activeQuestion.image_alt_text ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          "{activeQuestion.image_alt_text}"
                        </span>
                      ) : (
                        <span className="text-rose-600 font-bold">
                          [CRITICAL: Missing Alternative Text]
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Diagram Description */}
                {activeQuestion?.diagram_description && (
                  <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
                    <strong>Diagram Structured Overview:</strong> {activeQuestion.diagram_description}
                  </div>
                )}

                {/* Data Table */}
                {activeQuestion?.table_data && (
                  <div className="overflow-x-auto my-4">
                    <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                      {activeQuestion.table_data.headers && (
                        <thead className="bg-slate-100 dark:bg-slate-900 font-bold">
                          <tr>
                            {activeQuestion.table_data.headers.map((h: string, idx: number) => (
                              <th key={idx} scope="col" className="p-2.5 border-b">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {(activeQuestion.table_data.rows || []).map((row: any[], rIdx: number) => (
                          <tr key={rIdx} className="border-b last:border-0">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="p-2.5">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Multiple Choice Options with Dual-Coded Identifiers */}
                {activeQuestion?.question_type === 'mcq' && activeQuestion.options && (
                  <div className="space-y-3 pt-2">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                      Selectable Options:
                    </span>
                    {activeQuestion.options.map((opt) => (
                      <label
                        key={opt.id || opt.option_label}
                        className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${previewMode === 'low_vision'
                          ? 'border-current'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                          }`}
                      >
                        <input
                          type="radio"
                          name={`preview-q-${activeQuestion.id}`}
                          checked={sampleAnswers[activeQuestion.id]?.selectedLabel === opt.option_label}
                          onChange={() =>
                            setSampleAnswers((prev) => ({
                              ...prev,
                              [activeQuestion.id]: { ...prev[activeQuestion.id], selectedLabel: opt.option_label },
                            }))
                          }
                          className="mt-1 text-indigo-700 focus:ring-indigo-500"
                        />
                        <div className="flex-1">
                          <span className="font-black mr-2">Option {opt.option_label}:</span>
                          <span>{opt.option_text}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {/* Simulated Student Answer Input, Voice-to-Text & Readout Verification */}
                {activeQuestion && (
                  <div className="mt-6 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Simulated Student Response (Blind / Voice-to-Text Test)
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {previewVoiceToText && (
                          <button
                            type="button"
                            onClick={togglePreviewVoiceDictation}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${previewVoiceListening
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                              }`}
                          >
                            {previewVoiceListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                            <span>{previewVoiceListening ? 'Stop Dictation' : 'Dictate Sample Answer'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={speakWrittenPreviewAnswer}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Read Answer Aloud</span>
                        </button>
                      </div>
                    </div>

                    {activeQuestion.question_type !== 'mcq' && (
                      <textarea
                        rows={3}
                        aria-label="Simulated student response input"
                        value={sampleAnswers[activeQuestion.id]?.text || ''}
                        onChange={(e) =>
                          setSampleAnswers((prev) => ({
                            ...prev,
                            [activeQuestion.id]: { ...prev[activeQuestion.id], text: e.target.value },
                          }))
                        }
                        placeholder={
                          previewVoiceToText
                            ? 'Type or click Dictate Sample Answer to simulate student voice input...'
                            : 'Voice-to-Text is OFF. Type a sample answer to test Read Answer Aloud...'
                        }
                        className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    )}
                    {previewVoiceListening && (
                      <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        Listening... {previewVoiceInterim ? `"${previewVoiceInterim}"` : 'Speak response or say "read my answer"'}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Question Navigation Buttons */}
              <div className="flex items-center justify-between pt-8 border-t border-slate-200 dark:border-slate-700/50 mt-8">
                <button
                  onClick={() => setActiveQuestionIdx((prev) => Math.max(0, prev - 1))}
                  disabled={activeQuestionIdx === 0}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold disabled:opacity-40"
                >
                  &larr; Previous Question
                </button>

                <div className="text-xs font-bold text-slate-400">
                  {activeQuestionIdx + 1} of {questions.length}
                </div>

                <button
                  onClick={() => setActiveQuestionIdx((prev) => Math.min(questions.length - 1, prev + 1))}
                  disabled={activeQuestionIdx === questions.length - 1}
                  className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold disabled:opacity-40"
                >
                  Next Question &rarr;
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Col: Inspection Side Panel & Acoustic Transcript */}
        <div className="space-y-6">
          {/* Question Jump Palette */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
              Question Navigator ({questions.length})
            </h2>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => (
                <button
                  key={q.id}
                  onClick={() => setActiveQuestionIdx(idx)}
                  className={`p-2.5 rounded-xl text-xs font-black transition-all ${idx === activeQuestionIdx
                    ? 'bg-indigo-700 text-white shadow-md'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                >
                  Q{q.question_number}
                </button>
              ))}
            </div>
          </div>

          {/* Screen Reader Phonetic Transcript Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4" />
                Screen Reader Acoustic Transcript
              </h2>
              {isSpeaking && (
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500" />
                </span>
              )}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Simulates the phonetic text string announced by NVDA, JAWS, or VoiceOver synthesizers:
            </p>

            <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 font-mono text-xs text-slate-800 dark:text-slate-200 leading-relaxed max-h-56 overflow-y-auto">
              {speechTranscript || 'Select a question to inspect speech synthesis.'}
            </div>

            <div className="flex items-center gap-2">
              {!isSpeaking ? (
                <button
                  onClick={speakCurrentReadout}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Speak Out Loud
                </button>
              ) : (
                <button
                  onClick={stopSpeaking}
                  className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5" /> Stop Speaking
                </button>
              )}
            </div>
          </div>

          {/* Accessibility Verification Checklist */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-soft space-y-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
              Faculty Inspection Checklist
            </h2>

            <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Question numbering is sequential and continuous.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Equations read aloud with clear English phonetic syntax.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Diagrams and charts convey structure without color dependence.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Content remains legible and unbroken under 175% text zoom.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
