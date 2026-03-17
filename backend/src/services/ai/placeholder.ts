import {
  AIProvider,
  DialogueContext,
  BiographyUpdateContext,
  BiographyUpdate,
  RelationshipUpdateContext,
  RelationshipUpdate,
} from './provider';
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
    return null;
  }

  async updateRelationship(_context: RelationshipUpdateContext): Promise<RelationshipUpdate | null> {
    return null;
  }
}