// AvioWeave Dialogue demo. window.demo exposes a small API for headless checks.
import { enter, advance, getAvailableChoices, validateTree } from './src/tree.js';
import { VoiceDirector, WebSpeechVoiceBackend } from './src/voice.js';
import { estimateWordTimings, wordsToVisemeCues, visemeAt, LiveVisemeCueTracker } from './src/viseme.js';
import { flavorLine } from './src/personality.js';
import { tree, personalities } from './sample-tree.js';

const $ = (id) => document.getElementById(id);
const faceName = $('speaker-name');
const mouth = $('mouth');
const capSpeaker = $('cap-speaker');
const capText = $('cap-text');
const choicesEl = $('choices');
const npcSel = $('npcSel');
const rateOut = $('rateOut');
const pitchOut = $('pitchOut');
const rateInput = $('rateInput');
const pitchInput = $('pitchInput');
const voiceToggle = $('voiceToggle');
const stateDump = $('stateDump');
const visemeDump = $('visemeDump');
const restartBtn = $('restartBtn');
const replayBtn = $('replayBtn');
const speechNote = $('speechNote');
const validateDump = $('validateDump');

const treeIssues = validateTree(tree);
validateDump.textContent =
  treeIssues.length === 0
    ? 'No structural issues found (all next/choice targets resolve, no duplicate choice ids, every node reachable).'
    : JSON.stringify(treeIssues, null, 2);

const backend = new WebSpeechVoiceBackend();
const director = new VoiceDirector(backend);
speechNote.textContent = director.available
  ? 'Web Speech API detected -- voice playback enabled.'
  : 'Web Speech API not available in this browser/context -- captions and visemes still run on estimated timing.';

let state = {};
let currentNode = null;
let currentLineText = '';
let currentHandle = null;
let rafId = null;
let playStartMs = 0;
let cues = [];
let liveTracker = null;
let usingLiveCues = false;

const VISEME_SHAPES = {
  rest: { w: 54, h: 20, radius: 10 },
  AA: { w: 70, h: 44, radius: 22 },
  EE: { w: 78, h: 14, radius: 8 },
  OH: { w: 48, h: 40, radius: 24 },
  OO: { w: 30, h: 30, radius: 15 },
  FV: { w: 54, h: 12, radius: 6 },
  MBP: { w: 44, h: 6, radius: 4 },
  L: { w: 50, h: 28, radius: 10 },
  WQ: { w: 34, h: 26, radius: 16 },
  consonant: { w: 54, h: 18, radius: 9 },
};

function applyVisemeShape(viseme) {
  const shape = VISEME_SHAPES[viseme] ?? VISEME_SHAPES.rest;
  mouth.style.width = `${shape.w}px`;
  mouth.style.height = `${shape.h}px`;
  mouth.style.borderRadius = `${shape.radius}px`;
  mouth.dataset.viseme = viseme;
}

function currentNpc() {
  return personalities[npcSel.value];
}

function renderState() {
  stateDump.textContent = JSON.stringify(state, null, 2);
}

function stopAnimation() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  applyVisemeShape('rest');
}

function animateVisemes() {
  const elapsed = Date.now() - playStartMs;
  const activeCues = usingLiveCues ? liveTracker.getActiveCues(elapsed) : cues;
  const viseme = visemeAt(activeCues, elapsed);
  applyVisemeShape(viseme);
  const source = usingLiveCues ? 'live boundary events' : 'estimated (no speech or no boundary events yet)';
  visemeDump.textContent = `elapsed: ${elapsed}ms\nviseme: ${viseme}\ncues: ${activeCues.length}\nsource: ${source}`;
  const last = activeCues[activeCues.length - 1];
  if (last && !usingLiveCues && elapsed > last.startMs + last.durationMs + 200) {
    stopAnimation();
    return;
  }
  rafId = requestAnimationFrame(animateVisemes);
}

function speakLine(text) {
  director.stopAll();
  stopAnimation();
  cues = wordsToVisemeCues(estimateWordTimings(text));
  liveTracker = new LiveVisemeCueTracker();
  usingLiveCues = false;
  const npc = currentNpc();
  playStartMs = Date.now();

  if (voiceToggle.checked && director.available) {
    currentHandle = director.speak(text, {
      rate: Number(rateInput.value),
      pitch: Number(pitchInput.value),
      onStart: () => {
        playStartMs = Date.now();
      },
      onBoundary: (event) => {
        // Real word-boundary timing is more accurate than the text-length
        // estimate above (speech rate/voice/punctuation all shift it), so
        // once boundary events actually arrive, drive the mouth from them.
        usingLiveCues = true;
        liveTracker.onBoundary(text, event);
      },
      onEnd: () => {
        if (usingLiveCues) liveTracker.onEnd(Date.now() - playStartMs);
        stopAnimation();
      },
      onError: () => stopAnimation(),
    });
  }
  rafId = requestAnimationFrame(animateVisemes);
}

function renderNode(node) {
  currentNode = node;
  if (!node) {
    capSpeaker.textContent = '';
    capText.textContent = 'The conversation has ended.';
    choicesEl.innerHTML = '';
    faceName.textContent = '--';
    renderState();
    return;
  }

  const npc = currentNpc();
  const variants = npc.variants[node.id];
  const text = flavorLine(node.line, variants, npc.personality, hashSeed(node.id));
  currentLineText = text;

  faceName.textContent = npc.name;
  capSpeaker.textContent = `${npc.name} (${node.speaker})`;
  capText.textContent = text;

  choicesEl.innerHTML = '';
  const available = getAvailableChoices(node, state);
  if (available.length === 0 && node.next === undefined) {
    const endBtn = document.createElement('button');
    endBtn.textContent = 'End conversation';
    endBtn.disabled = true;
    choicesEl.appendChild(endBtn);
  } else if (available.length === 0) {
    const continueBtn = document.createElement('button');
    continueBtn.textContent = 'Continue...';
    continueBtn.addEventListener('click', () => {
      const result = advance(tree, node, state);
      state = result.state;
      renderNode(result.node);
    });
    choicesEl.appendChild(continueBtn);
  } else {
    for (const choice of available) {
      const btn = document.createElement('button');
      btn.textContent = choice.text;
      btn.addEventListener('click', () => {
        const result = advance(tree, node, state, choice.id);
        state = result.state;
        renderNode(result.node);
      });
      choicesEl.appendChild(btn);
    }
  }

  renderState();
  speakLine(text);
}

function hashSeed(nodeId) {
  let h = 0;
  for (let i = 0; i < nodeId.length; i += 1) h = (h * 31 + nodeId.charCodeAt(i)) | 0;
  return h;
}

function restart() {
  director.stopAll();
  stopAnimation();
  state = {};
  const result = enter(tree, state);
  state = result.state;
  renderNode(result.node);
}

npcSel.addEventListener('change', () => {
  const npc = currentNpc();
  rateInput.value = npc.voice.rate;
  pitchInput.value = npc.voice.pitch;
  rateOut.textContent = rateInput.value;
  pitchOut.textContent = pitchInput.value;
  if (currentNode) renderNode(currentNode);
});
rateInput.addEventListener('input', () => {
  rateOut.textContent = rateInput.value;
});
pitchInput.addEventListener('input', () => {
  pitchOut.textContent = pitchInput.value;
});
restartBtn.addEventListener('click', restart);
replayBtn.addEventListener('click', () => {
  if (currentLineText) speakLine(currentLineText);
});

restart();

// Headless-check surface.
window.demo = {
  tree,
  personalities,
  getState: () => state,
  getCurrentNode: () => currentNode,
  getCurrentLineText: () => currentLineText,
  choose: (choiceId) => {
    const result = advance(tree, currentNode, state, choiceId);
    state = result.state;
    renderNode(result.node);
  },
  restart,
  voiceAvailable: director.available,
  treeIssues,
  isUsingLiveVisemeCues: () => usingLiveCues,
};
