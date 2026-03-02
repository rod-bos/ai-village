import Anthropic from '@anthropic-ai/sdk';
import { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';
import {
  GenericMessage,
  buildDialogueSystemPrompt,
  buildDialogueMessages,
  BIO_UPDATE_SYSTEM_PROMPT,
  buildBioUpdateUserPrompt,
} from './prompts';

export class ClaudeProvider implements AIProvider {
  private client: Anthropic;
  private model: string;
  private maxRetries: number;

  constructor() {
    this.client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
    this.model = process.env.CLAUDE_MODEL || 'claude-opus-4-20250514';
    this.maxRetries = parseInt(process.env.CLAUDE_MAX_RETRIES || '3', 10);
    console.log(`   Model: ${this.model} | Max retries: ${this.maxRetries}`);
  }

  async generateDialogue(context: DialogueContext): Promise<string> {
    const { npc, playerMessage, conversationHistory } = context;
    const systemPrompt = buildDialogueSystemPrompt(npc);
    const genericMessages = buildDialogueMessages(conversationHistory, playerMessage);
    const claudeMessages = this.toClaudeMessages(genericMessages);
    const response = await this.callWithRetry(systemPrompt, claudeMessages, 200);
    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock ? textBlock.text.trim() : '*says nothing*';
  }

  async updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    const { npc, recentMessages } = context;
    const userPrompt = buildBioUpdateUserPrompt(npc, recentMessages);

    try {
      const response = await this.callWithRetry(
        BIO_UPDATE_SYSTEM_PROMPT,
        [{ role: 'user', content: userPrompt }],
        300,
      );
      const textBlock = response.content.find((block) => block.type === 'text');
      const result = textBlock?.text.trim() || 'NO_UPDATE';
      if (result === 'NO_UPDATE') return null;
      return { newBio: result };
    } catch (err) {
      console.error('Claude bio update error:', err);
      return null;
    }
  }

  /**
   * Convert generic messages to Claude format.
   * Claude requires alternating user/assistant roles — merge consecutive same-role messages.
   * Claude also requires the first message to be 'user'.
   */
  private toClaudeMessages(messages: GenericMessage[]): Anthropic.MessageParam[] {
    const result: Anthropic.MessageParam[] = [];

    messages.forEach((msg) => {
      if (msg.role === 'system') return; // system is handled separately by Claude
      const role: 'user' | 'assistant' = msg.role === 'user' ? 'user' : 'assistant';
      const last = result[result.length - 1];

      if (last && last.role === role) {
        last.content += '\n' + msg.content;
      } else {
        result.push({ role, content: msg.content });
      }
    });

    // Claude requires first message to be 'user'
    if (result.length > 0 && result[0].role === 'assistant') {
      result.unshift({ role: 'user', content: '*approaches*' });
    }

    return result;
  }

  private async callWithRetry(
    systemPrompt: string,
    messages: Anthropic.MessageParam[],
    maxTokens: number,
  ): Promise<Anthropic.Message> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
          const jitter = Math.random() * 500;
          const totalDelay = delay + jitter;
          console.log(`   ⏳ Retry ${attempt}/${this.maxRetries} in ${Math.round(totalDelay)}ms...`);
          await this.sleep(totalDelay);
        }
        const response = await this.client.messages.create({
          model: this.model,
          max_tokens: maxTokens,
          system: systemPrompt,
          messages,
        });
        if (attempt > 0) console.log(`   ✅ Succeeded on retry ${attempt}`);
        return response;
      } catch (err: any) {
        lastError = err;
        const status = err?.status;
        const isRetryable = status === 429 || status === 529 || status === 500 || status === 503;
        if (!isRetryable || attempt === this.maxRetries) {
          console.error(`   ❌ Claude API failed (status ${status}), no more retries`);
          throw err;
        }
        console.warn(`   ⚠️ Claude API returned ${status} (attempt ${attempt + 1}/${this.maxRetries + 1})`);
      }
    }
    throw lastError;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}