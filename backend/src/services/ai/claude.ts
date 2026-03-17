import Anthropic from '@anthropic-ai/sdk';
import {
  AIProvider,
  DialogueContext,
  BiographyUpdateContext,
  BiographyUpdate,
  RelationshipUpdateContext,
  RelationshipUpdate,
} from './provider';
import {
  buildDialogueSystemPrompt,
  buildDialogueMessages,
  BIO_UPDATE_SYSTEM_PROMPT,
  buildBioUpdateUserPrompt,
  RELATIONSHIP_UPDATE_SYSTEM_PROMPT,
  buildRelationshipUpdateUserPrompt,
  GenericMessage,
} from './prompts';
import { parseRelationshipResponse, parseBioResponse } from './parsers';
import { withRetry } from './retry';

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
    const response = await this.call(systemPrompt, claudeMessages, 200);
    return response || '*says nothing*';
  }

  async updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    const { npc, recentMessages } = context;
    const userPrompt = buildBioUpdateUserPrompt(npc, recentMessages);

    try {
      const result = await this.call(
        BIO_UPDATE_SYSTEM_PROMPT,
        [{ role: 'user', content: userPrompt }],
        300,
      );
      const newBio = parseBioResponse(result);
      return newBio ? { newBio } : null;
    } catch (err) {
      console.error('Claude bio update error:', err);
      return null;
    }
  }

  async updateRelationship(context: RelationshipUpdateContext): Promise<RelationshipUpdate | null> {
    const { npc, currentRelationship, recentMessages } = context;
    const userPrompt = buildRelationshipUpdateUserPrompt(npc, currentRelationship, recentMessages);

    try {
      const result = await this.call(
        RELATIONSHIP_UPDATE_SYSTEM_PROMPT,
        [{ role: 'user', content: userPrompt }],
        200,
      );
      return parseRelationshipResponse(result);
    } catch (err) {
      console.error('Claude relationship update error:', err);
      return null;
    }
  }

  /**
   * Call Claude API with retry. Returns extracted text.
   */
  private async call(
    systemPrompt: string,
    messages: Anthropic.MessageParam[],
    maxTokens: number,
  ): Promise<string> {
    const response = await withRetry(
      () =>
        this.client.messages.create({
          model: this.model,
          max_tokens: maxTokens,
          system: systemPrompt,
          messages,
        }),
      {
        maxRetries: this.maxRetries,
        backoff: 'exponential',
        label: 'Claude',
        isRetryable: (err) => {
          const status = err?.status;
          return status === 429 || status === 529 || status === 500 || status === 503;
        },
      },
    );

    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock ? textBlock.text.trim() : '';
  }

  /**
   * Convert generic messages to Claude format.
   * Claude requires alternating user/assistant roles and first message must be 'user'.
   */
  private toClaudeMessages(messages: GenericMessage[]): Anthropic.MessageParam[] {
    const result: Anthropic.MessageParam[] = [];

    messages.forEach((msg) => {
      if (msg.role === 'system') return;
      const role: 'user' | 'assistant' = msg.role === 'user' ? 'user' : 'assistant';
      const last = result[result.length - 1];

      if (last && last.role === role) {
        last.content += '\n' + msg.content;
      } else {
        result.push({ role, content: msg.content });
      }
    });

    if (result.length > 0 && result[0].role === 'assistant') {
      result.unshift({ role: 'user', content: '*approaches*' });
    }

    return result;
  }
}