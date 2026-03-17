import { Character, Message, NpcRelationship } from '../../types';

// ---------- Generic message format ----------

export interface GenericMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// ---------- Context window size ----------

export function getContextWindowSize(): number {
  return parseInt(process.env.CONTEXT_WINDOW_MESSAGES || '20', 10);
}

// ---------- Trust label ----------

function getTrustLabel(trust: number): string {
  if (trust <= -5) return 'hostile';
  if (trust <= -1) return 'suspicious';
  if (trust === 0) return 'stranger';
  if (trust <= 4) return 'friendly';
  if (trust <= 9) return 'close friend';
  return 'deep bond';
}

// ---------- Dialogue system prompt ----------

export function buildDialogueSystemPrompt(npc: {
  name: string;
  bio: { text: string };
  personality: string[];
  relationships?: NpcRelationship[];
}): string {
  let prompt = `You are ${npc.name}, an NPC in a small RPG village. You are talking to a player who has approached you.

YOUR BIOGRAPHY:
${npc.bio.text}

YOUR PERSONALITY TRAITS: ${npc.personality.join(', ')}`;

  if (npc.relationships && npc.relationships.length > 0) {
    prompt += '\n\nYOUR RELATIONSHIPS:';

    const playerRel = npc.relationships.find((r) => r.targetId === 'player');
    const npcRels = npc.relationships.filter((r) => r.targetId !== 'player');

    if (playerRel) {
      const trustLabel = getTrustLabel(playerRel.trust);
      prompt += `\n\nThe Player (${trustLabel}, trust: ${playerRel.trust}/10):`;
      prompt += `\n${playerRel.description}`;
    }

    if (npcRels.length > 0) {
      prompt += '\n\nOther villagers you know:';
      npcRels.forEach((rel) => {
        const trustLabel = getTrustLabel(rel.trust);
        prompt += `\n- ${rel.name} (${trustLabel}): ${rel.description}`;
      });
    }
  }

  prompt += `\n\nRULES:
- Stay completely in character as ${npc.name}
- Respond in 1-3 sentences. This is RPG dialogue, not an essay.
- Use your personality traits to color HOW you speak
- You can use *asterisks for actions, thoughts, descriptions* occasionally, but in these *asterisked* moments talk in the third person as a narrator, not directly as the npc.
- When you use *asterisks*, talk in the third person, in these moments you are a narrator describing what your character is doing or feeling, not directly speaking to the player. For example: "Marcus looks down at his feet, nervously twisting his hands together."
- Reference your biography naturally — don't dump your whole backstory at once
- React to what the player says. Be conversational.
- Your trust level with the player affects how open you are. Low trust = guarded, evasive. High trust = vulnerable, honest, shares secrets.
- You may reference other villagers you know, but only what YOUR relationship entry says — don't invent facts about them.
- If the player is rude, react according to your personality and adjust your warmth accordingly.
- Never break character. Never mention being an AI.
- Don't repeat yourself across messages. Keep it fresh.`;

  return prompt;
}

// ---------- Dialogue message history ----------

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

// ---------- Relationship update ----------

export const RELATIONSHIP_UPDATE_SYSTEM_PROMPT = `You are a relationship analyst for NPCs in an RPG village game.

You will be given an NPC's current relationship with the player and their recent conversation. Your job is to assess how the relationship has changed.

You MUST respond with ONLY valid JSON in this exact format:
{
  "description": "Updated description of how the NPC sees the player",
  "trustChange": 0
}

Rules for trustChange:
- Range: -3 to +3 per update (small incremental changes)
- +1 to +3: player was kind, helpful, respectful, shared something personal, or made the NPC laugh
- 0: neutral conversation, small talk, nothing meaningful
- -1 to -3: player was rude, threatening, dismissive, lied, or insulted someone the NPC cares about

Rules for description:
- Write from the NPC's perspective in third person ("Marcus thinks the player is...")
- Keep it to 1-2 sentences
- Build on the previous description — don't erase history, evolve it
- Reference specific things from conversation when relevant

If nothing meaningful happened, respond with:
{"description": "SAME", "trustChange": 0}`;

export function buildRelationshipUpdateUserPrompt(
  npc: { name: string; personality: string[] },
  currentRelationship: NpcRelationship,
  recentMessages: Message[],
): string {
  const conversationSummary = recentMessages
    .map((msg) => `${msg.senderName}: ${msg.text}`)
    .join('\n');

  const trustLabel = getTrustLabel(currentRelationship.trust);

  return `NPC: ${npc.name}
Personality: ${npc.personality.join(', ')}

Current relationship with ${currentRelationship.name}:
"${currentRelationship.description}"
Current trust: ${currentRelationship.trust}/10 (${trustLabel})

Recent conversation:
${conversationSummary}

How has ${npc.name}'s view of the player changed? Respond with JSON only:`;
}