import { describe, expect, it } from 'vitest';
import {
  classifyWordViseme,
  estimateWordTimings,
  visemeAt,
  wordsToVisemeCues,
  type VisemeCue,
} from './viseme.ts';

describe('classifyWordViseme', () => {
  it('maps labial words to MBP', () => {
    expect(classifyWordViseme('maybe')).toBe('MBP');
    expect(classifyWordViseme('book')).toBe('MBP');
    expect(classifyWordViseme('party')).toBe('MBP');
  });

  it('maps F/V words to FV', () => {
    expect(classifyWordViseme('forest')).toBe('FV');
    expect(classifyWordViseme('very')).toBe('FV');
  });

  it('maps W/Q words to WQ', () => {
    expect(classifyWordViseme('what')).toBe('WQ');
    expect(classifyWordViseme('quiet')).toBe('WQ');
  });

  it('maps L words to L', () => {
    expect(classifyWordViseme('long')).toBe('L');
  });

  it('maps rounded-vowel words to OO/OH', () => {
    expect(classifyWordViseme('ooze')).toBe('OO');
    expect(classifyWordViseme('open')).toBe('OH');
  });

  it('maps front-vowel words to EE', () => {
    expect(classifyWordViseme('eat')).toBe('EE');
    expect(classifyWordViseme('igloo')).toBe('EE');
  });

  it('maps other vowel-leading words to AA', () => {
    expect(classifyWordViseme('apple')).toBe('AA');
  });

  it('falls back to consonant for consonant-leading words', () => {
    expect(classifyWordViseme('guard')).toBe('consonant');
    expect(classifyWordViseme('state')).toBe('consonant');
  });

  it('returns rest for empty/punctuation-only input', () => {
    expect(classifyWordViseme('')).toBe('rest');
    expect(classifyWordViseme('...')).toBe('rest');
    expect(classifyWordViseme('!')).toBe('rest');
  });

  it('is case-insensitive and strips punctuation', () => {
    expect(classifyWordViseme('Maybe,')).toBe('MBP');
    expect(classifyWordViseme('WHAT?!')).toBe('WQ');
  });
});

describe('estimateWordTimings', () => {
  it('splits on whitespace and allocates increasing start times', () => {
    const timings = estimateWordTimings('Halt State your business');
    expect(timings.map((t) => t.word)).toEqual(['Halt', 'State', 'your', 'business']);
    expect(timings[0]?.startMs).toBe(0);
    for (let i = 1; i < timings.length; i += 1) {
      expect(timings[i]!.startMs).toBeGreaterThan(timings[i - 1]!.startMs);
    }
  });

  it('ignores repeated whitespace and returns no empty words', () => {
    const timings = estimateWordTimings('  one   two  ');
    expect(timings.map((t) => t.word)).toEqual(['one', 'two']);
  });

  it('honors a custom msPerChar rate', () => {
    const slow = estimateWordTimings('ab cd', 100);
    const fast = estimateWordTimings('ab cd', 10);
    expect(slow[1]!.startMs).toBeGreaterThan(fast[1]!.startMs);
  });
});

describe('wordsToVisemeCues', () => {
  it('produces one cue per word with increasing start times', () => {
    const timings = estimateWordTimings('Halt State your business');
    const cues = wordsToVisemeCues(timings);
    expect(cues).toHaveLength(4);
    expect(cues.map((c) => c.word)).toEqual(['Halt', 'State', 'your', 'business']);
    expect(cues[0]?.startMs).toBe(0);
    expect(cues[0]?.durationMs).toBeGreaterThan(0);
  });

  it('caps a word duration at the next word start when endMs is absent', () => {
    const cues = wordsToVisemeCues([
      { word: 'a-very-long-word-indeed', startMs: 0 },
      { word: 'next', startMs: 50 },
    ]);
    expect(cues[0]?.durationMs).toBeLessThanOrEqual(50);
  });

  it('respects an explicit endMs when provided', () => {
    const cues = wordsToVisemeCues([{ word: 'hi', startMs: 0, endMs: 200 }]);
    expect(cues[0]?.durationMs).toBe(200);
  });

  it('enforces a minimum duration floor', () => {
    const cues = wordsToVisemeCues([
      { word: 'a', startMs: 0, endMs: 1 },
    ]);
    expect(cues[0]?.durationMs).toBeGreaterThanOrEqual(30);
  });
});

describe('visemeAt', () => {
  const cues: VisemeCue[] = [
    { viseme: 'consonant', startMs: 0, durationMs: 50, word: 'Halt' },
    { viseme: 'consonant', startMs: 50, durationMs: 50, word: 'State' },
  ];

  it('returns the viseme active at a given elapsed time', () => {
    expect(visemeAt(cues, 10)).toBe('consonant');
    expect(visemeAt(cues, 60)).toBe('consonant');
  });

  it('returns rest before the first cue and after the last', () => {
    expect(visemeAt(cues, -5)).toBe('rest');
    expect(visemeAt(cues, 1000)).toBe('rest');
  });

  it('returns rest for an empty cue list', () => {
    expect(visemeAt([], 0)).toBe('rest');
  });
});
