import { Character, Message, NpcRelationship } from '../../types';

export interface DialogueContext {
  npc: Character;
  playerMessage: string;
  conversationHistory: Message[];
}

export interface BiographyUpdateContext {
  npc: Character;
  recentMessages: Message[];
}

export interface BiographyUpdate {
  newBio: string;
}

export interface RelationshipUpdateContext {
  npc: Character;
  currentRelationship: NpcRelationship;
  recentMessages: Message[];
}

export interface RelationshipUpdate {
  description: string;
  trustChange: number;
}

export interface AIProvider {
  generateDialogue(context: DialogueContext): Promise<string>;
  updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null>;
  updateRelationship(context: RelationshipUpdateContext): Promise<RelationshipUpdate | null>;
}