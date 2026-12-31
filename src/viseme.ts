/**
 * Approximate word-boundary-to-viseme mapping.
 *
 * The Web Speech API only exposes word-boundary timing (not phoneme-level
 * data), so this is a cheap heuristic: look at the dominant vowel/consonant
 * shape of each word and map it to one of a small viseme set so `people`'s
 * rigged character mouths can move roughly in time with speech, without
 * real audio-driven lip-sync.
 */

/**
 * A small, rig-friendly viseme set covering the broad mouth shapes most
 * blend-shape rigs expose (roughly Preston Blair / Disney's 9-shape set,
 * trimmed down). `rest` is the closed/neutral mouth.
 */
export type Viseme = 'rest' | 'AA' | 'EE' | 'OH' | 'OO' | 'FV' | 'MBP' | 'L' | 'WQ' | 'consonant';

/** One scheduled viseme with a start time and estimated duration. */
export interface VisemeCue {
  viseme: Viseme;
  /** Milliseconds from utterance start. */
  startMs: number;
  /** Estimated milliseconds this viseme shape should hold. */
  durationMs: number;
  /** The word this cue was derived from (for caption sync / debugging). */
  word: string;
}

/** Word boundary input this module maps into viseme cues. */
export interface WordTiming {
  word: string;
  startMs: number;
  /** Estimated end of this word, if known; falls back to a char-based estimate. */
  endMs?: number;
}

const DEFAULT_MS_PER_CHAR = 70;

/** Classify a single word's dominant mouth shape. Order matters: checked top to bottom. */
export function classifyWordViseme(word: string): Viseme {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length === 0) return 'rest';

  if (/^[mbp]/.test(w)) return 'MBP';
  if (/^[fv]/.test(w)) return 'FV';
  if (/^(wh|w|qu|q)/.test(w)) return 'WQ';
  if (/^l/.test(w)) return 'L';
  if (/^(oo|u)/.test(w)) return 'OO';
  if (/^(oh|ow|o)/.test(w)) return 'OH';
  if (/^(ee|ea|ie|i|e)/.test(w)) return 'EE';
  if (/^[aeiou]/.test(w)) return 'AA';
  return 'consonant';
}

/**
 * Convert word-boundary timings into a sequence of viseme cues, one per
 * word, each estimating a duration so a rig can crossfade between shapes.
 */
export function wordsToVisemeCues(words: WordTiming[]): VisemeCue[] {
  return words.map((entry, index) => {
    const viseme = classifyWordViseme(entry.word);
    const next = words[index + 1];
    const estimatedEnd = entry.endMs ?? entry.startMs + Math.max(entry.word.length, 1) * DEFAULT_MS_PER_CHAR;
    const cappedEnd = next ? Math.min(estimatedEnd, next.startMs) : estimatedEnd;
    const durationMs = Math.max(cappedEnd - entry.startMs, 30);
    return { viseme, startMs: entry.startMs, durationMs, word: entry.word };
  });
}

/**
 * Estimate word-boundary timings purely from text, for cases where no live
 * `onBoundary` events are available (e.g. pre-warming captions/visemes
 * before speech starts, or a non-speaking preview). Walks words left to
 * right, allocating time proportional to word length.
 */
export function estimateWordTimings(text: string, msPerChar: number = DEFAULT_MS_PER_CHAR): WordTiming[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  let cursor = 0;
  return words.map((word) => {
    const startMs = cursor;
    cursor += Math.max(word.length, 1) * msPerChar;
    return { word, startMs };
  });
}

/** Find which viseme cue is active at a given playback time (or `rest` before/after all cues). */
export function visemeAt(cues: VisemeCue[], elapsedMs: number): Viseme {
  for (const cue of cues) {
    if (elapsedMs >= cue.startMs && elapsedMs < cue.startMs + cue.durationMs) {
      return cue.viseme;
    }
  }
  return 'rest';
}
