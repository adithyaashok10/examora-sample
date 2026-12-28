import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AccessibilityCategory, AccessibilityProfile } from '../types';
import { api } from '../services/api';
import { useAuth } from './AuthContext';
import { speechService } from '../accessibility/speechService';

interface AccessibilityContextType {
  category: AccessibilityCategory;
  fontSize: 'normal' | 'large' | 'x-large' | 'xx-large';
  fontSpacing: 'normal' | 'relaxed' | 'wide';
  theme: 'light' | 'dark' | 'high-contrast' | 'yellow-black' | 'black-yellow';
  zoomLevel: number;
  readingRuler: boolean;
  highContrast: boolean;
  ttsEnabled: boolean;
  voiceToTextEnabled: boolean;
  timerAnnouncement: boolean;
  reducedMotion: boolean;

  // Global Speech Settings
  speechRate: number;
  speechVolume: number;
  speechPitch: number;
  speechVoice: string;
  speechLang: string;
  availableVoices: SpeechSynthesisVoice[];
  isSpeaking: boolean;
  isPaused: boolean;

  setCategory: (c: AccessibilityCategory) => void;
  setFontSize: (size: 'normal' | 'large' | 'x-large' | 'xx-large') => void;
  setFontSpacing: (spacing: 'normal' | 'relaxed' | 'wide') => void;
  setTheme: (t: 'light' | 'dark' | 'high-contrast' | 'yellow-black' | 'black-yellow') => void;
  setZoomLevel: (z: number) => void;
  setReadingRuler: (active: boolean) => void;
  setHighContrast: (active: boolean) => void;
  setTtsEnabled: (active: boolean) => void;
  setVoiceToTextEnabled: (active: boolean) => void;
  setTimerAnnouncement: (active: boolean) => void;
  setReducedMotion: (active: boolean) => void;

  setSpeechRate: (rate: number) => void;
  setSpeechVolume: (volume: number) => void;
  setSpeechPitch: (pitch: number) => void;
  setSpeechVoice: (voiceURI: string) => void;
  setSpeechLang: (lang: string) => void;
  speakText: (text: string, options?: { priority?: 'normal' | 'high'; interrupt?: boolean }) => void;
  stopSpeaking: () => void;
  pauseSpeaking: () => void;
  resumeSpeaking: () => void;
  testVoice: () => void;
  announce: (message: string, priority?: 'polite' | 'assertive') => void;

  saveProfileToBackend: () => Promise<void>;
  applyPresetCategory: (category: AccessibilityCategory) => void;
}

const AccessibilityContext = createContext<AccessibilityContextType | undefined>(undefined);

export const AccessibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();

  const [category, setCategory] = useState<AccessibilityCategory>('none');
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'x-large' | 'xx-large'>('normal');
  const [fontSpacing, setFontSpacing] = useState<'normal' | 'relaxed' | 'wide'>('normal');
  const [theme, setTheme] = useState<'light' | 'dark' | 'high-contrast' | 'yellow-black' | 'black-yellow'>('light');
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [readingRuler, setReadingRuler] = useState<boolean>(false);
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const [ttsEnabled, setTtsEnabledState] = useState<boolean>(false);
  const [voiceToTextEnabled, setVoiceToTextEnabledState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('examora_voice_to_text') === 'true';
    } catch {
      return false;
    }
  });
  const [voiceToTextExplicitlyDisabled, setVoiceToTextExplicitlyDisabled] = useState<boolean>(false);
  const [timerAnnouncement, setTimerAnnouncement] = useState<boolean>(true);
  const [ttsExplicitlyDisabled, setTtsExplicitlyDisabled] = useState<boolean>(false);

  // Global Speech Settings
  const [speechRate, setSpeechRateState] = useState<number>(1.0);
  const [speechVolume, setSpeechVolumeState] = useState<number>(1.0);
  const [speechPitch, setSpeechPitchState] = useState<number>(1.0);
  const [speechVoice, setSpeechVoiceState] = useState<string>('');
  const [speechLang, setSpeechLangState] = useState<string>('en-US');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  // Load voices and subscribe to speechService state
  useEffect(() => {
    speechService.init();
    setAvailableVoices(speechService.getVoices());

    const unsubscribe = speechService.subscribe((speaking, paused) => {
      setIsSpeaking(speaking);
      setIsPaused(paused);
    });

    const cfg = speechService.getConfig();
    setSpeechRateState(cfg.rate);
    setSpeechVolumeState(cfg.volume);
    setSpeechPitchState(cfg.pitch);
    setSpeechVoiceState(cfg.voiceURI);
    setSpeechLangState(cfg.lang);
    if (cfg.enabled) {
      setTtsEnabledState(true);
    }

    // Refresh voices after a short delay (for browser async load)
    const timer = setTimeout(() => {
      setAvailableVoices(speechService.getVoices());
    }, 500);

    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  // Set TTS Enabled with immediate service stop and persistence
  const setTtsEnabled = useCallback((active: boolean) => {
    setTtsEnabledState(active);
    if (!active) {
      setTtsExplicitlyDisabled(true);
      speechService.stop();
      speechService.setConfig({ enabled: false });
    } else {
      setTtsExplicitlyDisabled(false);
      speechService.setConfig({ enabled: true });
      speechService.speak('Global text-to-speech enabled.', { priority: 'high', interrupt: true });
    }
  }, []);

  const setVoiceToTextEnabled = useCallback((active: boolean) => {
    setVoiceToTextEnabledState(active);
    setVoiceToTextExplicitlyDisabled(!active);
    try {
      localStorage.setItem('examora_voice_to_text', active ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
    speechService.announce(
      active ? 'Voice-to-text dictation enabled.' : 'Voice-to-text dictation disabled.',
      'polite'
    );
  }, []);

  const setSpeechRate = useCallback((rate: number) => {
    setSpeechRateState(rate);
    speechService.setConfig({ rate });
  }, []);

  const setSpeechVolume = useCallback((volume: number) => {
    setSpeechVolumeState(volume);
    speechService.setConfig({ volume });
  }, []);

  const setSpeechPitch = useCallback((pitch: number) => {
    setSpeechPitchState(pitch);
    speechService.setConfig({ pitch });
  }, []);

  const setSpeechVoice = useCallback((voiceURI: string) => {
    setSpeechVoiceState(voiceURI);
    speechService.setConfig({ voiceURI });
  }, []);

  const setSpeechLang = useCallback((lang: string) => {
    setSpeechLangState(lang);
    speechService.setConfig({ lang });
  }, []);

  const speakText = useCallback(
    (text: string, options?: { priority?: 'normal' | 'high'; interrupt?: boolean }) => {
      speechService.speak(text, options);
    },
    []
  );

  const stopSpeaking = useCallback(() => {
    speechService.stop();
  }, []);

  const pauseSpeaking = useCallback(() => {
    speechService.pause();
  }, []);

  const resumeSpeaking = useCallback(() => {
    speechService.resume();
  }, []);

  const testVoice = useCallback(() => {
    speechService.testVoice();
  }, []);

  const announce = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    speechService.announce(message, priority);
  }, []);

  // Load user profile on login
  useEffect(() => {
    if (isAuthenticated && user?.role === 'student') {
      api
        .getStudentProfile()
        .then((prof) => {
          if (prof) {
            setCategory(prof.category);
            setFontSize(prof.font_size);
            setFontSpacing(prof.font_spacing);
            setTheme(prof.theme);
            setZoomLevel(prof.zoom_level || 1.0);
            setReadingRuler(prof.reading_ruler);
            setHighContrast(prof.high_contrast);
            setTimerAnnouncement(prof.timer_announcement);

            // Blind mode defaults global speech to enabled unless student explicitly disabled it
            if (prof.category === 'blind') {
              if (prof.tts_opt !== false) {
                setTtsEnabledState(true);
                speechService.setConfig({ enabled: true });
              }
            } else {
              setTtsEnabledState(prof.tts_opt);
              speechService.setConfig({ enabled: prof.tts_opt });
            }

            // Restore custom speech and voice-to-text preferences
            const prefs = prof.custom_preferences || {};
            if (prefs.speechRate) setSpeechRate(prefs.speechRate);
            if (prefs.speechVolume) setSpeechVolume(prefs.speechVolume);
            if (prefs.speechPitch) setSpeechPitch(prefs.speechPitch);
            if (prefs.speechVoice) setSpeechVoice(prefs.speechVoice);
            if (prefs.speechLang) setSpeechLang(prefs.speechLang);
            if (prefs.ttsExplicitlyDisabled !== undefined) {
              setTtsExplicitlyDisabled(prefs.ttsExplicitlyDisabled);
            }
            if (prefs.voiceToTextExplicitlyDisabled !== undefined) {
              setVoiceToTextExplicitlyDisabled(Boolean(prefs.voiceToTextExplicitlyDisabled));
            }
            if (prefs.voiceToTextEnabled !== undefined) {
              setVoiceToTextEnabledState(Boolean(prefs.voiceToTextEnabled));
            } else if (prof.category === 'blind' && !prefs.voiceToTextExplicitlyDisabled) {
              setVoiceToTextEnabledState(true);
            }
          }
        })
        .catch(() => {});
    }
  }, [isAuthenticated, user, setSpeechRate, setSpeechVolume, setSpeechPitch, setSpeechVoice, setSpeechLang]);

  // Keep accessibility preferences scoped to active user session. Stop any speech on logout.
  useEffect(() => {
    if (!isAuthenticated) {
      speechService.stop();
      setCategory('none');
      setFontSize('normal');
      setFontSpacing('normal');
      setTheme('light');
      setZoomLevel(1);
      setReadingRuler(false);
      setHighContrast(false);
      setTtsEnabledState(false);
      setVoiceToTextEnabledState(false);
      setVoiceToTextExplicitlyDisabled(false);
      speechService.setConfig({ enabled: false });
      setTimerAnnouncement(true);
      setTtsExplicitlyDisabled(false);
    }
  }, [isAuthenticated]);

  // Apply theme class and CSS variables to document
  useEffect(() => {
    const root = document.documentElement;

    // Remove existing theme classes
    root.classList.remove(
      'dark',
      'theme-high-contrast',
      'theme-yellow-black',
      'theme-black-yellow',
      'mode-blind',
      'mode-low-vision',
      'mode-color-blind'
    );
    if (category === 'blind') root.classList.add('mode-blind');
    if (category === 'low_vision') root.classList.add('mode-low-vision');
    if (category === 'color_blind') root.classList.add('mode-color-blind');

    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'high-contrast') {
      root.classList.add('theme-high-contrast');
    } else if (theme === 'yellow-black') {
      root.classList.add('theme-yellow-black');
    } else if (theme === 'black-yellow') {
      root.classList.add('theme-black-yellow');
    }

    // Reduced motion class
    if (reducedMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }

    // Font size scaling
    const fontSizes = {
      normal: '1rem',
      large: '1.25rem',
      'x-large': '1.5rem',
      'xx-large': '1.875rem',
    };
    root.style.fontSize = fontSizes[fontSize] || '1rem';

    // Letter & word spacing
    const spacings = {
      normal: 'normal',
      relaxed: '0.05em',
      wide: '0.12em',
    };
    root.style.letterSpacing = spacings[fontSpacing] || 'normal';

    // Zoom level
    if (zoomLevel !== 1.0) {
      document.body.style.zoom = `${zoomLevel * 100}%`;
    } else {
      document.body.style.zoom = '100%';
    }
  }, [theme, fontSize, fontSpacing, zoomLevel, reducedMotion, category]);

  const applyPresetCategory = (cat: AccessibilityCategory) => {
    setCategory(cat);
    if (cat === 'blind') {
      setFontSize('large');
      setTheme('high-contrast');
      setHighContrast(true);
      setTimerAnnouncement(true);
      setReadingRuler(false);
      if (!voiceToTextExplicitlyDisabled) {
        setVoiceToTextEnabledState(true);
        try {
          localStorage.setItem('examora_voice_to_text', 'true');
        } catch {
          // ignore
        }
      }
      // Blind mode defaults global speech to enabled unless student explicitly turned it off
      if (!ttsExplicitlyDisabled) {
        setTtsEnabledState(true);
        speechService.setConfig({ enabled: true });
        speechService.speak(
          'Blind accommodation mode enabled. High contrast, keyboard navigation, voice-to-text dictation, and global text to speech activated.',
          { priority: 'high', interrupt: true }
        );
      }
    } else if (cat === 'low_vision') {
      setFontSize('x-large');
      setFontSpacing('relaxed');
      setTheme('high-contrast');
      setZoomLevel(1.25);
      setHighContrast(true);
      setReadingRuler(true);
      setTtsEnabledState(false);
      speechService.setConfig({ enabled: false });
    } else if (cat === 'color_blind') {
      setFontSize('normal');
      setTheme('light');
      setHighContrast(true);
      setReadingRuler(false);
      setTtsEnabledState(false);
      speechService.setConfig({ enabled: false });
      setFontSpacing('relaxed');
    } else {
      setFontSize('normal');
      setFontSpacing('normal');
      setTheme('light');
      setZoomLevel(1.0);
      setHighContrast(false);
      setReadingRuler(false);
      setTtsEnabledState(false);
      setVoiceToTextEnabledState(false);
      speechService.setConfig({ enabled: false });
      setFontSpacing('normal');
    }
  };

  const saveProfileToBackend = async () => {
    if (isAuthenticated && user?.role === 'student') {
      await api.updateStudentProfile({
        category,
        font_size: fontSize,
        font_spacing: fontSpacing,
        theme,
        zoom_level: zoomLevel,
        high_contrast: highContrast,
        reading_ruler: readingRuler,
        tts_opt: ttsEnabled,
        timer_announcement: timerAnnouncement,
        custom_preferences: {
          speechRate,
          speechVolume,
          speechPitch,
          speechVoice,
          speechLang,
          ttsExplicitlyDisabled,
          voiceToTextEnabled,
          voiceToTextExplicitlyDisabled,
        },
      });
      announce('Accessibility profile and speech preferences saved successfully.', 'polite');
    }
  };

  return (
    <AccessibilityContext.Provider
      value={{
        category,
        fontSize,
        fontSpacing,
        theme,
        zoomLevel,
        readingRuler,
        highContrast,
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
        isSpeaking,
        isPaused,
        setCategory,
        setFontSize,
        setFontSpacing,
        setTheme,
        setZoomLevel,
        setReadingRuler,
        setHighContrast,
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
        pauseSpeaking,
        resumeSpeaking,
        testVoice,
        announce,
        saveProfileToBackend,
        applyPresetCategory,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
};

export const useAccessibility = () => {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error('useAccessibility must be used within an AccessibilityProvider');
  }
  return context;
};
