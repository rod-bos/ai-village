import OpenAI from 'openai';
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
    const response = await this.call(openaiMessages, 200);
    return response || '*says nothing*';
  }

  async updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    const { npc, recentMessages } = context;
    const userPrompt = buildBioUpdateUserPrompt(npc, recentMessages);

    try {
      const result = await this.call(
        [
          { role: 'system', content: BIO_UPDATE_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        300,
      );
      const newBio = parseBioResponse(result);
      return newBio ? { newBio } : null;
    } catch (err) {
      console.error('OpenAI bio update error:', err);
      return null;
    }
  }

  async updateRelationship(context: RelationshipUpdateContext): Promise<RelationshipUpdate | null> {
    const { npc, currentRelationship, recentMessages } = context;
    const userPrompt = buildRelationshipUpdateUserPrompt(npc, currentRelationship, recentMessages);

    try {
      const result = await this.call(
        [
          { role: 'system', content: RELATIONSHIP_UPDATE_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        200,
      );
      return parseRelationshipResponse(result);
    } catch (err) {
      console.error('OpenAI relationship update error:', err);
      return null;
    }
  }

  /**
   * Call OpenAI API with retry. Returns extracted text.
   */
  private async call(
    messages: OpenAI.ChatCompletionMessageParam[],
    maxTokens: number,
  ): Promise<string> {
    const response = await withRetry(
      () =>
        this.client.chat.completions.create({
          model: this.model,
          max_tokens: maxTokens,
          messages,
        }),
      {
        maxRetries: this.maxRetries,
        backoff: 'exponential',
        label: 'OpenAI',
        isRetryable: (err) => {
          const status = err?.status;
          return status === 429 || status === 500 || status === 503;
        },
      },
    );

    return response.choices[0]?.message?.content?.trim() || '';
  }

  /**
   * Convert generic messages to OpenAI format.
   * OpenAI accepts system + user/assistant in sequence.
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
}