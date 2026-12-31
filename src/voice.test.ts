import { describe, expect, it, vi } from 'vitest';
import {
  VoiceDirector,
  WebSpeechVoiceBackend,
  type SpeechSynthesisLike,
  type SpeechSynthesisUtteranceLike,
} from './voice.ts';

/** Minimal mock of SpeechSynthesisUtterance that fires its handlers on speak(). */
function createMockUtteranceCtor() {
  const instances: SpeechSynthesisUtteranceLike[] = [];
  class MockUtterance implements SpeechSynthesisUtteranceLike {
    text: string;
    rate = 1;
    pitch = 1;
    volume = 1;
    voice: { name: string; lang: string } | null = null;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    onboundary: ((event: { charIndex: number; charLength?: number; elapsedTime?: number }) => void) | null = null;
    constructor(text = '') {
      this.text = text;
      instances.push(this);
    }
  }
  return { MockUtterance, instances };
}

function createMockSynth(voices: Array<{ name: string; lang: string }> = []) {
  const speak = vi.fn();
  const cancel = vi.fn();
  const synth: SpeechSynthesisLike = {
    speak,
    cancel,
    getVoices: () => voices,
  };
  return { synth, speak, cancel };
}

describe('WebSpeechVoiceBackend', () => {
  it('reports unavailable when synth/ctor are missing', () => {
    const backend = new WebSpeechVoiceBackend({});
    expect(backend.isAvailable()).toBe(false);
  });

  it('reports available when both synth and ctor are provided', () => {
    const { synth } = createMockSynth();
    const { MockUtterance } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });
    expect(backend.isAvailable()).toBe(true);
  });

  it('throws from speak() when unavailable', () => {
    const backend = new WebSpeechVoiceBackend({});
    expect(() => backend.speak('hello')).toThrow(/not available/);
  });

  it('constructs an utterance, applies options, and calls synth.speak', () => {
    const { synth, speak } = createMockSynth();
    const { MockUtterance, instances } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });

    backend.speak('Hello there', { rate: 1.5, pitch: 0.8, volume: 0.5 });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(instances).toHaveLength(1);
    expect(instances[0]?.text).toBe('Hello there');
    expect(instances[0]?.rate).toBe(1.5);
    expect(instances[0]?.pitch).toBe(0.8);
    expect(instances[0]?.volume).toBe(0.5);
  });

  it('fires onStart/onBoundary/onEnd callbacks as the mock utterance would', () => {
    const { synth } = createMockSynth();
    const { MockUtterance, instances } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });

    const onStart = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();
    const onBoundary = vi.fn();

    backend.speak('Hi', { onStart, onEnd, onError, onBoundary });

    const utterance = instances[0]!;
    utterance.onstart?.();
    utterance.onboundary?.({ charIndex: 0, charLength: 2, elapsedTime: 120 });
    utterance.onerror?.(new Error('boom'));
    utterance.onend?.();

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onBoundary).toHaveBeenCalledWith({ charIndex: 0, charLength: 2, elapsedMs: 120 });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('falls back to Date.now()-based elapsedMs when elapsedTime is absent', () => {
    const { synth } = createMockSynth();
    const { MockUtterance, instances } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });
    const onBoundary = vi.fn();

    backend.speak('Hi', { onBoundary });
    const utterance = instances[0]!;
    utterance.onstart?.();
    utterance.onboundary?.({ charIndex: 0 });

    expect(onBoundary).toHaveBeenCalledTimes(1);
    const callArg = onBoundary.mock.calls[0]?.[0];
    expect(typeof callArg.elapsedMs).toBe('number');
  });

  it('resolves a requested voice by exact name, then by lang', () => {
    const voices = [
      { name: 'Alex', lang: 'en-US' },
      { name: 'Milena', lang: 'ru-RU' },
    ];
    const { synth } = createMockSynth(voices);
    const { MockUtterance, instances } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });

    backend.speak('Hi', { voice: 'Alex' });
    expect(instances[0]?.voice).toEqual(voices[0]);

    backend.speak('Privet', { voice: 'ru-RU' });
    expect(instances[1]?.voice).toEqual(voices[1]);

    backend.speak('Hi again', { voice: 'en' });
    expect(instances[2]?.voice).toEqual(voices[0]);

    backend.speak('Nope', { voice: 'zz-ZZ' });
    expect(instances[3]?.voice).toBeNull();
  });

  it('cancelAll() calls through to synth.cancel()', () => {
    const { synth, cancel } = createMockSynth();
    const { MockUtterance } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });
    backend.cancelAll();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('the returned handle.cancel() calls through to synth.cancel()', () => {
    const { synth, cancel } = createMockSynth();
    const { MockUtterance } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });
    const handle = backend.speak('Hi');
    handle.cancel();
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe('VoiceDirector', () => {
  it('delegates speak/stopAll/available to the backend', () => {
    const { synth } = createMockSynth();
    const { MockUtterance } = createMockUtteranceCtor();
    const backend = new WebSpeechVoiceBackend({ synth, UtteranceCtor: MockUtterance });
    const director = new VoiceDirector(backend);

    expect(director.available).toBe(true);
    const handle = director.speak('Hi');
    expect(typeof handle.cancel).toBe('function');
    director.stopAll();
  });

  it('works with a fully custom backend (the swappable-backend contract)', () => {
    const cancelAll = vi.fn();
    const speak = vi.fn(() => ({ cancel: vi.fn() }));
    const director = new VoiceDirector({
      speak,
      cancelAll,
      isAvailable: () => true,
    });

    director.speak('line', { rate: 1 });
    director.stopAll();

    expect(speak).toHaveBeenCalledWith('line', { rate: 1 });
    expect(cancelAll).toHaveBeenCalledTimes(1);
    expect(director.available).toBe(true);
  });
});
