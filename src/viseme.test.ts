import { describe, expect, it } from 'vitest';
import {
  classifyWordViseme,
  estimateWordTimings,
  visemeAt,
  wordsToVisemeCues,
  LiveVisemeCueTracker,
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

describe('LiveVisemeCueTracker', () => {
  it('starts with no cues and no pending word', () => {
    const tracker = new LiveVisemeCueTracker();
    expect(tracker.getActiveCues(0)).toEqual([]);
  });

  it('closes the previous word on the next boundary, using real elapsed timing', () => {
    const tracker = new LiveVisemeCueTracker();
    const text = 'Halt. State your business.';
    tracker.onBoundary(text, { charIndex: 0, charLength: 5, elapsedMs: 0 }); // "Halt."
    tracker.onBoundary(text, { charIndex: 6, charLength: 6, elapsedMs: 120 }); // "State "

    const cues = tracker.getActiveCues(120);
    expect(cues).toHaveLength(2); // first word closed, second word pending (estimated)
    expect(cues[0]?.word).toBe('Halt.');
    expect(cues[0]?.startMs).toBe(0);
    expect(cues[0]?.durationMs).toBe(120); // real measured gap, not a char-length guess
  });

  it('includes an estimated cue for the in-flight word before it is closed', () => {
    const tracker = new LiveVisemeCueTracker();
    tracker.onBoundary('maybe soon', { charIndex: 0, charLength: 5, elapsedMs: 0 });
    const active = tracker.getActiveCues(10);
    expect(active).toHaveLength(1);
    expect(active[0]?.word).toBe('maybe');
    expect(active[0]?.viseme).toBe('MBP');
  });

  it('derives the word from charIndex alone when charLength is absent', () => {
    const tracker = new LiveVisemeCueTracker();
    tracker.onBoundary('forest trail', { charIndex: 0, elapsedMs: 0 });
    tracker.onBoundary('forest trail', { charIndex: 7, elapsedMs: 80 });
    const cues = tracker.getActiveCues(80);
    expect(cues[0]?.word).toBe('forest');
    expect(cues[0]?.viseme).toBe('FV');
  });

  it('closes the final pending word on onEnd', () => {
    const tracker = new LiveVisemeCueTracker();
    tracker.onBoundary('hi there', { charIndex: 0, charLength: 2, elapsedMs: 0 });
    tracker.onBoundary('hi there', { charIndex: 3, charLength: 5, elapsedMs: 60 });
    tracker.onEnd(140);
    const cues = tracker.getActiveCues(140);
    expect(cues).toHaveLength(2);
    expect(cues[1]?.word).toBe('there');
    expect(cues[1]?.durationMs).toBe(80);
  });

  it('enforces a minimum duration floor on closed cues', () => {
    const tracker = new LiveVisemeCueTracker();
    tracker.onBoundary('hi there', { charIndex: 0, charLength: 2, elapsedMs: 0 });
    tracker.onBoundary('hi there', { charIndex: 3, charLength: 5, elapsedMs: 1 });
    const cues = tracker.getActiveCues(1);
    expect(cues[0]?.durationMs).toBeGreaterThanOrEqual(30);
  });
});
