export interface Biography {
  text: string;
  lastUpdated: string;
}

export type PersonalityTrait =
  | 'shy'
  | 'extroverted'
  | 'ironic'
  | 'curious'
  | 'kind'
  | 'suspicious'
  | 'cheerful'
  | 'melancholic';

export interface NpcRelationship {
  targetId: string;       // 'player', 'npc1', 'npc2', etc.
  name: string;           // 'Player', 'Elena', 'Marcus'
  description: string;    // What this NPC knows/thinks about the target
  trust: number;          // -10 to 10
}

export interface Character {
  id: string;
  name: string;
  bio: Biography;
  personality: PersonalityTrait[];
  relationships: NpcRelationship[];
  sprite: string;
  x: number;
  y: number;
  direction: string;
}

export interface Message {
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
}