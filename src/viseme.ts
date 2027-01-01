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

/** Pull the word actually spoken out of the full utterance text at a boundary event. */
function wordAtBoundary(text: string, charIndex: number, charLength: number | undefined): string {
  if (charLength !== undefined) return text.slice(charIndex, charIndex + charLength);
  const match = /^\S+/.exec(text.slice(charIndex));
  return match ? match[0] : '';
}

/**
 * Builds viseme cues incrementally from LIVE `SpeechSynthesis` word-boundary
 * events instead of the purely text-length-based estimate in
 * `estimateWordTimings`/`wordsToVisemeCues`. When real speech is actually
 * playing, its per-word timing is more accurate than a flat ms-per-char
 * guess (rendering speed varies by voice, punctuation, rate setting), so a
 * consumer with live boundary events should prefer this over the estimate.
 *
 * Usage: call `onBoundary()` as each `WordBoundaryEvent` arrives, `onEnd()`
 * when speech finishes, and read `getActiveCues(nowElapsedMs)` to drive a
 * mouth/rig -- it includes a best-effort estimated cue for the word
 * currently in flight (not yet closed by the next boundary) so the mouth
 * doesn't lag a full word behind.
 */
export class LiveVisemeCueTracker {
  private readonly closedCues: VisemeCue[] = [];
  private pending: { word: string; startMs: number } | null = null;

  constructor(private readonly msPerChar: number = DEFAULT_MS_PER_CHAR) {}

  /**
   * Record a word-boundary event reported mid-utterance. Accepts the same
   * shape as `voice.ts`'s `WordBoundaryEvent` without importing it, so this
   * module stays dependency-free like the rest of `viseme.ts`.
   */
  onBoundary(fullText: string, event: { charIndex: number; charLength?: number; elapsedMs: number }): void {
    this.closePending(event.elapsedMs);
    const word = wordAtBoundary(fullText, event.charIndex, event.charLength);
    if (word.length > 0) {
      this.pending = { word, startMs: event.elapsedMs };
    }
  }

  /** Close out any in-flight word when speech ends. */
  onEnd(elapsedMs: number): void {
    this.closePending(elapsedMs);
  }

  /** Cues finalized so far, plus a best-effort estimate for the in-flight word (if any). */
  getActiveCues(nowElapsedMs: number): VisemeCue[] {
    if (!this.pending) return [...this.closedCues];
    const estimatedDuration = Math.max(this.pending.word.length, 1) * this.msPerChar;
    const openDuration = Math.max(nowElapsedMs - this.pending.startMs, estimatedDuration, 30);
    return [
      ...this.closedCues,
      {
        viseme: classifyWordViseme(this.pending.word),
        startMs: this.pending.startMs,
        durationMs: openDuration,
        word: this.pending.word,
      },
    ];
  }

  private closePending(elapsedMs: number): void {
    if (!this.pending) return;
    const durationMs = Math.max(elapsedMs - this.pending.startMs, 30);
    this.closedCues.push({
      viseme: classifyWordViseme(this.pending.word),
      startMs: this.pending.startMs,
      durationMs,
      word: this.pending.word,
    });
    this.pending = null;
  }
}
