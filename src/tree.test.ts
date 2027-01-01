import { describe, expect, it } from 'vitest';
import {
  advance,
  applyEffects,
  enter,
  evaluateCondition,
  evaluateConditions,
  getAvailableChoices,
  getNode,
  getStartNode,
  reachableNodeIds,
  validateTree,
  DialogueTreeError,
  type DialogueTree,
} from './tree.ts';

const tree: DialogueTree = {
  id: 'guard-intro',
  start: 'greet',
  nodes: {
    greet: {
      id: 'greet',
      speaker: 'guard',
      line: 'Halt. State your business.',
      choices: [
        { id: 'ask-quest', text: 'I hear you need help.', target: 'quest-offer' },
        {
          id: 'ask-locked',
          text: 'Let me through, I have the badge.',
          target: 'locked-reply',
          conditions: [{ key: 'hasBadge', op: 'truthy' }],
        },
        { id: 'leave', text: 'Never mind.', target: 'farewell' },
      ],
    },
    'quest-offer': {
      id: 'quest-offer',
      speaker: 'guard',
      line: "We've got bandits past the ridge.",
      effects: { questOffered: true },
      next: 'farewell',
    },
    'locked-reply': {
      id: 'locked-reply',
      speaker: 'guard',
      line: 'Ah, go right ahead.',
      next: 'farewell',
    },
    farewell: {
      id: 'farewell',
      speaker: 'guard',
      line: 'Move along.',
    },
    'gated-start': {
      id: 'gated-start',
      speaker: 'guard',
      line: 'You should not see this unless awake.',
      conditions: [{ key: 'awake', op: 'truthy' }],
    },
    dangling: {
      id: 'dangling',
      speaker: 'guard',
      line: 'Points nowhere useful but is reachable.',
      next: 'does-not-exist',
    },
  },
};

describe('evaluateCondition', () => {
  it('truthy/falsy', () => {
    expect(evaluateCondition({ key: 'a', op: 'truthy' }, { a: true })).toBe(true);
    expect(evaluateCondition({ key: 'a', op: 'truthy' }, { a: false })).toBe(false);
    expect(evaluateCondition({ key: 'a', op: 'falsy' }, { a: 0 })).toBe(true);
    expect(evaluateCondition({ key: 'a', op: 'falsy' }, { a: 1 })).toBe(false);
  });

  it('eq/neq', () => {
    expect(evaluateCondition({ key: 'stage', op: 'eq', value: 'start' }, { stage: 'start' })).toBe(true);
    expect(evaluateCondition({ key: 'stage', op: 'eq', value: 'start' }, { stage: 'end' })).toBe(false);
    expect(evaluateCondition({ key: 'stage', op: 'neq', value: 'start' }, { stage: 'end' })).toBe(true);
  });

  it('numeric comparisons', () => {
    expect(evaluateCondition({ key: 'gold', op: 'gt', value: 10 }, { gold: 20 })).toBe(true);
    expect(evaluateCondition({ key: 'gold', op: 'gt', value: 10 }, { gold: 5 })).toBe(false);
    expect(evaluateCondition({ key: 'gold', op: 'gte', value: 10 }, { gold: 10 })).toBe(true);
    expect(evaluateCondition({ key: 'gold', op: 'lt', value: 10 }, { gold: 5 })).toBe(true);
    expect(evaluateCondition({ key: 'gold', op: 'lte', value: 10 }, { gold: 10 })).toBe(true);
  });

  it('numeric comparisons fail safely on non-numeric operands', () => {
    expect(evaluateCondition({ key: 'gold', op: 'gt', value: 10 }, { gold: 'lots' as unknown as number })).toBe(
      false,
    );
    expect(evaluateCondition({ key: 'gold', op: 'gt', value: '10' as unknown as number }, { gold: 20 })).toBe(false);
  });

  it('throws on an unknown operator', () => {
    expect(() =>
      evaluateCondition({ key: 'a', op: 'between' as never }, { a: 1 }),
    ).toThrow(DialogueTreeError);
  });
});

describe('evaluateConditions', () => {
  it('is true for empty/undefined conditions', () => {
    expect(evaluateConditions(undefined, {})).toBe(true);
    expect(evaluateConditions([], {})).toBe(true);
  });

  it('ANDs multiple conditions', () => {
    const conditions = [
      { key: 'awake', op: 'truthy' as const },
      { key: 'gold', op: 'gte' as const, value: 5 },
    ];
    expect(evaluateConditions(conditions, { awake: true, gold: 5 })).toBe(true);
    expect(evaluateConditions(conditions, { awake: true, gold: 4 })).toBe(false);
    expect(evaluateConditions(conditions, { awake: false, gold: 5 })).toBe(false);
  });
});

describe('applyEffects', () => {
  it('merges without mutating the original state', () => {
    const state = { a: 1 };
    const result = applyEffects(state, { b: 2 });
    expect(result).toEqual({ a: 1, b: 2 });
    expect(state).toEqual({ a: 1 });
  });

  it('returns the same state when effects are undefined', () => {
    const state = { a: 1 };
    expect(applyEffects(state, undefined)).toBe(state);
  });
});

describe('getNode', () => {
  it('returns the node', () => {
    expect(getNode(tree, 'greet').speaker).toBe('guard');
  });

  it('throws a descriptive error for a missing node', () => {
    expect(() => getNode(tree, 'nope')).toThrow(/has no node "nope"/);
  });
});

describe('getStartNode', () => {
  it('returns the start node when its conditions pass', () => {
    expect(getStartNode(tree, {})?.id).toBe('greet');
  });

  it('returns null when the start node is gated out', () => {
    const gatedTree: DialogueTree = { ...tree, start: 'gated-start' };
    expect(getStartNode(gatedTree, {})).toBeNull();
    expect(getStartNode(gatedTree, { awake: true })?.id).toBe('gated-start');
  });
});

describe('getAvailableChoices', () => {
  it('filters out choices whose conditions fail', () => {
    const node = getNode(tree, 'greet');
    const withoutBadge = getAvailableChoices(node, {});
    expect(withoutBadge.map((c) => c.id)).toEqual(['ask-quest', 'leave']);

    const withBadge = getAvailableChoices(node, { hasBadge: true });
    expect(withBadge.map((c) => c.id)).toEqual(['ask-quest', 'ask-locked', 'leave']);
  });

  it('returns an empty array for a node with no choices', () => {
    expect(getAvailableChoices(getNode(tree, 'farewell'), {})).toEqual([]);
  });
});

describe('enter', () => {
  it('applies the start node effects and returns it', () => {
    const result = enter(tree, {});
    expect(result.node?.id).toBe('greet');
  });

  it('returns a null node when the start is gated out, state unchanged', () => {
    const gatedTree: DialogueTree = { ...tree, start: 'gated-start' };
    const result = enter(gatedTree, {});
    expect(result.node).toBeNull();
    expect(result.state).toEqual({});
  });
});

describe('advance', () => {
  it('follows a choice, applies its effects and the target node effects', () => {
    const { node, state } = advance(tree, getNode(tree, 'greet'), {}, 'ask-quest');
    expect(node?.id).toBe('quest-offer');
    expect(state).toEqual({ questOffered: true });
  });

  it('follows next when a node has no choices', () => {
    const { node } = advance(tree, getNode(tree, 'quest-offer'), {});
    expect(node?.id).toBe('farewell');
  });

  it('ends the conversation when there is no next and no choices', () => {
    const { node } = advance(tree, getNode(tree, 'farewell'), {});
    expect(node).toBeNull();
  });

  it('throws when choices exist but no choiceId was given', () => {
    expect(() => advance(tree, getNode(tree, 'greet'), {})).toThrow(/choiceId is required/);
  });

  it('throws for an unknown choice id', () => {
    expect(() => advance(tree, getNode(tree, 'greet'), {}, 'nope')).toThrow(/has no choice "nope"/);
  });

  it('throws when the chosen choice is not currently available', () => {
    expect(() => advance(tree, getNode(tree, 'greet'), {}, 'ask-locked')).toThrow(/not currently available/);
  });

  it('ends the conversation when the target node is gated out', () => {
    const treeWithGatedTarget: DialogueTree = {
      ...tree,
      nodes: {
        ...tree.nodes,
        greet: {
          ...getNode(tree, 'greet'),
          choices: [{ id: 'go', text: 'go', target: 'gated-start' }],
        },
      },
    };
    const { node } = advance(treeWithGatedTarget, getNode(treeWithGatedTarget, 'greet'), {}, 'go');
    expect(node).toBeNull();
  });

  it('throws when a choice targets a nonexistent node', () => {
    const brokenTree: DialogueTree = {
      ...tree,
      nodes: {
        ...tree.nodes,
        greet: {
          ...getNode(tree, 'greet'),
          choices: [{ id: 'go', text: 'go', target: 'nowhere' }],
        },
      },
    };
    expect(() => advance(brokenTree, getNode(brokenTree, 'greet'), {}, 'go')).toThrow(/has no node "nowhere"/);
  });
});

describe('reachableNodeIds', () => {
  it('walks choices and next pointers structurally, ignoring conditions', () => {
    const ids = reachableNodeIds(tree);
    expect(ids.has('greet')).toBe(true);
    expect(ids.has('quest-offer')).toBe(true);
    expect(ids.has('locked-reply')).toBe(true);
    expect(ids.has('farewell')).toBe(true);
    // not reachable from "greet"
    expect(ids.has('gated-start')).toBe(false);
    expect(ids.has('dangling')).toBe(false);
  });

  it('tolerates a dangling next pointer without throwing', () => {
    const danglingTree: DialogueTree = { ...tree, start: 'dangling' };
    const ids = reachableNodeIds(danglingTree);
    expect(ids.has('dangling')).toBe(true);
    expect(ids.has('does-not-exist')).toBe(false);
  });
});

describe('validateTree', () => {
  it('reports no issues for the well-formed fixture except the known unreachable/dangling fixtures', () => {
    const issues = validateTree(tree);
    // the fixture intentionally includes an unreachable gated-start node and
    // a dangling node with a broken `next` -- both should be caught.
    expect(issues).toContainEqual({ type: 'unreachable-node', nodeId: 'gated-start' });
    expect(issues).toContainEqual({ type: 'unreachable-node', nodeId: 'dangling' });
    expect(issues).toContainEqual({ type: 'dangling-next', nodeId: 'dangling', target: 'does-not-exist' });
  });

  it('is clean for a tree with no structural problems', () => {
    const cleanTree: DialogueTree = {
      id: 'clean',
      start: 'a',
      nodes: {
        a: { id: 'a', speaker: 'x', line: 'hi', next: 'b' },
        b: { id: 'b', speaker: 'x', line: 'bye' },
      },
    };
    expect(validateTree(cleanTree)).toEqual([]);
  });

  it('flags a dangling choice target', () => {
    const broken: DialogueTree = {
      id: 'broken',
      start: 'a',
      nodes: {
        a: { id: 'a', speaker: 'x', line: 'hi', choices: [{ id: 'go', text: 'go', target: 'nowhere' }] },
      },
    };
    expect(validateTree(broken)).toContainEqual({
      type: 'dangling-choice-target',
      nodeId: 'a',
      choiceId: 'go',
      target: 'nowhere',
    });
  });

  it('flags a missing start node', () => {
    const broken: DialogueTree = { id: 'broken', start: 'nope', nodes: {} };
    expect(validateTree(broken)).toContainEqual({ type: 'missing-start', start: 'nope' });
  });

  it('flags duplicate choice ids on the same node', () => {
    const broken: DialogueTree = {
      id: 'broken',
      start: 'a',
      nodes: {
        a: {
          id: 'a',
          speaker: 'x',
          line: 'hi',
          choices: [
            { id: 'go', text: 'go', target: 'a' },
            { id: 'go', text: 'go again', target: 'a' },
          ],
        },
      },
    };
    expect(validateTree(broken)).toContainEqual({ type: 'duplicate-choice-id', nodeId: 'a', choiceId: 'go' });
  });
});
