import Anthropic from '@anthropic-ai/sdk';
import { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';
import { Message } from '../../types';

export class ClaudeProvider implements AIProvider {
  private client: Anthropic;
  private model: string;

  constructor() {
    this.client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
    this.model = process.env.CLAUDE_MODEL || 'claude-opus-4-20250514';
  }

  async generateDialogue(context: DialogueContext): Promise<string> {
    const { npc, playerMessage, conversationHistory } = context;

    const systemPrompt = this.buildDialogueSystemPrompt(npc);
    const messages = this.buildMessageHistory(conversationHistory, playerMessage, npc.id);

    try {
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 200,
        system: systemPrompt,
        messages,
      });

      const textBlock = response.content.find((block) => block.type === 'text');
      return textBlock ? textBlock.text.trim() : '*says nothing*';
    } catch (err) {
      console.error('Claude API error:', err);
      throw err;
    }
  }

  async updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    const { npc, recentMessages } = context;

    const systemPrompt = `You are a biography writer for NPCs in an RPG village game.

You will be given an NPC's current biography and their recent conversation with a player character. Your job is to write an UPDATED biography that incorporates new information learned during the conversation.

Rules:
- Keep the biography in third person
- Maintain the NPC's existing backstory — don't contradict it
- ADD new details based on what happened in conversation (opinions formed about the player, new feelings, things they revealed about themselves)
- Keep it between 3-6 sentences
- Write it as a living document — the NPC is evolving
- If nothing meaningful happened in the conversation, respond with exactly: NO_UPDATE`;

    const conversationSummary = recentMessages
      .map((msg) => `${msg.senderName}: ${msg.text}`)
      .join('\n');

    const userPrompt = `Current biography of ${npc.name}:
"${npc.bio.text}"

Personality traits: ${npc.personality.join(', ')}

Recent conversation:
${conversationSummary}

Write the updated biography (or NO_UPDATE if nothing meaningful changed):`;

    try {
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 300,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      });

      const textBlock = response.content.find((block) => block.type === 'text');
      const result = textBlock?.text.trim() || 'NO_UPDATE';

      if (result === 'NO_UPDATE') {
        return null;
      }

      return { newBio: result };
    } catch (err) {
      console.error('Claude bio update error:', err);
      return null;
    }
  }

  private buildDialogueSystemPrompt(npc: { name: string; bio: { text: string }; personality: string[] }): string {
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

  private buildMessageHistory(
    history: Message[],
    currentMessage: string,
    npcId: string,
  ): Anthropic.MessageParam[] {
    const messages: Anthropic.MessageParam[] = [];

    // Include last 20 messages for context (10 exchanges)
    const recent = history.slice(-20);

    recent.forEach((msg) => {
      const role: 'user' | 'assistant' = msg.senderId === 'player' ? 'user' : 'assistant';
      // Don't add consecutive same-role messages — merge them
      const last = messages[messages.length - 1];
      if (last && last.role === role) {
        last.content += '\n' + msg.text;
      } else {
        messages.push({ role, content: msg.text });
      }
    });

    // Add the current player message
    const last = messages[messages.length - 1];
    if (last && last.role === 'user') {
      last.content += '\n' + currentMessage;
    } else {
      messages.push({ role: 'user', content: currentMessage });
    }

    // Claude requires messages to start with 'user'
    if (messages.length > 0 && messages[0].role === 'assistant') {
      messages.unshift({ role: 'user', content: '*approaches*' });
    }

    return messages;
  }
}