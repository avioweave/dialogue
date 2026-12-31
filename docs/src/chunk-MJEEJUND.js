// src/voice.ts
var WebSpeechVoiceBackend = class {
  synth;
  UtteranceCtor;
  constructor(options = {}) {
    const globalWindow = typeof window !== "undefined" ? window : void 0;
    this.synth = options.synth ?? (globalWindow?.speechSynthesis ?? null);
    this.UtteranceCtor = options.UtteranceCtor ?? (globalWindow?.SpeechSynthesisUtterance ?? null);
  }
  isAvailable() {
    return this.synth !== null && this.UtteranceCtor !== null;
  }
  speak(text, options = {}) {
    if (!this.synth || !this.UtteranceCtor) {
      throw new Error("WebSpeechVoiceBackend: SpeechSynthesis is not available in this environment");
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
        elapsedMs: event.elapsedTime ?? Date.now() - startedAt.t
      });
    };
    this.synth.speak(utterance);
    return {
      cancel: () => this.synth?.cancel()
    };
  }
  cancelAll() {
    this.synth?.cancel();
  }
  findVoice(nameOrLang) {
    if (!this.synth) return null;
    const voices = this.synth.getVoices();
    return voices.find((voice) => voice.name === nameOrLang) ?? voices.find((voice) => voice.lang === nameOrLang) ?? voices.find((voice) => voice.lang.startsWith(nameOrLang)) ?? null;
  }
};
var VoiceDirector = class {
  constructor(backend) {
    this.backend = backend;
  }
  backend;
  speak(text, options = {}) {
    return this.backend.speak(text, options);
  }
  stopAll() {
    this.backend.cancelAll();
  }
  get available() {
    return this.backend.isAvailable();
  }
};

export {
  WebSpeechVoiceBackend,
  VoiceDirector
};
//# sourceMappingURL=chunk-MJEEJUND.js.map