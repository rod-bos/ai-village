import OpenAI from 'openai';
import { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';
import { Message } from '../../types';

export class OpenAIProvider implements AIProvider {
  private client: OpenAI;
  private model: string;
  private maxRetries: number;

  constructor() {
    this.client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    this.maxRetries = parseInt(process.env.OPENAI_MAX_RETRIES || '3', 10);
    console.log(`   Model: ${this.model} | Max retries: ${this.maxRetries}`);
  }

  async generateDialogue(context: DialogueContext): Promise<string> {
    const { npc, playerMessage, conversationHistory } = context;

    const systemPrompt = this.buildDialogueSystemPrompt(npc);
    const messages = this.buildMessageHistory(conversationHistory, playerMessage);

    const response = await this.callWithRetry(systemPrompt, messages, 200);
    return response || '*says nothing*';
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
      const result = await this.callWithRetry(
        systemPrompt,
        [{ role: 'user' as const, content: userPrompt }],
        300,
      );

      if (!result || result.trim() === 'NO_UPDATE') {
        return null;
      }

      return { newBio: result.trim() };
    } catch (err) {
      console.error('OpenAI bio update error:', err);
      return null;
    }
  }

  private async callWithRetry(
    systemPrompt: string,
    messages: OpenAI.ChatCompletionMessageParam[],
    maxTokens: number,
  ): Promise<string> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
          const jitter = Math.random() * 500;
          const totalDelay = delay + jitter;
          console.log(`   ⏳ Retry ${attempt}/${this.maxRetries} in ${Math.round(totalDelay)}ms...`);
          await new Promise((resolve) => setTimeout(resolve, totalDelay));
        }

        const response = await this.client.chat.completions.create({
          model: this.model,
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: systemPrompt },
            ...messages,
          ],
        });

        if (attempt > 0) {
          console.log(`   ✅ Succeeded on retry ${attempt}`);
        }

        return response.choices[0]?.message?.content?.trim() || '';
      } catch (err: any) {
        lastError = err;

        const status = err?.status;
        const isRetryable = status === 429 || status === 500 || status === 503;

        if (!isRetryable || attempt === this.maxRetries) {
          console.error(`   ❌ OpenAI API failed (status ${status}), no more retries`);
          throw err;
        }

        console.warn(`   ⚠️ OpenAI API returned ${status} (attempt ${attempt + 1}/${this.maxRetries + 1})`);
      }
    }

    throw lastError;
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
  ): OpenAI.ChatCompletionMessageParam[] {
    const messages: OpenAI.ChatCompletionMessageParam[] = [];

    const recent = history.slice(-20);

    recent.forEach((msg) => {
      messages.push({
        role: msg.senderId === 'player' ? 'user' : 'assistant',
        content: msg.text,
      });
    });

    messages.push({ role: 'user', content: currentMessage });

    return messages;
  }
}