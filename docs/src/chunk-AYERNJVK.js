// src/personality.ts
function pickLineVariant(originalLine, variants, personality, seed = 0) {
  if (!variants) return originalLine;
  const tag = personality?.tags?.find((candidate) => variants[candidate] && variants[candidate].length > 0);
  const pool = (tag ? variants[tag] : void 0) ?? variants.default;
  if (!pool || pool.length === 0) return originalLine;
  const index = Math.abs(Math.floor(seed)) % pool.length;
  return pool[index] ?? originalLine;
}
function applyCadence(line, personality) {
  if (!personality) return line;
  let result = line;
  if ((personality.terse ?? 0) > 0.66) {
    const cut = result.search(/[,;]/);
    if (cut > 0) result = result.slice(0, cut).trim();
  }
  if ((personality.hesitant ?? 0) > 0.66 && !/^(uh|um)\b/i.test(result)) {
    result = `Uh... ${result[0]?.toLowerCase()}${result.slice(1)}`;
  }
  if ((personality.enthusiasm ?? 0) > 0.66) {
    result = result.replace(/[.!]*$/, "!");
  }
  return result;
}
function flavorLine(originalLine, variants, personality, seed = 0) {
  return applyCadence(pickLineVariant(originalLine, variants, personality, seed), personality);
}

export {
  pickLineVariant,
  applyCadence,
  flavorLine
};
//# sourceMappingURL=chunk-AYERNJVK.js.map