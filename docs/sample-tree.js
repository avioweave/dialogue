/**
 * Sample branching dialogue tree + two NPC personalities for the demo.
 * This is plain data -- the same JSON shape any AvioWeave NPC would own.
 */
export const tree = {
  id: 'ridge-gate',
  start: 'greet',
  nodes: {
    greet: {
      id: 'greet',
      speaker: 'guard',
      line: "Halt. State your business at the ridge gate.",
      choices: [
        { id: 'ask-quest', text: "I hear you need help with something.", target: 'quest-offer' },
        {
          id: 'show-badge',
          text: '[Show badge] Let me through.',
          target: 'badge-reply',
          conditions: [{ key: 'hasBadge', op: 'truthy' }],
        },
        { id: 'leave', text: "Never mind, I'll be going.", target: 'farewell' },
      ],
    },
    'quest-offer': {
      id: 'quest-offer',
      speaker: 'guard',
      line: "Bandits have been raiding caravans past the ridge, we need someone to clear them out.",
      effects: { questOffered: true },
      choices: [
        { id: 'accept', text: "I'll handle it.", target: 'quest-accepted' },
        { id: 'decline', text: "Not my problem.", target: 'quest-declined' },
      ],
    },
    'quest-accepted': {
      id: 'quest-accepted',
      speaker: 'guard',
      line: "Good. Come back when it's done and there will be a reward waiting.",
      effects: { questAccepted: true, hasBadge: true },
      next: 'farewell',
    },
    'quest-declined': {
      id: 'quest-declined',
      speaker: 'guard',
      line: "Suit yourself. The road stays closed either way.",
      next: 'farewell',
    },
    'badge-reply': {
      id: 'badge-reply',
      speaker: 'guard',
      line: "Ah, a badge-holder. Go right ahead, and good luck out there.",
      next: 'farewell',
    },
    farewell: {
      id: 'farewell',
      speaker: 'guard',
      line: "Move along, traveler.",
    },
  },
};

/** Line variants + cadence traits for two differently-voiced guards on the same tree. */
export const personalities = {
  gruff: {
    name: 'Gruff Guard',
    personality: { terse: 0.9, enthusiasm: 0.1, hesitant: 0.1, tags: ['gruff'] },
    voice: { rate: 0.95, pitch: 0.75 },
    variants: {
      greet: { gruff: ['State your business, now.'] },
      'quest-offer': { gruff: ['Bandits past the ridge. Deal with it.'] },
      'quest-accepted': { gruff: ["Good. Don't make me regret it."] },
      'quest-declined': { gruff: ['Fine. Road stays shut.'] },
      'badge-reply': { gruff: ['Badge-holder. Go.'] },
      farewell: { gruff: ['Move it along.'] },
    },
  },
  cheerful: {
    name: 'Cheerful Guard',
    personality: { terse: 0.1, enthusiasm: 0.8, hesitant: 0.2, tags: ['cheerful'] },
    voice: { rate: 1.08, pitch: 1.25 },
    variants: {
      greet: { cheerful: ["Oh, hello there! What brings you to the ridge gate?"] },
      'quest-offer': {
        cheerful: ["Oh, it's terrible -- bandits keep raiding the caravans past the ridge! Could you help?"],
      },
      'quest-accepted': { cheerful: ["Wonderful! Come back and there'll be a reward waiting for you!"] },
      'quest-declined': { cheerful: ["Oh, that's alright, I understand. The road stays closed for now, though."] },
      'badge-reply': { cheerful: ['Oh, a badge-holder! Go right ahead, and good luck out there!'] },
      farewell: { cheerful: ['Safe travels, friend!'] },
    },
  },
};
