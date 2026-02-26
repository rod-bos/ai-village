import { Character, Message } from '../types';

/**
 * Placeholder dialogue generator.
 * Phase 6 replaces this with the AI provider interface.
 */

const RESPONSES: Record<string, string[]> = {
  shy: [
    'Oh... I didn\'t expect anyone to talk to me.',
    '*looks away* I suppose I could chat for a moment...',
    'I\'m not very good at conversation, sorry.',
    '*fidgets nervously* Yes?',
  ],
  extroverted: [
    'Hey! Great to see you! What\'s on your mind?',
    'I was just thinking about you! Well, not YOU specifically, but people in general!',
    'Pull up a chair! Let\'s talk!',
  ],
  ironic: [
    'Oh wonderful, another visitor with deep questions.',
    'Let me guess — you need something?',
    'How delightfully predictable.',
    'Ah yes, that\'s exactly what I expected you to say.',
  ],
  curious: [
    'Ooh, interesting! Tell me more about that.',
    'Wait — where did you hear that? I need details!',
    'I\'ve been wondering about something similar, actually...',
    'Fascinating. Absolutely fascinating.',
  ],
  kind: [
    'That\'s very sweet of you to say.',
    'I hope you\'re doing well, friend.',
    'You\'re always welcome here.',
    'Is there anything I can help you with?',
  ],
  suspicious: [
    'Hmm... and why exactly do you want to know?',
    'I\'m not sure I trust where this is going.',
    '*narrows eyes* That sounds too convenient.',
    'Who sent you?',
  ],
  cheerful: [
    'Ha! That\'s wonderful!',
    'What a beautiful day to be alive!',
    'You always brighten my day!',
    'Oh, that makes me so happy!',
  ],
  melancholic: [
    '*sighs* I suppose that\'s how things go.',
    'It reminds me of... nevermind.',
    'Some days are heavier than others.',
    'The stars were dim last night. I wonder what that means.',
  ],
};

const GENERIC_RESPONSES = [
  'Hmm, let me think about that.',
  'I see what you mean.',
  'That\'s an interesting thought.',
  'I hadn\'t considered that before.',
  'Tell me more.',
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generatePlaceholderResponse(
  npc: Character,
  _playerMessage: string,
  _conversationHistory: Message[],
): string {
  // Weight toward primary personality trait (first in array)
  const primaryTrait = npc.personality[0];
  const traitResponses = RESPONSES[primaryTrait];

  if (traitResponses && Math.random() < 0.7) {
    return pickRandom(traitResponses);
  }

  // Sometimes use a secondary trait
  const secondaryTrait = npc.personality[Math.floor(Math.random() * npc.personality.length)];
  const secondaryResponses = RESPONSES[secondaryTrait];

  if (secondaryResponses && Math.random() < 0.5) {
    return pickRandom(secondaryResponses);
  }

  return pickRandom(GENERIC_RESPONSES);
}