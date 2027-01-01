# AvioWeave Dialogue

Voice acting and branching conversation for AvioWeave NPCs — one of the standing criticisms of
AI-generated games Lewis wants this org to actually address, not hand-wave.

## Why this repo exists

Lewis (2026-12-31): *"we probably need something to take care of some of the criticisms of ai
generated games - voice acting, character creation, depth, story, etc."* Dialogue delivery (does
an NPC sound alive, does a conversation branch meaningfully, is there any throughline) is one of
the most visible of those criticisms — a silent text-popup NPC reads as hollow no matter how good
the 3D model is.

## Scope

1. **Branching dialogue trees** — `src/tree.ts`: nodes with speaker, line, conditions (flags,
   inventory, quest state from `quests`), and choices. Framework-agnostic data format (JSON) so
   any repo's NPC can own a tree without a hard dependency on a UI.
2. **Voice delivery** — `src/voice.ts`: a thin adapter over the **Web Speech API**
   (`SpeechSynthesisUtterance`) for zero-cost, zero-dependency voice-over in the browser demo, with
   a documented escape hatch to swap in pre-recorded/AI-generated voice clips per line later
   (same interface, different backend). Don't build a TTS model here — that's a much bigger
   project than this org needs right now; wire the browser-native one first so every NPC *can*
   speak today, and leave the interface open for better voices later.
3. **Personality-flavored line variation** — small templated variation (word choice, cadence
   markers like pauses/interjections) keyed off an NPC's personality traits, so two NPCs with the
   same tree node don't sound identical. This is where `minds`' intent-classifier idea could
   eventually pick among several pre-written line variants rather than generating free text.
4. **Lip-sync hook** — `src/viseme.ts`: map the Web Speech API's approximate word-boundary timing
   (or phoneme estimate from text) to a small viseme set so `people`'s rigged character mouths
   can move roughly in time with speech, even without real audio-driven lip-sync.
5. **Subtitle/caption rendering** — accessibility matters and it's cheap: render the current line
   as on-screen text synced to speech start/end.

## Consumers

- `people` — character models get a `speak(treeNodeId)` call.
- `quests` — quest-giver/quest-complete dialogue nodes are quest-state-aware via the condition
  system in (1).
- `npc` scheduling from `minds` — an NPC's current activity state can gate which dialogue tree is
  even available (don't let a sleeping NPC start a quest conversation).

## Non-goals

- Not building a generative dialogue/chat model. Branching trees plus template variation, per the
  project's small-niche-model philosophy — no general LLM dependency at runtime. An NPC's tree is
  authored data walked by deterministic code (`src/tree.ts`); nothing re-decides a line or a branch
  live, on every conversation turn.

## Future tool: LLM tree-authoring assistant (not built yet)

Org standard (Lewis, LLM-as-compiler-vs-interpreter rule): an LLM may produce a deterministic
artifact **once**, which then runs identically every time — it must never re-decide runtime
behavior on every turn. The one-time authoring step this repo's format is designed for:

- A CLI/script (future `tools/author-tree.ts` or similar, not started) that takes a short prompt
  (NPC personality, scene goal, quest hooks) and calls an LLM **once** to draft a
  `DialogueTree` JSON document matching the `src/tree.ts` shapes above.
- The output is committed as a plain JSON/TS asset and reviewed/edited like any other authored
  content — the LLM is a drafting aid for a human author, not a thing the game calls at runtime.
- `validateTree()` (in `src/tree.ts`) is the intended lint check for that tool's output: it flags
  dangling `next`/choice targets, duplicate choice ids on one node, a missing start node, and any
  authored node the draft left structurally unreachable from `start`. (`reachableNodeIds()` alone
  only computes the reachable set — it silently drops broken references rather than flagging them,
  so it's not sufficient as a lint by itself; `validateTree()` is built on top of it for that reason.)
- Runtime stays exactly `enter()`/`advance()` over the compiled tree — no network call, no
  inference cost, no non-determinism, regardless of whether the tree was hand-written or
  LLM-drafted.

## Install

```
npm install @avioweave/dialogue
```

```ts
import { enter, advance, VoiceDirector, WebSpeechVoiceBackend, flavorLine } from '@avioweave/dialogue';
```

## Demo

Live branching conversation with real voice-over, personality-flavored captions, and a
viseme-driven mouth shape: https://avioweave.github.io/dialogue/ (`docs/`, no build step --
`docs/src/` is the committed ESM build output).

## Status

v1 (2026-12-31): `src/tree.ts` (tree model + condition evaluation + traversal), `src/voice.ts`
(Web Speech API backend behind a swappable `VoiceBackend` interface), `src/viseme.ts`
(word-boundary-to-viseme heuristic), `src/personality.ts` (line variants + cadence flourishes),
73 unit tests (vitest, mocked SpeechSynthesis for the voice layer), and the `docs/` Pages demo
above. See `avioweave/avioweave` tracker for what's next (real `people` rig hookup, `quests`
condition wiring).

v1.1 (2027-01-01, genuine-gap audit, see `AUDIT.md`): `validateTree()` in `src/tree.ts` (real
structural lint -- dangling `next`/choice targets, duplicate choice ids, missing start, authored
nodes unreachable from start; `reachableNodeIds()` alone did not actually flag broken references,
only silently drop them). `LiveVisemeCueTracker` in `src/viseme.ts` builds viseme cues from real
Web Speech `onBoundary` timing instead of only the text-length estimate -- the demo's `onBoundary`
handler previously logged boundary data but never fed it back into the mouth animation, so the
rig always ran on estimated timing even when real boundary events were available; it now prefers
live timing once boundary events start arriving. Demo: wired `validateTree()` into a visible lint
panel, and gave both sample NPCs personality-flavored variants on every node of the sample tree
(previously only `greet`/`farewell` varied; the other four nodes spoke identically regardless of
personality). 84 unit tests total. See `AUDIT.md` for what this pass found was genuinely out of
scope for a library-level fix.
