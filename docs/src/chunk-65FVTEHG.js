// src/viseme.ts
var DEFAULT_MS_PER_CHAR = 70;
function classifyWordViseme(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length === 0) return "rest";
  if (/^[mbp]/.test(w)) return "MBP";
  if (/^[fv]/.test(w)) return "FV";
  if (/^(wh|w|qu|q)/.test(w)) return "WQ";
  if (/^l/.test(w)) return "L";
  if (/^(oo|u)/.test(w)) return "OO";
  if (/^(oh|ow|o)/.test(w)) return "OH";
  if (/^(ee|ea|ie|i|e)/.test(w)) return "EE";
  if (/^[aeiou]/.test(w)) return "AA";
  return "consonant";
}
function wordsToVisemeCues(words) {
  return words.map((entry, index) => {
    const viseme = classifyWordViseme(entry.word);
    const next = words[index + 1];
    const estimatedEnd = entry.endMs ?? entry.startMs + Math.max(entry.word.length, 1) * DEFAULT_MS_PER_CHAR;
    const cappedEnd = next ? Math.min(estimatedEnd, next.startMs) : estimatedEnd;
    const durationMs = Math.max(cappedEnd - entry.startMs, 30);
    return { viseme, startMs: entry.startMs, durationMs, word: entry.word };
  });
}
function estimateWordTimings(text, msPerChar = DEFAULT_MS_PER_CHAR) {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  let cursor = 0;
  return words.map((word) => {
    const startMs = cursor;
    cursor += Math.max(word.length, 1) * msPerChar;
    return { word, startMs };
  });
}
function visemeAt(cues, elapsedMs) {
  for (const cue of cues) {
    if (elapsedMs >= cue.startMs && elapsedMs < cue.startMs + cue.durationMs) {
      return cue.viseme;
    }
  }
  return "rest";
}
function wordAtBoundary(text, charIndex, charLength) {
  if (charLength !== void 0) return text.slice(charIndex, charIndex + charLength);
  const match = /^\S+/.exec(text.slice(charIndex));
  return match ? match[0] : "";
}
var LiveVisemeCueTracker = class {
  constructor(msPerChar = DEFAULT_MS_PER_CHAR) {
    this.msPerChar = msPerChar;
  }
  msPerChar;
  closedCues = [];
  pending = null;
  /**
   * Record a word-boundary event reported mid-utterance. Accepts the same
   * shape as `voice.ts`'s `WordBoundaryEvent` without importing it, so this
   * module stays dependency-free like the rest of `viseme.ts`.
   */
  onBoundary(fullText, event) {
    this.closePending(event.elapsedMs);
    const word = wordAtBoundary(fullText, event.charIndex, event.charLength);
    if (word.length > 0) {
      this.pending = { word, startMs: event.elapsedMs };
    }
  }
  /** Close out any in-flight word when speech ends. */
  onEnd(elapsedMs) {
    this.closePending(elapsedMs);
  }
  /** Cues finalized so far, plus a best-effort estimate for the in-flight word (if any). */
  getActiveCues(nowElapsedMs) {
    if (!this.pending) return [...this.closedCues];
    const estimatedDuration = Math.max(this.pending.word.length, 1) * this.msPerChar;
    const openDuration = Math.max(nowElapsedMs - this.pending.startMs, estimatedDuration, 30);
    return [
      ...this.closedCues,
      {
        viseme: classifyWordViseme(this.pending.word),
        startMs: this.pending.startMs,
        durationMs: openDuration,
        word: this.pending.word
      }
    ];
  }
  closePending(elapsedMs) {
    if (!this.pending) return;
    const durationMs = Math.max(elapsedMs - this.pending.startMs, 30);
    this.closedCues.push({
      viseme: classifyWordViseme(this.pending.word),
      startMs: this.pending.startMs,
      durationMs,
      word: this.pending.word
    });
    this.pending = null;
  }
};

export {
  classifyWordViseme,
  wordsToVisemeCues,
  estimateWordTimings,
  visemeAt,
  LiveVisemeCueTracker
};
//# sourceMappingURL=chunk-65FVTEHG.js.map