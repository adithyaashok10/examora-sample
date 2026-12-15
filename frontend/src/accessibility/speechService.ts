/**
 * Examora Global Text-to-Speech (TTS) Engine & Accessibility Controller
 *
 * Implements WCAG 2.2 AA compliant, application-wide speech synthesis
 * for blind and visually impaired students across keyboard navigation,
 * mouse hover interaction, dynamic live alerts, and content reading.
 */

export interface SpeechConfig {
  enabled: boolean;
  rate: number; // 0.5 - 2.0
  volume: number; // 0.0 - 1.0
  pitch: number; // 0.5 - 1.5
  voiceURI: string;
  lang: string;
  readingMode: boolean;
  screenReaderOpt: boolean; // Suppress duplicate browser speech if native screen reader is prioritized
}

export type SpeechListener = (speaking: boolean, paused: boolean, lastText: string) => void;

class SpeechService {
  private config: SpeechConfig = {
    enabled: false,
    rate: 1.0,
    volume: 1.0,
    pitch: 1.0,
    voiceURI: '',
    lang: 'en-US',
    readingMode: false,
    screenReaderOpt: false,
  };

  private get synth(): SpeechSynthesis | null {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      return window.speechSynthesis;
    }
    return null;
  }
  private voices: SpeechSynthesisVoice[] = [];
  private isSpeaking = false;
  private isPaused = false;
  private lastSpokenText = '';
  private lastAnnouncedElement: HTMLElement | null = null;
  private lastFocusTimestamp = 0;
  private mouseDebounceTimer: any = null;
  private listeners: Set<SpeechListener> = new Set();
  private isInitialized = false;
  private currentHeadingIndex = -1;

  constructor() {
    this.init();
  }

  /**
   * Safe initialization of SpeechSynthesis and persistent settings
   */
  public init() {
    if (this.isInitialized) return;
    if (typeof window === 'undefined') return;

    if (this.synth) {
      this.loadVoices();

      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => {
          this.loadVoices();
        };
      }
    }

    // Load persisted preferences from localStorage if available
    try {
      const savedConfig = localStorage.getItem('examora_speech_config');
      if (savedConfig) {
        const parsed = JSON.parse(savedConfig);
        this.config = { ...this.config, ...parsed };
      }
    } catch {
      // Ignore localStorage errors
    }

    this.isInitialized = true;
  }

  private loadVoices() {
    if (!this.synth) return;
    try {
      const v = this.synth.getVoices();
      if (v && v.length > 0) {
        this.voices = v;
        // If no voice is currently selected, pick an optimal default voice
        if (!this.config.voiceURI && this.voices.length > 0) {
          const defaultVoice =
            this.voices.find((voice) => voice.lang.startsWith('en') && voice.default) ||
            this.voices.find((voice) => voice.lang.startsWith('en')) ||
            this.voices[0];
          if (defaultVoice) {
            this.config.voiceURI = defaultVoice.voiceURI;
            this.config.lang = defaultVoice.lang;
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (this.voices.length === 0 && this.synth) {
      this.loadVoices();
    }
    return this.voices;
  }

  public getConfig(): SpeechConfig {
    return { ...this.config };
  }

  public setConfig(partial: Partial<SpeechConfig>) {
    const wasEnabled = this.config.enabled;
    this.config = { ...this.config, ...partial };

    try {
      localStorage.setItem('examora_speech_config', JSON.stringify(this.config));
    } catch {
      // Ignore
    }

    if (wasEnabled && !this.config.enabled) {
      this.stop();
    }
  }

  public subscribe(listener: SpeechListener): () => void {
    this.listeners.add(listener);
    listener(this.isSpeaking, this.isPaused, this.lastSpokenText);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((listener) => {
      try {
        listener(this.isSpeaking, this.isPaused, this.lastSpokenText);
      } catch {
        // Safe listener invocation
      }
    });
  }

  /**
   * Speak a given text utterance
   */
  public speak(
    text: string,
    options?: {
      priority?: 'normal' | 'high';
      interrupt?: boolean;
      rate?: number;
      volume?: number;
      pitch?: number;
    }
  ) {
    if (!text || typeof text !== 'string') return;
    const cleanText = text.replace(/\s+/g, ' ').trim();
    if (!cleanText) return;

    if (!this.synth || !('SpeechSynthesisUtterance' in window)) return;

    // If speech is disabled and not high priority, do not speak
    if (!this.config.enabled && options?.priority !== 'high') {
      return;
    }

    // Cancel outdated speech unless specified
    if (options?.interrupt !== false) {
      try {
        this.synth.cancel();
      } catch {
        // Safe cancel
      }
    }

    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = options?.rate ?? this.config.rate;
      utterance.volume = options?.volume ?? this.config.volume;
      utterance.pitch = options?.pitch ?? this.config.pitch;

      if (this.config.voiceURI && this.voices.length > 0) {
        const selectedVoice = this.voices.find((v) => v.voiceURI === this.config.voiceURI);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
          utterance.lang = selectedVoice.lang;
        } else if (this.config.lang) {
          utterance.lang = this.config.lang;
        }
      } else if (this.config.lang) {
        utterance.lang = this.config.lang;
      }

      utterance.onstart = () => {
        this.isSpeaking = true;
        this.isPaused = false;
        this.lastSpokenText = cleanText;
        this.notify();
      };

      utterance.onend = () => {
        this.isSpeaking = false;
        this.isPaused = false;
        this.notify();
      };

      utterance.onerror = () => {
        this.isSpeaking = false;
        this.isPaused = false;
        this.notify();
      };

      this.synth.speak(utterance);
    } catch {
      this.isSpeaking = false;
      this.isPaused = false;
      this.notify();
    }
  }

  /**
   * Stop active speech immediately and cancel queue
   */
  public stop() {
    if (this.mouseDebounceTimer) {
      clearTimeout(this.mouseDebounceTimer);
      this.mouseDebounceTimer = null;
    }
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // Safe cancel
      }
    }
    this.isSpeaking = false;
    this.isPaused = false;
    this.notify();
  }

  /**
   * Pause speech
   */
  public pause() {
    if (this.synth && this.isSpeaking && !this.isPaused) {
      try {
        this.synth.pause();
        this.isPaused = true;
        this.notify();
      } catch {
        // Safe pause
      }
    }
  }

  /**
   * Resume speech
   */
  public resume() {
    if (this.synth && this.isPaused) {
      try {
        this.synth.resume();
        this.isPaused = false;
        this.notify();
      } catch {
        // Safe resume
      }
    }
  }

  /**
   * Test current voice settings
   */
  public testVoice() {
    const testMessage =
      'Examora global speech synthesis is active. Keyboard navigation and pointer interactions will be announced.';
    this.speak(testMessage, { priority: 'high', interrupt: true });
  }

  /**
   * Live region announcement helper for forms, autosaves, timers, and alerts
   */
  public announce(text: string, priority: 'polite' | 'assertive' = 'polite') {
    if (!this.config.enabled) return;
    this.speak(text, { priority: priority === 'assertive' ? 'high' : 'normal', interrupt: true });
  }

  /**
   * Computes high-fidelity WCAG accessible name and semantic state for any element
   */
  public getAccessibleDescription(el: HTMLElement): string | null {
    if (!el || !(el instanceof HTMLElement)) return null;

    // Ignore aria-hidden decorative elements
    if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) {
      return null;
    }

    // Direct explicit custom speech text override
    const customSpeech = el.getAttribute('data-speech-text');
    if (customSpeech) {
      return customSpeech;
    }

    // Mathematical formula elements
    if (el.getAttribute('role') === 'math' || el.classList.contains('katex')) {
      const mathLabel = el.getAttribute('aria-label') || el.innerText || '';
      return mathLabel.startsWith('Formula:') || mathLabel.startsWith('Mathematical')
        ? mathLabel
        : `Mathematical formula: ${mathLabel}`;
    }

    const tagName = el.tagName.toLowerCase();
    const role = el.getAttribute('role')?.toLowerCase();

    // 1. Password input - NEVER read values or characters aloud
    if (tagName === 'input' && (el as HTMLInputElement).type === 'password') {
      const label = this.computeElementLabel(el) || 'Password';
      const required = (el as HTMLInputElement).required ? ', required' : '';
      const disabled = (el as HTMLInputElement).disabled ? ', disabled' : '';
      return `${label}, secure password field${required}${disabled}.`;
    }

    // 2. Form Input fields (text, email, number, textarea, etc.)
    if (tagName === 'input' || tagName === 'textarea') {
      const input = el as HTMLInputElement | HTMLTextAreaElement;
      const type = input.type || 'text';
      const label = this.computeElementLabel(el) || 'Input field';
      const required = input.required ? ', required' : '';
      const disabled = input.disabled ? ', disabled' : '';

      // Checkbox
      if (type === 'checkbox') {
        const state = (input as HTMLInputElement).checked ? 'checked' : 'not checked';
        return `${label}, checkbox, ${state}${disabled}.`;
      }

      // Radio button
      if (type === 'radio') {
        const state = (input as HTMLInputElement).checked ? 'selected' : 'not selected';
        return `${label}, radio button, ${state}${disabled}.`;
      }

      // Check for validation errors
      let errorText = '';
      if (input.getAttribute('aria-invalid') === 'true' || input.classList.contains('border-rose-500')) {
        const errorId = input.getAttribute('aria-errormessage') || input.getAttribute('aria-describedby');
        if (errorId) {
          const errEl = document.getElementById(errorId);
          if (errEl) errorText = `. Error: ${(errEl.innerText || errEl.textContent || '').trim()}`;
        }
        if (!errorText) {
          // Look for adjacent error container
          const parent = input.parentElement;
          const adjacentErr = parent?.querySelector('[role="alert"], .text-rose-600, .text-rose-500, .text-red-600');
          if (adjacentErr) {
            errorText = `. Error: ${((adjacentErr as HTMLElement).innerText || (adjacentErr as HTMLElement).textContent || '').trim()}`;
          }
        }
      }

      const inputKind = tagName === 'textarea' ? 'multiline text input' : `${type} input`;
      return `${label}, ${inputKind}${required}${disabled}${errorText}.`;
    }

    // 3. Dropdown / Select
    if (tagName === 'select') {
      const select = el as HTMLSelectElement;
      const label = this.computeElementLabel(el) || 'Dropdown';
      const selectedOption = select.options[select.selectedIndex]?.text || 'none';
      const disabled = select.disabled ? ', disabled' : '';
      return `${label}, dropdown, selected ${selectedOption}${disabled}.`;
    }

    // 4. Switch controls (role="switch")
    if (role === 'switch') {
      const label = this.computeElementLabel(el) || 'Toggle switch';
      const checked = el.getAttribute('aria-checked') === 'true';
      const state = checked ? 'on' : 'off';
      const disabled = el.getAttribute('aria-disabled') === 'true' || (el as any).disabled ? ', disabled' : '';
      return `${label}, switch, ${state}${disabled}.`;
    }

    // 5. Buttons (button or role="button")
    if (tagName === 'button' || role === 'button') {
      const label = this.computeElementLabel(el) || 'Button';
      const disabled = (el as any).disabled || el.getAttribute('aria-disabled') === 'true' ? ', disabled' : '';
      let state = '';
      if (el.hasAttribute('aria-expanded')) {
        state = el.getAttribute('aria-expanded') === 'true' ? ', expanded' : ', collapsed';
      }
      if (el.hasAttribute('aria-pressed')) {
        state = el.getAttribute('aria-pressed') === 'true' ? ', pressed' : ', not pressed';
      }
      return `${label}, button${disabled}${state}.`;
    }

    // 6. Links (<a> or role="link")
    if (tagName === 'a' || role === 'link') {
      const label = this.computeElementLabel(el) || 'Link';
      const isCurrent = el.getAttribute('aria-current') === 'page' || el.getAttribute('aria-current') === 'true';
      const currentText = isCurrent ? ', current page' : '';
      return `${label}${currentText}, link.`;
    }

    // 7. Headings
    if (/^h[1-6]$/.test(tagName) || role === 'heading') {
      const level = tagName.startsWith('h') ? tagName.charAt(1) : el.getAttribute('aria-level') || '2';
      const text = this.cleanElementText(el);
      return `${text}, heading level ${level}.`;
    }

    // 8. Dialogs
    if (role === 'dialog' || tagName === 'dialog') {
      const titleId = el.getAttribute('aria-labelledby');
      const titleEl = titleId ? document.getElementById(titleId) : el.querySelector('h1, h2, h3');
      const title = titleEl ? ((titleEl as HTMLElement).innerText || titleEl.textContent || '').trim() : 'Dialog window';
      return `${title}, dialog. Press Escape to close.`;
    }

    // 9. Structured Examination / Result Cards
    if (el.hasAttribute('data-speech-card') || el.classList.contains('speech-card')) {
      const label = el.getAttribute('aria-label') || this.cleanElementText(el);
      return label;
    }

    // 10. Metric / KPI card with explicit label
    if (el.getAttribute('aria-label')) {
      return el.getAttribute('aria-label')!;
    }

    return null;
  }

  /**
   * Computes human-friendly label for interactive elements
   */
  private computeElementLabel(el: HTMLElement): string {
    // 1. aria-label
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim()) {
      return ariaLabel.trim();
    }

    // 2. aria-labelledby
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const ids = labelledBy.split(/\s+/);
      const textParts = ids
        .map((id) => {
          const item = document.getElementById(id);
          return item ? (item.innerText || item.textContent || '').trim() : '';
        })
        .filter(Boolean);
      if (textParts.length > 0) {
        return textParts.join(' ');
      }
    }

    // 3. For inputs: associated <label for="...">
    if (el.id) {
      const label = document.querySelector(`label[for="${el.id}"]`);
      if (label) {
        const text = ((label as HTMLElement).innerText || (label as HTMLElement).textContent || '').trim();
        if (text) return text;
      }
    }

    // 4. Wrapping label element
    const parentLabel = el.closest('label');
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true) as HTMLElement;
      // remove input from clone to avoid duplicating input type
      clone.querySelectorAll('input, select, textarea').forEach((n) => n.remove());
      const labelText = (clone.innerText || clone.textContent || '').trim();
      if (labelText) return labelText;
    }

    // 5. Placeholder
    const placeholder = (el as HTMLInputElement).placeholder;
    if (placeholder && placeholder.trim()) {
      return placeholder.trim();
    }

    // 6. Direct clean innerText (filtering out SVGs and sr-only)
    return this.cleanElementText(el);
  }

  /**
   * Strips icons, decorative items, and sr-only duplicates from text
   */
  private cleanElementText(el: HTMLElement): string {
    const clone = el.cloneNode(true) as HTMLElement;
    // Remove hidden items
    clone.querySelectorAll('[aria-hidden="true"], svg, .sr-only').forEach((n) => n.remove());
    return (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  /**
   * Keyboard Focus Handler
   */
  public handleFocus(target: HTMLElement) {
    if (!this.config.enabled) return;
    this.lastFocusTimestamp = Date.now();
    this.lastAnnouncedElement = target;

    const speechText = this.getAccessibleDescription(target);
    if (speechText) {
      this.speak(speechText, { priority: 'normal', interrupt: true });
    }
  }

  /**
   * Mouse Pointer Hover Handler (Debounced and filtered)
   */
  public handleMouseOver(target: HTMLElement) {
    if (!this.config.enabled) return;

    // Find nearest interactive ancestor
    const interactiveTarget = target.closest(
      'button, a, input, select, textarea, [role="button"], [role="link"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="math"], [data-speech-card], .speech-card'
    ) as HTMLElement | null;

    if (!interactiveTarget) return;

    // Avoid duplicate announcement if just focused via keyboard or already announced
    if (interactiveTarget === this.lastAnnouncedElement && Date.now() - this.lastFocusTimestamp < 1000) {
      return;
    }

    // Clear previous debounce timer
    if (this.mouseDebounceTimer) {
      clearTimeout(this.mouseDebounceTimer);
    }

    // 160ms dwell debounce: only read when pointer hovers deliberately
    this.mouseDebounceTimer = setTimeout(() => {
      this.lastAnnouncedElement = interactiveTarget;
      const speechText = this.getAccessibleDescription(interactiveTarget);
      if (speechText) {
        this.speak(speechText, { priority: 'normal', interrupt: true });
      }
    }, 160);
  }

  /**
   * Mouse Click / Action Handler
   */
  public handleClick(target: HTMLElement) {
    if (!this.config.enabled) return;

    const switchOrCheckbox = target.closest('[role="switch"], input[type="checkbox"], input[type="radio"]') as HTMLElement | null;
    if (switchOrCheckbox) {
      // Allow DOM state update to complete before reading state
      setTimeout(() => {
        const speechText = this.getAccessibleDescription(switchOrCheckbox);
        if (speechText) {
          this.speak(speechText, { priority: 'high', interrupt: true });
        }
      }, 50);
    }
  }

  /**
   * Route change announcement
   */
  public handleRouteChange(pathname: string) {
    if (!this.config.enabled) return;
    this.stop();

    // Map path to friendly screen title
    let routeTitle = '';
    if (pathname.includes('/student/dashboard')) {
      routeTitle = 'Student Dashboard';
    } else if (pathname.includes('/student/exams')) {
      routeTitle = 'Available Examinations';
    } else if (pathname.includes('/student/profile')) {
      routeTitle = 'Accessibility Profile and Settings';
    } else if (pathname.includes('/student/exam/')) {
      routeTitle = 'Active Examination Workspace';
    } else if (pathname.includes('/student/results')) {
      routeTitle = 'Examination Results and Scorecards';
    } else if (pathname === '/login') {
      routeTitle = 'Examora Login';
    } else if (pathname === '/register') {
      routeTitle = 'Create Account';
    }

    if (routeTitle) {
      // Brief, polite route announcement without reading the whole page
      this.speak(`Navigated to ${routeTitle}.`, { priority: 'normal', interrupt: true });
    }
  }

  /**
   * Dedicated Heading Navigation (Alt + H / Alt + Shift + H)
   */
  public navigateHeading(direction: 'next' | 'prev' = 'next') {
    if (!this.config.enabled) return;

    const headings = Array.from(
      document.querySelectorAll<HTMLElement>('#main-content h1, #main-content h2, #main-content h3, #main-content h4, h1, h2, h3, h4')
    ).filter((el) => el.offsetParent !== null && el.getAttribute('aria-hidden') !== 'true');

    if (headings.length === 0) {
      this.speak('No headings found on this page.', { priority: 'high' });
      return;
    }

    if (direction === 'next') {
      this.currentHeadingIndex = (this.currentHeadingIndex + 1) % headings.length;
    } else {
      this.currentHeadingIndex =
        this.currentHeadingIndex <= 0 ? headings.length - 1 : this.currentHeadingIndex - 1;
    }

    const targetHeading = headings[this.currentHeadingIndex];
    if (targetHeading) {
      targetHeading.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetHeading.setAttribute('tabindex', '-1');
      targetHeading.focus({ preventScroll: true });

      const level = targetHeading.tagName.toLowerCase().charAt(1);
      const text = this.cleanElementText(targetHeading);
      this.speak(`${text}, heading level ${level}.`, { priority: 'high', interrupt: true });
    }
  }

  /**
   * Dedicated Reading Mode Content Block Navigation (Alt + ArrowDown / Alt + ArrowUp)
   */
  public readContentBlock(direction: 'next' | 'prev' = 'next') {
    if (!this.config.enabled) return;

    const blocks = Array.from(
      document.querySelectorAll<HTMLElement>(
        '#main-content h1, #main-content h2, #main-content h3, #main-content p, #main-content [data-speech-card], #main-content [role="alert"], #main-content [role="region"]'
      )
    ).filter(
      (el) =>
        el.offsetParent !== null &&
        el.getAttribute('aria-hidden') !== 'true' &&
        (el.innerText || el.textContent || '').trim().length > 0 &&
        !el.closest('button, a, [role="button"]')
    );

    if (blocks.length === 0) return;

    if (direction === 'next') {
      this.currentHeadingIndex = (this.currentHeadingIndex + 1) % blocks.length;
    } else {
      this.currentHeadingIndex =
        this.currentHeadingIndex <= 0 ? blocks.length - 1 : this.currentHeadingIndex - 1;
    }

    const currentBlock = blocks[this.currentHeadingIndex];
    if (currentBlock) {
      currentBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const text = this.cleanElementText(currentBlock);
      this.speak(text, { priority: 'high', interrupt: true });
    }
  }

  /**
   * Read the main content section currently on screen (Alt + R)
   */
  public readCurrentMainContent() {
    if (!this.config.enabled) return;

    const main = document.getElementById('main-content') || document.querySelector('main');
    if (!main) return;

    const activeHeading = main.querySelector('h1, h2');
    const introText = activeHeading ? this.cleanElementText(activeHeading as HTMLElement) : 'Page content';
    this.speak(`Reading ${introText}. Use Alt and H to navigate headings, or Escape to stop.`, {
      priority: 'high',
      interrupt: true,
    });
  }
}

// Global Singleton Instance
export const speechService = new SpeechService();
