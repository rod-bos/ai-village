import { AIProvider, DialogueContext, BiographyUpdateContext, BiographyUpdate } from './provider';
import { generatePlaceholderResponse } from '../dialogue';

export class PlaceholderProvider implements AIProvider {
  async generateDialogue(context: DialogueContext): Promise<string> {
    return generatePlaceholderResponse(
      context.npc,
      context.playerMessage,
      context.conversationHistory,
    );
  }

  async updateBiography(_context: BiographyUpdateContext): Promise<BiographyUpdate | null> {
    // Placeholder provider doesn't update bios
    return null;
  }
}