/**
 * Voice delivery for dialogue lines.
 *
 * Wraps the browser-native Web Speech API (`SpeechSynthesisUtterance`) behind
 * a small, documented `VoiceBackend` interface so a zero-dependency voice-over
 * works in the browser demo today, with an explicit escape hatch to swap in
 * pre-recorded or AI-generated voice clips per line later -- same interface,
 * different backend. No TTS model lives in this repo.
 */

/** A single word-boundary timing event, as reported by SpeechSynthesis `boundary` events. */
export interface WordBoundaryEvent {
  /** Character index into the spoken text where this word starts. */
  charIndex: number;
  /** Character length of the word, when known. */
  charLength?: number;
  /** Milliseconds since utterance start. */
  elapsedMs: number;
}

/** Options for a single spoken line. */
export interface SpeakOptions {
  /** 0.1-10, default backend-dependent (Web Speech default is 1). */
  rate?: number;
  /** 0-2, default backend-dependent (Web Speech default is 1). */
  pitch?: number;
  /** 0-1 volume. */
  volume?: number;
  /** Preferred voice name/locale hint (backend decides how to honor it). */
  voice?: string;
  /** Called for each word boundary the backend can report. */
  onBoundary?: (event: WordBoundaryEvent) => void;
  /** Called once speech playback actually starts. */
  onStart?: () => void;
  /** Called once speech playback ends (normally or via cancel). */
  onEnd?: () => void;
  /** Called if the backend reports a playback error. */
  onError?: (error: unknown) => void;
}

/** A handle to an in-flight or queued utterance. */
export interface SpeechHandle {
  /** Stop this utterance immediately. */
  cancel(): void;
}

/**
 * The swappable backend contract. `WebSpeechVoiceBackend` below implements
 * this over `window.speechSynthesis`. A pre-recorded/AI-voice backend
 * (playing an `<audio>` clip per line and emitting synthetic boundary events
 * from a timing sidecar file) can implement the same interface and be passed
 * to `VoiceDirector` without changing any calling code.
 */
export interface VoiceBackend {
  speak(text: string, options: SpeakOptions): SpeechHandle;
  /** Cancel anything currently speaking on this backend. */
  cancelAll(): void;
  /** Whether this backend is usable in the current environment. */
  isAvailable(): boolean;
}

/** The subset of the DOM SpeechSynthesis API this backend depends on. */
export interface SpeechSynthesisLike {
  speak(utterance: SpeechSynthesisUtteranceLike): void;
  cancel(): void;
  getVoices(): Array<{ name: string; lang: string }>;
}

/** The subset of SpeechSynthesisUtterance this backend constructs/consumes. */
export interface SpeechSynthesisUtteranceLike {
  text: string;
  rate: number;
  pitch: number;
  volume: number;
  voice: { name: string; lang: string } | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: unknown) => void) | null;
  onboundary: ((event: { charIndex: number; charLength?: number; elapsedTime?: number }) => void) | null;
}

/** Constructor shape of `SpeechSynthesisUtterance`, injectable for tests. */
export type SpeechSynthesisUtteranceCtor = new (text?: string) => SpeechSynthesisUtteranceLike;

/**
 * Web Speech API backend. Pass explicit `synth`/`UtteranceCtor` to run this
 * in tests with mocks; defaults to `window.speechSynthesis` /
 * `window.SpeechSynthesisUtterance` when available.
 */
export class WebSpeechVoiceBackend implements VoiceBackend {
  private readonly synth: SpeechSynthesisLike | null;
  private readonly UtteranceCtor: SpeechSynthesisUtteranceCtor | null;

  constructor(options: { synth?: SpeechSynthesisLike; UtteranceCtor?: SpeechSynthesisUtteranceCtor } = {}) {
    const globalWindow = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : undefined;
    this.synth = options.synth ?? ((globalWindow?.speechSynthesis as SpeechSynthesisLike | undefined) ?? null);
    this.UtteranceCtor =
      options.UtteranceCtor ??
      ((globalWindow?.SpeechSynthesisUtterance as SpeechSynthesisUtteranceCtor | undefined) ?? null);
  }

  isAvailable(): boolean {
    return this.synth !== null && this.UtteranceCtor !== null;
  }

  speak(text: string, options: SpeakOptions = {}): SpeechHandle {
    if (!this.synth || !this.UtteranceCtor) {
      throw new Error('WebSpeechVoiceBackend: SpeechSynthesis is not available in this environment');
    }
    const utterance = new this.UtteranceCtor(text);
    utterance.rate = options.rate ?? 1;
    utterance.pitch = options.pitch ?? 1;
    utterance.volume = options.volume ?? 1;
    utterance.voice = options.voice ? this.findVoice(options.voice) : null;

    const startedAt = { t: 0 };
    utterance.onstart = () => {
      startedAt.t = Date.now();
      options.onStart?.();
    };
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = (event) => options.onError?.(event);
    utterance.onboundary = (event) => {
      options.onBoundary?.({
        charIndex: event.charIndex,
        charLength: event.charLength,
        elapsedMs: event.elapsedTime ?? Date.now() - startedAt.t,
      });
    };

    this.synth.speak(utterance);
    return {
      cancel: () => this.synth?.cancel(),
    };
  }

  cancelAll(): void {
    this.synth?.cancel();
  }

  private findVoice(nameOrLang: string): { name: string; lang: string } | null {
    if (!this.synth) return null;
    const voices = this.synth.getVoices();
    return (
      voices.find((voice) => voice.name === nameOrLang) ??
      voices.find((voice) => voice.lang === nameOrLang) ??
      voices.find((voice) => voice.lang.startsWith(nameOrLang)) ??
      null
    );
  }
}

/**
 * High-level API consumers should call: speaks one line through whichever
 * backend was configured, independent of what that backend actually does.
 */
export class VoiceDirector {
  constructor(private readonly backend: VoiceBackend) {}

  speak(text: string, options: SpeakOptions = {}): SpeechHandle {
    return this.backend.speak(text, options);
  }

  stopAll(): void {
    this.backend.cancelAll();
  }

  get available(): boolean {
    return this.backend.isAvailable();
  }
}
