/**
 * Examora Voice-to-Text (Speech Recognition) & Voice Command Utility
 *
 * Uses the browser Web Speech API (SpeechRecognition / webkitSpeechRecognition)
 * so blind and visually impaired students can dictate answers hands-free,
 * select MCQ options by voice, or ask Examora to read back their written answer.
 */

export type VoiceStatusListener = (status: {
  listening: boolean;
  interimTranscript: string;
  error: string | null;
}) => void;

export type SpokenCommandResult =
  | { type: 'read_answer' }
  | { type: 'read_question' }
  | { type: 'read_summary' }
  | { type: 'clear_answer' }
  | { type: 'next_question' }
  | { type: 'prev_question' }
  | { type: 'select_option'; label: string }
  | { type: 'dictation_text'; text: string };

export function parseSpokenExamInput(rawTranscript: string, isMcq: boolean): SpokenCommandResult {
  const trimmed = (rawTranscript || '').trim();
  const normalized = trimmed.toLowerCase().replace(/[.,!?]+$/g, '').trim();

  if (
    normalized === 'read my answer' ||
    normalized === 'read answer' ||
    normalized === 'read the answer written' ||
    normalized === 'read written answer' ||
    normalized === 'what did i write'
  ) {
    return { type: 'read_answer' };
  }

  if (normalized === 'read question' || normalized === 'read the question' || normalized === 'repeat question') {
    return { type: 'read_question' };
  }

  if (normalized === 'read summary' || normalized === 'exam summary' || normalized === 'unanswered questions') {
    return { type: 'read_summary' };
  }

  if (normalized === 'clear answer' || normalized === 'delete answer') {
    return { type: 'clear_answer' };
  }

  if (normalized === 'next question' || normalized === 'go to next question') {
    return { type: 'next_question' };
  }

  if (normalized === 'previous question' || normalized === 'go to previous question') {
    return { type: 'prev_question' };
  }

  if (isMcq) {
    const optMatch = normalized.match(/^(?:select\s+|choose\s+|pick\s+)?(?:option\s+)([a-f])$/i);
    if (optMatch) {
      return { type: 'select_option', label: optMatch[1].toUpperCase() };
    }
  }

  // Spoken punctuation normalization for clean written responses
  let formatted = trimmed
    .replace(/\bnew line\b/gi, '\n')
    .replace(/\bnew paragraph\b/gi, '\n\n')
    .replace(/\s*\bfull stop\b/gi, '.')
    .replace(/\s*\bperiod\b/gi, '.')
    .replace(/\s*\bcomma\b/gi, ',')
    .replace(/\s*\bquestion mark\b/gi, '?')
    .replace(/\s*\bexclamation mark\b/gi, '!');

  if (formatted && !/[.!?,\n]$/.test(formatted)) {
    formatted = `${formatted}.`;
  }

  return { type: 'dictation_text', text: formatted };
}

class VoiceRecognitionService {
  private recognition: any = null;
  private listening = false;
  private interimTranscript = '';
  private error: string | null = null;
  private listeners: Set<VoiceStatusListener> = new Set();

  public isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }

  public isListening(): boolean {
    return this.listening;
  }

  public subscribe(listener: VoiceStatusListener): () => void {
    this.listeners.add(listener);
    listener({
      listening: this.listening,
      interimTranscript: this.interimTranscript,
      error: this.error,
    });
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const snapshot = {
      listening: this.listening,
      interimTranscript: this.interimTranscript,
      error: this.error,
    };
    this.listeners.forEach((l) => l(snapshot));
  }

  public start(
    onFinalTranscript: (transcript: string) => void,
    options?: { lang?: string; continuous?: boolean }
  ): boolean {
    if (!this.isSupported()) {
      this.error = 'Voice-to-text speech recognition is not supported in this browser. Try Chrome or Edge.';
      this.listening = false;
      this.notify();
      return false;
    }

    this.stop();

    const RecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    try {
      const rec = new RecognitionCtor();
      rec.lang = options?.lang || 'en-US';
      rec.continuous = options?.continuous ?? true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        this.listening = true;
        this.error = null;
        this.interimTranscript = '';
        this.notify();
      };

      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            this.interimTranscript = '';
            this.notify();
            if (text.trim()) {
              onFinalTranscript(text.trim());
            }
          } else {
            interim += text;
          }
        }
        if (interim !== this.interimTranscript) {
          this.interimTranscript = interim;
          this.notify();
        }
      };

      rec.onerror = (event: any) => {
        const code = event?.error || 'unknown';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          this.error = 'Microphone permission was denied. Please allow microphone access to dictate answers.';
        } else if (code === 'no-speech') {
          this.error = 'No speech detected. Speak clearly toward your microphone.';
        } else if (code !== 'aborted') {
          this.error = `Voice recognition error: ${code}`;
        }
        this.listening = false;
        this.interimTranscript = '';
        this.notify();
      };

      rec.onend = () => {
        this.listening = false;
        this.interimTranscript = '';
        this.notify();
      };

      this.recognition = rec;
      rec.start();
      return true;
    } catch {
      this.error = 'Unable to start voice recognition.';
      this.listening = false;
      this.notify();
      return false;
    }
  }

  public stop() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore already-stopped errors
      }
      this.recognition = null;
    }
    this.listening = false;
    this.interimTranscript = '';
    this.notify();
  }
}

export const voiceRecognitionService = new VoiceRecognitionService();
