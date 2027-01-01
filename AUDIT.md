# Audit (2027-01-01)

Scope: audit `avioweave/dialogue` for genuine gaps in branching-tree edge cases,
viseme/voice sync accuracy, personality-driven response variety, live demo
coverage, and README accuracy -- fix what's real, document what isn't, against
the v1 commit (67fd527) plus the future-tool note (333ae0e). No PR; pushed
directly to `main` per instruction.

## Fixed in this pass

1. **Tree validation didn't actually validate (branching tree edge case).**
   The README described `reachableNodeIds()` as "the intended lint check" for
   an authoring tool to "flag any node the draft left dangling or
   unreachable" -- but `reachableNodeIds()` only *computes the reachable set*;
   when a walk hits a `next`/choice `target` that doesn't resolve to a real
   node, it just silently drops that id from the result (`if (!node)
   continue;`) rather than reporting the broken reference. Calling it a lint
   check was not accurate: using it as one requires the caller to separately
   diff its result against every authored node id themselves, and it *never*
   surfaces a dangling reference at all, only an unreached-but-real node.
   Added `validateTree(tree): TreeValidationIssue[]` to `src/tree.ts`, which
   reports: a missing start node, dangling `next` targets, dangling choice
   targets, duplicate choice ids on one node, and nodes unreachable from
   start. 9 new tests. README's future-tool section now points at
   `validateTree()` instead of `reachableNodeIds()` and states the
   distinction explicitly.

2. **Viseme/voice sync never actually used real sync data (the literal
   accuracy gap the task named).** In `docs/demo.js`, `speakLine()` always
   drove the mouth rig from `wordsToVisemeCues(estimateWordTimings(text))` --
   a flat text-length guess (70ms/char) computed once before speech even
   started. The `onBoundary` handler for real Web Speech API word-boundary
   events existed and had a comment saying "re-derive cues from real
   boundary timing once we have at least one," but it only wrote debug text
   into a status `<pre>` and never fed the real timing back into the
   animation loop -- so whenever real voice was playing, the mouth still ran
   on the pre-speech estimate the whole time, not the actual word timing.
   Added `LiveVisemeCueTracker` to `src/viseme.ts` (dependency-free, same
   pattern as the rest of that module): closes a viseme cue's real duration
   each time the next boundary event arrives, and returns a best-effort
   estimated cue for the word currently in flight so the mouth doesn't lag a
   full word behind. 6 new tests (closing on real elapsed time, in-flight
   estimate, charIndex-only word extraction, `onEnd` finalization, the
   duration floor). Wired into `docs/demo.js`: once boundary events start
   arriving it switches to live cues; falls back to the estimate when the
   Web Speech API is unavailable (unchanged for that path) -- the demo panel
   now also prints which source (`live boundary events` vs `estimated`) is
   actually driving the mouth, which it also didn't do before (it only
   showed raw boundary numbers, not whether they were being used).

3. **Personality-driven variety only existed on 2 of 6 sample-tree nodes.**
   `docs/sample-tree.js`'s two NPCs (gruff/cheerful guard) only had
   line-variant overrides for `greet` and `farewell`; the four nodes in
   between (`quest-offer`, `quest-accepted`, `quest-declined`,
   `badge-reply`) spoke the exact same text regardless of which NPC you
   picked, so most of an actual conversation demonstrated zero personality
   variety even though the library fully supports it. Added a variant for
   every node for both personalities, matching the existing
   `{tag: [lines]}` shape and tone (terse/gruff vs. enthusiastic/cheerful).
   No library code changed -- `flavorLine`/`pickLineVariant` already
   supported this; it was purely thin demo content.

4. **README accuracy**: fixed the `reachableNodeIds()`-as-lint-check claim
   above; Status section now documents the v1.1 changes and the accurate
   test count (84).

All 84 tests pass (`npm test`), `npm run build` succeeds, and `docs/src/`
was re-synced from the rebuilt `dist/` (the repo's documented "no build
step -- `docs/src/` is the committed ESM build output" convention).

## Audited and found solid (no fix needed)

- **Condition evaluation edge cases** (`evaluateCondition`): numeric ops
  fail closed (not throw) on non-numeric operands, already tested.
  `truthy`/`falsy` on `0`/`''`/`undefined` behave correctly.
- **`advance()` choice-vs-next precedence, gated targets, missing choiceId,
  unknown choiceId, choice whose own conditions fail mid-advance** -- all
  already covered by existing tests and behave correctly (throw with a
  descriptive message, or end the conversation, as documented).
- **Empty `choices: []` vs. `undefined` choices** -- both correctly fall
  through to `node.next`/end-of-conversation; `getAvailableChoices` and
  `advance` treat them identically.
- **Cadence flourish ordering in `applyCadence`** (terse-trim, then
  hesitation prefix, then enthusiasm suffix) -- already tested in
  combination and produces sensible output; no ordering bug found.
- **`WebSpeechVoiceBackend` voice resolution** (exact name -> exact lang ->
  lang-prefix -> null) and the `elapsedTime` vs. `Date.now()` fallback for
  boundary events -- both already tested and correct.

## Genuinely out of scope (documented honestly, not fixed here)

- **Real phoneme-accurate viseme mapping.** `classifyWordViseme()` is an
  explicitly-documented heuristic (dominant-letter-pattern -> one of 10
  viseme buckets) because the Web Speech API exposes only word-boundary
  timing, not phoneme timing. `LiveVisemeCueTracker` (added here) fixes the
  *timing* half of the sync problem (using real per-word duration instead
  of a flat estimate), but the *shape* half -- a word mapped to one mouth
  shape for its whole duration, rather than shifting shape per phoneme
  within the word -- is an inherent limit of not having phoneme data at
  all, and fixing that would mean building (or integrating) real
  audio-driven/phoneme-level lip-sync, which the README's own non-goals
  section already scopes out of this repo ("no TTS model lives in this
  repo"; the escape hatch is a future pre-recorded/AI-voice backend with a
  timing sidecar file implementing the same `VoiceBackend` interface).
- **Repeat-visit personality variety.** `pickLineVariant` is deterministic
  by design (`seed` -> stable pick within a session), so an NPC always
  says the exact same variant for a given node across repeated
  conversations or repeated tree loops. This is consistent with the
  project's small-niche / no-runtime-LLM-dependency stance (an NPC's
  response isn't meant to drift turn to turn), but it does mean "variety"
  here is strictly cross-NPC (two guards differ), not cross-visit (one
  guard is the same every time). Adding visit-counted rotation through a
  variant pool is a reasonable future extension but is new behavior, not a
  bug fix, and touches the public `pickLineVariant`/`flavorLine` signature
  -- left undone rather than speculatively redesigning the API.
- **Live headless browser verification**: done locally (the cloud browser
  tool in this environment can't reach `127.0.0.1`, so a local Playwright
  Chromium was installed and driven directly against the rebuilt `docs/`
  served over `python3 -m http.server`). Verified: zero console/page
  errors; `validateTree(tree)` on the sample tree returns no issues and the
  demo's lint panel shows that; switching the NPC selector and walking the
  `quest-offer` branch shows genuinely different per-node text for
  gruff vs. cheerful (previously identical past `greet`); a full real
  click-through (greet -> quest accepted -> farewell -> conversation
  ended) applies conditions/effects correctly and renders the expected
  choice buttons at each step; toggling voice off, Replay, and Restart
  all run without throwing. Not independently re-checked against the
  live `https://avioweave.github.io/dialogue/` Pages URL after this push
  (Pages needs a rebuild cycle) -- the local verification above exercises
  the exact same `docs/` files this push ships, so it should carry over,
  but that's a real distinction worth stating rather than implying the
  live URL itself was polled post-deploy.
