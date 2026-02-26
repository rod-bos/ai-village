import { AIProvider } from './provider';
import { ClaudeProvider } from './claude';
import { OllamaProvider } from './ollama';
import { PlaceholderProvider } from './placeholder';

let providerInstance: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (providerInstance) return providerInstance;

  const providerName = process.env.AI_PROVIDER || 'placeholder';

  switch (providerName) {
    case 'claude':
      console.log('🧠 Using Claude AI provider');
      providerInstance = new ClaudeProvider();
      return providerInstance;

    case 'openai': {
      console.log('🤖 Using OpenAI provider');
      const { OpenAIProvider } = require('./openai');
      const provider: AIProvider = new OpenAIProvider();
      providerInstance = provider;
      return provider;
    }
    case 'ollama':
      console.log('🦙 Using Ollama provider');
      providerInstance = new OllamaProvider();
      return providerInstance;
    default:
      console.log('🎲 Using placeholder dialogue provider');
      providerInstance = new PlaceholderProvider();
      return providerInstance;
  }
}

export type { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';