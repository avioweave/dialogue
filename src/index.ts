export {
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
} from './tree.ts';
export type {
  AdvanceResult,
  DialogueChoice,
  DialogueCondition,
  ConditionOperator,
  DialogueNode,
  DialogueState,
  DialogueTree,
  TreeValidationIssue,
} from './tree.ts';

export { VoiceDirector, WebSpeechVoiceBackend } from './voice.ts';
export type {
  SpeakOptions,
  SpeechHandle,
  SpeechSynthesisLike,
  SpeechSynthesisUtteranceCtor,
  SpeechSynthesisUtteranceLike,
  VoiceBackend,
  WordBoundaryEvent,
} from './voice.ts';

export {
  classifyWordViseme,
  estimateWordTimings,
  visemeAt,
  wordsToVisemeCues,
  LiveVisemeCueTracker,
} from './viseme.ts';
export type { Viseme, VisemeCue, WordTiming } from './viseme.ts';

export { applyCadence, flavorLine, pickLineVariant } from './personality.ts';
export type { LineVariants, Personality } from './personality.ts';
