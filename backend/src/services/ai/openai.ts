import OpenAI from 'openai';
import { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';
import {
  GenericMessage,
  buildDialogueSystemPrompt,
  buildDialogueMessages,
  BIO_UPDATE_SYSTEM_PROMPT,
  buildBioUpdateUserPrompt,
} from './prompts';

export class OpenAIProvider implements AIProvider {
  private client: OpenAI;
  private model: string;
  private maxRetries: number;

  constructor() {
    this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    this.maxRetries = parseInt(process.env.OPENAI_MAX_RETRIES || '3', 10);
    console.log(`   Model: ${this.model} | Max retries: ${this.maxRetries}`);
  }

  async generateDialogue(context: DialogueContext): Promise<string> {
    const { npc, playerMessage, conversationHistory } = context;
    const systemPrompt = buildDialogueSystemPrompt(npc);
    const genericMessages = buildDialogueMessages(conversationHistory, playerMessage);
    const openaiMessages = this.toOpenAIMessages(systemPrompt, genericMessages);
    const response = await this.callWithRetry(openaiMessages, 200);
    return response || '*says nothing*';
  }

  async updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    const { npc, recentMessages } = context;
    const userPrompt = buildBioUpdateUserPrompt(npc, recentMessages);

    try {
      const messages: OpenAI.ChatCompletionMessageParam[] = [
        { role: 'system', content: BIO_UPDATE_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ];
      const result = await this.callWithRetry(messages, 300);
      if (!result || result.trim() === 'NO_UPDATE') return null;
      return { newBio: result.trim() };
    } catch (err) {
      console.error('OpenAI bio update error:', err);
      return null;
    }
  }

  /**
   * Convert generic messages to OpenAI format.
   * OpenAI accepts system + user/assistant in sequence (no merging needed).
   */
  private toOpenAIMessages(
    systemPrompt: string,
    messages: GenericMessage[],
  ): OpenAI.ChatCompletionMessageParam[] {
    const result: OpenAI.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
    ];

    messages.forEach((msg) => {
      if (msg.role === 'system') return;
      result.push({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      });
    });

    return result;
  }

  private async callWithRetry(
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
          messages,
        });
        if (attempt > 0) console.log(`   ✅ Succeeded on retry ${attempt}`);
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
}