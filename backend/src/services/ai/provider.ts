import { Character, Message } from '../../types';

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

export interface AIProvider {
  /**
   * Generate an NPC dialogue response to the player's message.
   */
  generateDialogue(context: DialogueContext): Promise<string>;

  /**
   * Update an NPC's biography based on recent interactions.
   * Returns null if no meaningful update is needed.
   */
  updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null>;
}