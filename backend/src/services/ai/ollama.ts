import { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';
import { Message } from '../../types';

interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OllamaChatResponse {
  message: {
    role: string;
    content: string;
  };
}

export class OllamaProvider implements AIProvider {
  private baseUrl: string;
  private model: string;
  private maxRetries: number;

  constructor() {
    this.baseUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
    this.model = process.env.OLLAMA_MODEL || 'ikiru/Dolphin-Mistral-24B-Venice-Edition';
    this.maxRetries = parseInt(process.env.OLLAMA_MAX_RETRIES || '2', 10);
    console.log(`   URL: ${this.baseUrl}`);
    console.log(`   Model: ${this.model} | Max retries: ${this.maxRetries}`);
  }

  async generateDialogue(context: DialogueContext): Promise<string> {
    const { npc, playerMessage, conversationHistory } = context;

    const systemPrompt = this.buildDialogueSystemPrompt(npc);
    const messages = this.buildMessageHistory(conversationHistory, playerMessage);

    const response = await this.callWithRetry(systemPrompt, messages);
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
        [{ role: 'user', content: userPrompt }],
      );

      if (!result || result.trim() === 'NO_UPDATE') {
        return null;
      }

      return { newBio: result.trim() };
    } catch (err) {
      console.error('Ollama bio update error:', err);
      return null;
    }
  }

  private async callWithRetry(
    systemPrompt: string,
    messages: OllamaChatMessage[],
  ): Promise<string> {
    let lastError: unknown;

    const fullMessages: OllamaChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...messages,
    ];

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          const delay = 1000 * attempt;
          console.log(`   ⏳ Retry ${attempt}/${this.maxRetries} in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }

        const res = await fetch(`${this.baseUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: this.model,
            messages: fullMessages,
            stream: false,
            options: {
              num_predict: 200,
              temperature: 0.8,
            },
          }),
        });

        if (!res.ok) {
          const errorText = await res.text();
          throw new Error(`Ollama HTTP ${res.status}: ${errorText}`);
        }

        const data = await res.json() as OllamaChatResponse;

        if (attempt > 0) {
          console.log(`   ✅ Succeeded on retry ${attempt}`);
        }

        return data.message.content.trim();
      } catch (err: any) {
        lastError = err;

        // Connection refused = Ollama not running
        if (err.cause?.code === 'ECONNREFUSED') {
          console.error(`   ❌ Cannot connect to Ollama at ${this.baseUrl} — is it running?`);
          throw err;
        }

        if (attempt === this.maxRetries) {
          console.error(`   ❌ Ollama failed after ${this.maxRetries + 1} attempts`);
          throw err;
        }

        console.warn(`   ⚠️ Ollama error (attempt ${attempt + 1}/${this.maxRetries + 1}):`, err.message);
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
  ): OllamaChatMessage[] {
    const messages: OllamaChatMessage[] = [];

    // Ollama handles smaller context — use last 10 messages
    const recent = history.slice(-10);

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