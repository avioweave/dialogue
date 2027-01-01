/**
 * Branching dialogue tree data model.
 *
 * A dialogue tree is plain JSON so any repo's NPC can own one without a hard
 * dependency on a UI or rendering library. The only behavior layered on top
 * of the data is condition evaluation (gating nodes/choices against a simple
 * flag/state object) and traversal helpers.
 */

/** Flat state bag a tree is evaluated against: flags, counters, quest stages. */
export type DialogueState = Record<string, string | number | boolean | undefined>;

/** Comparison operators supported by a single condition clause. */
export type ConditionOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'truthy' | 'falsy';

/**
 * A single condition clause: `state[key] <op> value`.
 * `truthy`/`falsy` ignore `value`.
 */
export interface DialogueCondition {
  key: string;
  op: ConditionOperator;
  value?: string | number | boolean;
}

/** A player-facing choice leading to another node, itself optionally gated. */
export interface DialogueChoice {
  id: string;
  /** Text shown to the player for this choice. */
  text: string;
  /** Node this choice leads to. */
  target: string;
  /** All conditions must pass (AND) for the choice to be offered. */
  conditions?: DialogueCondition[];
  /** State patch applied when this choice is taken (e.g. set a flag). */
  effects?: Record<string, string | number | boolean>;
}

/** A single line in a dialogue tree: who speaks, what's said, and where it can lead. */
export interface DialogueNode {
  id: string;
  /** Speaker identifier (an NPC id, "player", or a narrator tag). */
  speaker: string;
  /** The line of dialogue. May contain `{varName}` personality/template slots. */
  line: string;
  /** All conditions must pass (AND) for this node to be reachable/shown. */
  conditions?: DialogueCondition[];
  /** Branching choices. Omit for a linear node. */
  choices?: DialogueChoice[];
  /** Automatic next node when there are no choices (linear continuation). */
  next?: string;
  /** State patch applied when this node is entered. */
  effects?: Record<string, string | number | boolean>;
}

/** A complete tree: id, entry point, and every node keyed by id. */
export interface DialogueTree {
  id: string;
  /** Node id the conversation starts at. */
  start: string;
  nodes: Record<string, DialogueNode>;
}

export class DialogueTreeError extends Error {}

/** Evaluate a single condition clause against a state bag. */
export function evaluateCondition(condition: DialogueCondition, state: DialogueState): boolean {
  const actual = state[condition.key];
  switch (condition.op) {
    case 'truthy':
      return Boolean(actual);
    case 'falsy':
      return !actual;
    case 'eq':
      return actual === condition.value;
    case 'neq':
      return actual !== condition.value;
    case 'gt':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual > condition.value;
    case 'gte':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual >= condition.value;
    case 'lt':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual < condition.value;
    case 'lte':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual <= condition.value;
    default: {
      const exhaustive: never = condition.op;
      throw new DialogueTreeError(`Unknown condition operator: ${String(exhaustive)}`);
    }
  }
}

/** Evaluate a list of conditions as a logical AND. An empty/absent list always passes. */
export function evaluateConditions(
  conditions: DialogueCondition[] | undefined,
  state: DialogueState,
): boolean {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every((condition) => evaluateCondition(condition, state));
}

/** Apply a node/choice effects patch to a state bag, returning a new state (does not mutate). */
export function applyEffects(
  state: DialogueState,
  effects: Record<string, string | number | boolean> | undefined,
): DialogueState {
  if (!effects) return state;
  return { ...state, ...effects };
}

/** Look up a node by id, throwing a descriptive error if it's missing. */
export function getNode(tree: DialogueTree, nodeId: string): DialogueNode {
  const node = tree.nodes[nodeId];
  if (!node) {
    throw new DialogueTreeError(`Dialogue tree "${tree.id}" has no node "${nodeId}"`);
  }
  return node;
}

/** The node the conversation should open on, honoring its own conditions (null if gated out). */
export function getStartNode(tree: DialogueTree, state: DialogueState): DialogueNode | null {
  const node = getNode(tree, tree.start);
  return evaluateConditions(node.conditions, state) ? node : null;
}

/** Choices available from a node for the given state (conditions passing, in authored order). */
export function getAvailableChoices(node: DialogueNode, state: DialogueState): DialogueChoice[] {
  if (!node.choices) return [];
  return node.choices.filter((choice) => evaluateConditions(choice.conditions, state));
}

/** Result of advancing the conversation by one step. */
export interface AdvanceResult {
  /** The node now current, or null if the conversation has ended. */
  node: DialogueNode | null;
  /** State after any effects from entering the node were applied. */
  state: DialogueState;
}

/**
 * Advance from the current node either by following a chosen choice id, or
 * (when the node has no choices) by its `next` pointer. Applies node and
 * choice effects along the way. Throws if the node/choice/target is invalid
 * or a chosen choice's conditions do not pass.
 */
export function advance(tree: DialogueTree, node: DialogueNode, state: DialogueState, choiceId?: string): AdvanceResult {
  let nextState = state;
  let targetId: string | undefined;

  if (node.choices && node.choices.length > 0) {
    if (choiceId === undefined) {
      throw new DialogueTreeError(`Node "${node.id}" has choices; a choiceId is required to advance`);
    }
    const choice = node.choices.find((candidate) => candidate.id === choiceId);
    if (!choice) {
      throw new DialogueTreeError(`Node "${node.id}" has no choice "${choiceId}"`);
    }
    if (!evaluateConditions(choice.conditions, nextState)) {
      throw new DialogueTreeError(`Choice "${choiceId}" on node "${node.id}" is not currently available`);
    }
    nextState = applyEffects(nextState, choice.effects);
    targetId = choice.target;
  } else {
    targetId = node.next;
  }

  if (targetId === undefined) {
    return { node: null, state: nextState };
  }

  const targetNode = getNode(tree, targetId);
  if (!evaluateConditions(targetNode.conditions, nextState)) {
    return { node: null, state: nextState };
  }
  nextState = applyEffects(nextState, targetNode.effects);
  return { node: targetNode, state: nextState };
}

/**
 * Enter a tree from the start, applying its start node's effects.
 * Returns null node if the start node itself is gated out by conditions.
 */
export function enter(tree: DialogueTree, state: DialogueState): AdvanceResult {
  const node = getStartNode(tree, state);
  if (!node) return { node: null, state };
  return { node, state: applyEffects(state, node.effects) };
}

/**
 * Walk every statically reachable node id from `start`, ignoring runtime
 * conditions (a structural reachability check, useful for authoring/lint
 * tools and tests to catch dangling or unreachable nodes).
 *
 * Note: this walk silently drops any `next`/choice `target` that doesn't
 * resolve to a real node -- a broken reference just never gets added to the
 * returned set. It does NOT by itself flag that the reference was broken
 * (an authored node id, a typo'd target, and "never visited this run" all
 * look identical from this function alone). Use `validateTree()` below to
 * actually surface dangling references and authored-but-unreachable nodes.
 */
export function reachableNodeIds(tree: DialogueTree): Set<string> {
  const seen = new Set<string>();
  const stack = [tree.start];
  while (stack.length > 0) {
    const id = stack.pop();
    if (id === undefined || seen.has(id)) continue;
    const node = tree.nodes[id];
    if (!node) continue;
    seen.add(id);
    if (node.next) stack.push(node.next);
    for (const choice of node.choices ?? []) {
      stack.push(choice.target);
    }
  }
  return seen;
}

/** A single structural problem found by `validateTree()`. */
export type TreeValidationIssue =
  | { type: 'missing-start'; start: string }
  | { type: 'dangling-next'; nodeId: string; target: string }
  | { type: 'dangling-choice-target'; nodeId: string; choiceId: string; target: string }
  | { type: 'duplicate-choice-id'; nodeId: string; choiceId: string }
  | { type: 'unreachable-node'; nodeId: string };

/**
 * Authoring-time lint for a tree: every `next`/choice `target` resolves to a
 * real node, every node's choice ids are unique, and every authored node is
 * reachable from `start` (ignoring runtime conditions, same as
 * `reachableNodeIds`). This is the actual validation the README's
 * LLM-tree-authoring-assistant section describes -- `reachableNodeIds` alone
 * does not catch dangling references, only unreachable ones, and only if you
 * diff its result against every authored node id yourself.
 */
export function validateTree(tree: DialogueTree): TreeValidationIssue[] {
  const issues: TreeValidationIssue[] = [];

  if (!tree.nodes[tree.start]) {
    issues.push({ type: 'missing-start', start: tree.start });
  }

  for (const node of Object.values(tree.nodes)) {
    if (node.next !== undefined && !tree.nodes[node.next]) {
      issues.push({ type: 'dangling-next', nodeId: node.id, target: node.next });
    }

    const seenChoiceIds = new Set<string>();
    for (const choice of node.choices ?? []) {
      if (seenChoiceIds.has(choice.id)) {
        issues.push({ type: 'duplicate-choice-id', nodeId: node.id, choiceId: choice.id });
      }
      seenChoiceIds.add(choice.id);
      if (!tree.nodes[choice.target]) {
        issues.push({ type: 'dangling-choice-target', nodeId: node.id, choiceId: choice.id, target: choice.target });
      }
    }
  }

  const reachable = reachableNodeIds(tree);
  for (const nodeId of Object.keys(tree.nodes)) {
    if (!reachable.has(nodeId)) {
      issues.push({ type: 'unreachable-node', nodeId });
    }
  }

  return issues;
}
