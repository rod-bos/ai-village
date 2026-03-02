import { Character, Message } from '../../types';

// ---------- Generic message format ----------

export interface GenericMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// ---------- Context window size ----------

export function getContextWindowSize(): number {
  return parseInt(process.env.CONTEXT_WINDOW_MESSAGES || '20', 10);
}

// ---------- Dialogue ----------

export function buildDialogueSystemPrompt(npc: {
  name: string;
  bio: { text: string };
  personality: string[];
}): string {
  return `You are ${npc.name}, an NPC in a small RPG village. You are talking to a player who has approached you.

YOUR BIOGRAPHY:
${npc.bio.text}

YOUR PERSONALITY TRAITS: ${npc.personality.join(', ')}

RULES:
- Stay completely in character as ${npc.name}
- Respond in 1-3 sentences. This is RPG dialogue, not an essay.
- Use your personality traits to color HOW you speak
- You can use *asterisks for actions* occasionally
- Reference your biography naturally — don't dump your whole backstory at once
- React to what the player says. Be conversational.
- You live in this village. You know the other villagers.
- If the player is rude, react according to your personality
- Never break character. Never mention being an AI.
- Don't repeat yourself across messages. Keep it fresh.`;
}

export function buildDialogueMessages(
  conversationHistory: Message[],
  currentMessage: string,
): GenericMessage[] {
  const windowSize = getContextWindowSize();
  const recent = conversationHistory.slice(-windowSize);
  const messages: GenericMessage[] = [];

  recent.forEach((msg) => {
    messages.push({
      role: msg.senderId === 'player' ? 'user' : 'assistant',
      content: msg.text,
    });
  });

  messages.push({ role: 'user', content: currentMessage });

  return messages;
}

// ---------- Biography update ----------

export const BIO_UPDATE_SYSTEM_PROMPT = `You are a biography writer for NPCs in an RPG village game.

You will be given an NPC's current biography and their recent conversation with a player character. Your job is to write an UPDATED biography that incorporates new information learned during the conversation.

Rules:
- Keep the biography in third person
- Maintain the NPC's existing backstory — don't contradict it
- ADD new details based on what happened in conversation (opinions formed about the player, new feelings, things they revealed about themselves)
- Keep it between 3-6 sentences
- Write it as a living document — the NPC is evolving
- If nothing meaningful happened in the conversation, respond with exactly: NO_UPDATE`;

export function buildBioUpdateUserPrompt(
  npc: { name: string; bio: { text: string }; personality: string[] },
  recentMessages: Message[],
): string {
  const conversationSummary = recentMessages
    .map((msg) => `${msg.senderName}: ${msg.text}`)
    .join('\n');

  return `Current biography of ${npc.name}:
"${npc.bio.text}"

Personality traits: ${npc.personality.join(', ')}

Recent conversation:
${conversationSummary}

Write the updated biography (or NO_UPDATE if nothing meaningful changed):`;
}