import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { speechService } from './speechService';
import { Volume2, VolumeX, Pause, Play, HelpCircle } from 'lucide-react';

export const SpeechController: React.FC = () => {
  const location = useLocation();
  const {
    ttsEnabled,
    category,
    speechRate,
    speechVolume,
    speechVoice,
    speechLang,
    stopSpeaking,
    isSpeaking,
    isPaused,
    pauseSpeaking,
    resumeSpeaking,
  } = useAccessibility();

  // Sync speechService config whenever context states change
  useEffect(() => {
    speechService.setConfig({
      enabled: ttsEnabled,
      rate: speechRate,
      volume: speechVolume,
      voiceURI: speechVoice,
      lang: speechLang,
      screenReaderOpt: category === 'blind' && !ttsEnabled,
    });
  }, [ttsEnabled, speechRate, speechVolume, speechVoice, speechLang, category]);

  // Handle route change announcements
  useEffect(() => {
    speechService.handleRouteChange(location.pathname);
  }, [location.pathname]);

  // Global event listeners for Keyboard and Mouse automatic speech
  useEffect(() => {
    if (!ttsEnabled) {
      speechService.stop();
      return;
    }

    const handleFocusIn = (e: FocusEvent) => {
      if (e.target && e.target instanceof HTMLElement) {
        speechService.handleFocus(e.target);
      }
    };

    const handleMouseOver = (e: MouseEvent) => {
      if (e.target && e.target instanceof HTMLElement) {
        speechService.handleMouseOver(e.target);
      }
    };

    const handleClick = (e: MouseEvent) => {
      if (e.target && e.target instanceof HTMLElement) {
        speechService.handleClick(e.target);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape or Alt+S: immediately silence/cancel speech
      if (e.key === 'Escape' || (e.altKey && e.key.toLowerCase() === 's')) {
        speechService.stop();
        return;
      }

      // Avoid interrupting typing inside text inputs, textareas, or code editors
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.getAttribute('contenteditable') === 'true');

      if (isTyping && !e.altKey) {
        return;
      }

      // Alt + H / Alt + Shift + H: Navigate Headings
      if (e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        speechService.navigateHeading(e.shiftKey ? 'prev' : 'next');
        return;
      }

      // Alt + ArrowDown / Alt + ArrowUp: Navigate Readable Content Blocks
      if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        speechService.readContentBlock(e.key === 'ArrowDown' ? 'next' : 'prev');
        return;
      }

      // Alt + R: Read active main content intro
      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        speechService.readCurrentMainContent();
        return;
      }
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('mouseover', handleMouseOver, true);
    document.addEventListener('click', handleClick, true);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('mouseover', handleMouseOver, true);
      document.removeEventListener('click', handleClick, true);
      window.removeEventListener('keydown', handleKeyDown);
      speechService.stop();
    };
  }, [ttsEnabled]);

  if (!ttsEnabled) return null;

  return (
    <aside
      aria-label="Speech Synthesis Status Bar"
      className="fixed bottom-5 left-5 z-40 flex items-center gap-2 px-3.5 py-2 bg-slate-900/90 dark:bg-slate-950/90 backdrop-blur-md text-white text-xs font-semibold rounded-full shadow-lg border border-teal-500/40"
    >
      <div className="flex items-center gap-1.5 text-teal-400">
        <Volume2 className={`w-4 h-4 ${isSpeaking ? 'animate-pulse text-teal-300' : ''}`} aria-hidden="true" />
        <span className="font-bold">Speech Active</span>
      </div>

      <div className="h-3 w-px bg-slate-700 mx-1" aria-hidden="true" />

      {/* Spoken status control buttons */}
      {isSpeaking && (
        <button
          onClick={() => (isPaused ? resumeSpeaking() : pauseSpeaking())}
          className="p-1 hover:text-teal-300 focus:ring-2 focus:ring-teal-400 rounded"
          aria-label={isPaused ? 'Resume speech' : 'Pause speech'}
          title={isPaused ? 'Resume speech' : 'Pause speech'}
        >
          {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        </button>
      )}

      <button
        onClick={stopSpeaking}
        className="px-2 py-0.5 bg-slate-800 hover:bg-rose-950 hover:text-rose-300 text-slate-300 rounded text-[11px] font-bold border border-slate-700 hover:border-rose-500/50 transition-colors focus:ring-2 focus:ring-teal-400"
        aria-label="Stop reading aloud (Escape)"
        title="Stop speaking immediately (Shortcut: Esc or Alt+S)"
      >
        <span className="flex items-center gap-1">
          <VolumeX className="w-3 h-3 text-rose-400" aria-hidden="true" />
          <span>Stop (Esc)</span>
        </span>
      </button>

      <span className="hidden sm:inline text-[10px] text-slate-400 font-mono ml-1" title="Shortcuts: Alt+H for headings, Alt+R to read content">
        Alt+H: Headings
      </span>
    </aside>
  );
};
