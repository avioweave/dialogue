/**
 * Personality-flavored line variation.
 *
 * Small templated variation (word choice, cadence markers like pauses and
 * interjections) keyed off an NPC's personality traits, so two NPCs sharing
 * the same tree node don't sound identical. This is deliberately NOT free
 * text generation -- it picks among pre-written variants and applies cheap
 * textual flourishes, per the project's no-runtime-LLM-dependency stance.
 */

/** Traits that bias which pre-written variant/flourish gets picked. */
export interface Personality {
  /** 0-1: higher favors terser lines and fewer interjections. */
  terse?: number;
  /** 0-1: higher favors exclamation/enthusiasm markers. */
  enthusiasm?: number;
  /** 0-1: higher inserts hesitation markers ("uh", "...") . */
  hesitant?: number;
  /** Free-form tag set a line's `variants` map can key off (e.g. "gruff", "cheerful"). */
  tags?: string[];
}

/** A line's alternate pre-written phrasings, keyed by personality tag or "default". */
export type LineVariants = Record<string, string[]>;

/**
 * Deterministic pick among a line's pre-written variants for a given
 * personality + a seed (so the same npc+node combo is stable within a
 * session but can differ between NPCs). Falls back to "default" variants,
 * then to the original line text if no variants are registered.
 */
export function pickLineVariant(
  originalLine: string,
  variants: LineVariants | undefined,
  personality: Personality | undefined,
  seed: number = 0,
): string {
  if (!variants) return originalLine;
  const tag = personality?.tags?.find((candidate) => variants[candidate] && variants[candidate].length > 0);
  const pool = (tag ? variants[tag] : undefined) ?? variants.default;
  if (!pool || pool.length === 0) return originalLine;
  const index = Math.abs(Math.floor(seed)) % pool.length;
  return pool[index] ?? originalLine;
}

/**
 * Apply cheap cadence flourishes to an already-chosen line: trailing
 * exclamation for high enthusiasm, a leading hesitation marker for high
 * hesitancy, and trimming for high terseness (drop trailing clauses after
 * the first comma/semicolon).
 */
export function applyCadence(line: string, personality: Personality | undefined): string {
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
    result = result.replace(/[.!]*$/, '!');
  }

  return result;
}

/** Convenience: pick a variant, then apply cadence flourishes, in one call. */
export function flavorLine(
  originalLine: string,
  variants: LineVariants | undefined,
  personality: Personality | undefined,
  seed: number = 0,
): string {
  return applyCadence(pickLineVariant(originalLine, variants, personality, seed), personality);
}
