// src/tree.ts
var DialogueTreeError = class extends Error {
};
function evaluateCondition(condition, state) {
  const actual = state[condition.key];
  switch (condition.op) {
    case "truthy":
      return Boolean(actual);
    case "falsy":
      return !actual;
    case "eq":
      return actual === condition.value;
    case "neq":
      return actual !== condition.value;
    case "gt":
      return typeof actual === "number" && typeof condition.value === "number" && actual > condition.value;
    case "gte":
      return typeof actual === "number" && typeof condition.value === "number" && actual >= condition.value;
    case "lt":
      return typeof actual === "number" && typeof condition.value === "number" && actual < condition.value;
    case "lte":
      return typeof actual === "number" && typeof condition.value === "number" && actual <= condition.value;
    default: {
      const exhaustive = condition.op;
      throw new DialogueTreeError(`Unknown condition operator: ${String(exhaustive)}`);
    }
  }
}
function evaluateConditions(conditions, state) {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every((condition) => evaluateCondition(condition, state));
}
function applyEffects(state, effects) {
  if (!effects) return state;
  return { ...state, ...effects };
}
function getNode(tree, nodeId) {
  const node = tree.nodes[nodeId];
  if (!node) {
    throw new DialogueTreeError(`Dialogue tree "${tree.id}" has no node "${nodeId}"`);
  }
  return node;
}
function getStartNode(tree, state) {
  const node = getNode(tree, tree.start);
  return evaluateConditions(node.conditions, state) ? node : null;
}
function getAvailableChoices(node, state) {
  if (!node.choices) return [];
  return node.choices.filter((choice) => evaluateConditions(choice.conditions, state));
}
function advance(tree, node, state, choiceId) {
  let nextState = state;
  let targetId;
  if (node.choices && node.choices.length > 0) {
    if (choiceId === void 0) {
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
  if (targetId === void 0) {
    return { node: null, state: nextState };
  }
  const targetNode = getNode(tree, targetId);
  if (!evaluateConditions(targetNode.conditions, nextState)) {
    return { node: null, state: nextState };
  }
  nextState = applyEffects(nextState, targetNode.effects);
  return { node: targetNode, state: nextState };
}
function enter(tree, state) {
  const node = getStartNode(tree, state);
  if (!node) return { node: null, state };
  return { node, state: applyEffects(state, node.effects) };
}
function reachableNodeIds(tree) {
  const seen = /* @__PURE__ */ new Set();
  const stack = [tree.start];
  while (stack.length > 0) {
    const id = stack.pop();
    if (id === void 0 || seen.has(id)) continue;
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
function validateTree(tree) {
  const issues = [];
  if (!tree.nodes[tree.start]) {
    issues.push({ type: "missing-start", start: tree.start });
  }
  for (const node of Object.values(tree.nodes)) {
    if (node.next !== void 0 && !tree.nodes[node.next]) {
      issues.push({ type: "dangling-next", nodeId: node.id, target: node.next });
    }
    const seenChoiceIds = /* @__PURE__ */ new Set();
    for (const choice of node.choices ?? []) {
      if (seenChoiceIds.has(choice.id)) {
        issues.push({ type: "duplicate-choice-id", nodeId: node.id, choiceId: choice.id });
      }
      seenChoiceIds.add(choice.id);
      if (!tree.nodes[choice.target]) {
        issues.push({ type: "dangling-choice-target", nodeId: node.id, choiceId: choice.id, target: choice.target });
      }
    }
  }
  const reachable = reachableNodeIds(tree);
  for (const nodeId of Object.keys(tree.nodes)) {
    if (!reachable.has(nodeId)) {
      issues.push({ type: "unreachable-node", nodeId });
    }
  }
  return issues;
}

export {
  DialogueTreeError,
  evaluateCondition,
  evaluateConditions,
  applyEffects,
  getNode,
  getStartNode,
  getAvailableChoices,
  advance,
  enter,
  reachableNodeIds,
  validateTree
};
//# sourceMappingURL=chunk-D4QPQYL3.js.map