import { describe, expect, it } from 'vitest';
import { applyCadence, flavorLine, pickLineVariant } from './personality.ts';

describe('pickLineVariant', () => {
  const variants = {
    default: ['Hello there.', 'Greetings.'],
    gruff: ['What do you want.'],
  };

  it('returns the original line when no variants are registered', () => {
    expect(pickLineVariant('Hi.', undefined, { tags: ['gruff'] }, 0)).toBe('Hi.');
  });

  it('picks from the tag-matching pool when personality has a matching tag', () => {
    expect(pickLineVariant('Hi.', variants, { tags: ['gruff'] }, 0)).toBe('What do you want.');
  });

  it('falls back to default when no tag matches', () => {
    expect(pickLineVariant('Hi.', variants, { tags: ['cheerful'] }, 0)).toBe('Hello there.');
  });

  it('falls back to default when personality is undefined', () => {
    expect(pickLineVariant('Hi.', variants, undefined, 1)).toBe('Greetings.');
  });

  it('is deterministic for a given seed and wraps via modulo', () => {
    expect(pickLineVariant('Hi.', variants, undefined, 0)).toBe('Hello there.');
    expect(pickLineVariant('Hi.', variants, undefined, 1)).toBe('Greetings.');
    expect(pickLineVariant('Hi.', variants, undefined, 2)).toBe('Hello there.');
  });

  it('falls back to the original line when the matched pool is empty', () => {
    expect(pickLineVariant('Hi.', { default: [] }, undefined, 0)).toBe('Hi.');
  });
});

describe('applyCadence', () => {
  it('returns the line unchanged when personality is undefined', () => {
    expect(applyCadence('Hello, friend.', undefined)).toBe('Hello, friend.');
  });

  it('trims trailing clauses for high terseness', () => {
    expect(applyCadence('Hello, friend, how are you.', { terse: 0.9 })).toBe('Hello');
  });

  it('does not trim for low terseness', () => {
    expect(applyCadence('Hello, friend.', { terse: 0.1 })).toBe('Hello, friend.');
  });

  it('adds a hesitation marker for high hesitancy', () => {
    expect(applyCadence('I think so.', { hesitant: 0.9 })).toBe('Uh... i think so.');
  });

  it('does not double up a hesitation marker already present', () => {
    expect(applyCadence('Um, maybe.', { hesitant: 0.9 })).toBe('Um, maybe.');
  });

  it('replaces trailing punctuation with an exclamation for high enthusiasm', () => {
    expect(applyCadence('We did it.', { enthusiasm: 0.9 })).toBe('We did it!');
  });

  it('combines multiple cadence effects', () => {
    const result = applyCadence('Well, I suppose so.', { hesitant: 0.9, enthusiasm: 0.9 });
    expect(result.startsWith('Uh...')).toBe(true);
    expect(result.endsWith('!')).toBe(true);
  });
});

describe('flavorLine', () => {
  it('picks a variant then applies cadence in one call', () => {
    const variants = { default: ['we did it.'] };
    expect(flavorLine('fallback', variants, { enthusiasm: 0.9 }, 0)).toBe('we did it!');
  });

  it('applies cadence to the original line when no variants exist', () => {
    expect(flavorLine('We did it.', undefined, { enthusiasm: 0.9 }, 0)).toBe('We did it!');
  });
});
