import { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';
import {
  GenericMessage,
  buildDialogueSystemPrompt,
  buildDialogueMessages,
  BIO_UPDATE_SYSTEM_PROMPT,
  buildBioUpdateUserPrompt,
} from './prompts';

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
    this.model = process.env.OLLAMA_MODEL || 'llama3.2';
    this.maxRetries = parseInt(process.env.OLLAMA_MAX_RETRIES || '2', 10);
    console.log(`   URL: ${this.baseUrl}`);
    console.log(`   Model: ${this.model} | Max retries: ${this.maxRetries}`);
  }

  async generateDialogue(context: DialogueContext): Promise<string> {
    const { npc, playerMessage, conversationHistory } = context;
    const systemPrompt = buildDialogueSystemPrompt(npc);
    const genericMessages = buildDialogueMessages(conversationHistory, playerMessage);
    const ollamaMessages = this.toOllamaMessages(systemPrompt, genericMessages);
    const response = await this.callWithRetry(ollamaMessages);
    return response || '*says nothing*';
  }

  async updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    const { npc, recentMessages } = context;
    const userPrompt = buildBioUpdateUserPrompt(npc, recentMessages);

    try {
      const messages: OllamaChatMessage[] = [
        { role: 'system', content: BIO_UPDATE_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ];
      const result = await this.callWithRetry(messages);
      if (!result || result.trim() === 'NO_UPDATE') return null;
      return { newBio: result.trim() };
    } catch (err) {
      console.error('Ollama bio update error:', err);
      return null;
    }
  }

  /**
   * Convert generic messages to Ollama format.
   * Ollama accepts system + user/assistant — same shape, direct mapping.
   */
  private toOllamaMessages(
    systemPrompt: string,
    messages: GenericMessage[],
  ): OllamaChatMessage[] {
    const result: OllamaChatMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    messages.forEach((msg) => {
      if (msg.role === 'system') return;
      result.push({ role: msg.role, content: msg.content });
    });

    return result;
  }

  private async callWithRetry(messages: OllamaChatMessage[]): Promise<string> {
    let lastError: unknown;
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
            messages,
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
        const data = (await res.json()) as OllamaChatResponse;
        if (attempt > 0) console.log(`   ✅ Succeeded on retry ${attempt}`);
        return data.message.content.trim();
      } catch (err: any) {
        lastError = err;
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
}