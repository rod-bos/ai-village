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

export interface Character {
  id: string;
  name: string;
  bio: Biography;
  personality: PersonalityTrait[];
  sprite: string;
  x: number;
  y: number;
  direction: string;
}

export interface Message {
  senderId: string;    // 'player' or npc id like 'npc1', 'npc2'
  senderName: string;  // 'Player', 'Marcus', 'Elena'
  text: string;
  timestamp: string;
}