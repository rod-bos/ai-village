import fs from 'fs';
import path from 'path';
import { Character, Message } from '../types';

const DATA_DIR = path.join(__dirname, '../../data');
const NPCS_FILE = path.join(DATA_DIR, 'npcs.json');
const CONVERSATIONS_FILE = path.join(DATA_DIR, 'conversations.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DEFAULT_NPCS: Character[] = [
  {
    id: 'npc1',
    name: 'Marcus',
    bio: {
      text: 'Marcus is the village blacksmith. He moved here five years ago from the northern mountains after losing his family in a fire. He keeps to himself and speaks little, but those who earn his trust find a deeply loyal friend. He spends his evenings staring at the stars from his porch.',
      lastUpdated: new Date().toISOString(),
    },
    personality: ['melancholic', 'shy', 'kind'],
    sprite: 'red-man',
    x: 32 * 16,
    y: 20 * 16,
    direction: 'down',
  },
  {
    id: 'npc2',
    name: 'Elena',
    bio: {
      text: 'Elena runs the village herb shop. She is endlessly curious about strangers and collects stories the way others collect coins. She arrived in the village as a child, raised by her grandmother who was rumored to be a witch. Elena laughs at the rumors but never denies them.',
      lastUpdated: new Date().toISOString(),
    },
    personality: ['curious', 'cheerful', 'ironic'],
    sprite: 'red-woman',
    x: 27 * 16,
    y: 8 * 16,
    direction: 'down',
  },
];

function loadJson<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error(`Failed to load ${filePath}, using fallback`, err);
  }
  return fallback;
}

function saveJson<T>(filePath: string, data: T): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

class GameStore {
  private npcs: Map<string, Character>;
  private conversations: Map<string, Message[]>;

  constructor() {
    // Load from disk or use defaults
    const savedNpcs: Character[] = loadJson(NPCS_FILE, DEFAULT_NPCS);
    const savedConversations: Record<string, Message[]> = loadJson(CONVERSATIONS_FILE, {});

    this.npcs = new Map(savedNpcs.map((npc) => [npc.id, npc]));
    this.conversations = new Map(Object.entries(savedConversations));

    // Ensure every NPC has a conversation array
    this.npcs.forEach((_, id) => {
      if (!this.conversations.has(id)) {
        this.conversations.set(id, []);
      }
    });

    // Always save on startup so JSON files exist on first run
    this.saveNpcs();
    this.saveConversations();
  }

  private saveNpcs(): void {
    saveJson(NPCS_FILE, Array.from(this.npcs.values()));
  }

  private saveConversations(): void {
    const obj: Record<string, Message[]> = {};
    this.conversations.forEach((msgs, id) => {
      obj[id] = msgs;
    });
    saveJson(CONVERSATIONS_FILE, obj);
  }

  // --- NPC methods ---

  getAllNpcs(): Character[] {
    return Array.from(this.npcs.values());
  }

  getNpcById(id: string): Character | undefined {
    return this.npcs.get(id);
  }

  updateBio(id: string, newBio: string): void {
    const npc = this.npcs.get(id);
    if (npc) {
      npc.bio.text = newBio;
      npc.bio.lastUpdated = new Date().toISOString();
      this.saveNpcs();
    }
  }

  // --- Conversation methods ---

  getConversation(npcId: string): Message[] {
    return this.conversations.get(npcId) || [];
  }

  addMessage(npcId: string, message: Message): void {
    const conversation = this.conversations.get(npcId);
    if (conversation) {
      conversation.push(message);
      this.saveConversations();
    }
  }

  clearConversation(npcId: string): void {
    this.conversations.set(npcId, []);
    this.saveConversations();
  }

  // --- Reset to defaults ---

  resetAll(): void {
    this.npcs = new Map(DEFAULT_NPCS.map((npc) => [npc.id, { ...npc }]));
    this.conversations = new Map();
    this.npcs.forEach((_, id) => this.conversations.set(id, []));
    this.saveNpcs();
    this.saveConversations();
  }
}

export const gameStore = new GameStore();