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

export {
  classifyWordViseme,
  wordsToVisemeCues,
  estimateWordTimings,
  visemeAt
};
//# sourceMappingURL=chunk-QF2ZZ5UT.js.map