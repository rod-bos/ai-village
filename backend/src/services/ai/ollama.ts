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
    const response = await this.call(ollamaMessages);
    return response || '*says nothing*';
  }

  async updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    const { npc, recentMessages } = context;
    const userPrompt = buildBioUpdateUserPrompt(npc, recentMessages);

    try {
      const result = await this.call([
        { role: 'system', content: BIO_UPDATE_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ]);
      const newBio = parseBioResponse(result);
      return newBio ? { newBio } : null;
    } catch (err) {
      console.error('Ollama bio update error:', err);
      return null;
    }
  }

  async updateRelationship(context: RelationshipUpdateContext): Promise<RelationshipUpdate | null> {
    const { npc, currentRelationship, recentMessages } = context;
    const userPrompt = buildRelationshipUpdateUserPrompt(npc, currentRelationship, recentMessages);

    try {
      const result = await this.call([
        { role: 'system', content: RELATIONSHIP_UPDATE_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ]);
      return parseRelationshipResponse(result);
    } catch (err) {
      console.error('Ollama relationship update error:', err);
      return null;
    }
  }

  /**
   * Call Ollama API with retry. Returns extracted text.
   */
  private async call(messages: OllamaChatMessage[]): Promise<string> {
    const response = await withRetry(
      async () => {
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

        return (await res.json()) as OllamaChatResponse;
      },
      {
        maxRetries: this.maxRetries,
        backoff: 'linear',
        label: 'Ollama',
        isRetryable: (err) => {
          if (err.cause?.code === 'ECONNREFUSED') {
            console.error(`   ❌ Cannot connect to Ollama at ${this.baseUrl} — is it running?`);
            return false;
          }
          return true;
        },
      },
    );

    return response.message.content.trim();
  }

  /**
   * Convert generic messages to Ollama format.
   * Ollama accepts system + user/assistant — direct mapping.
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
}