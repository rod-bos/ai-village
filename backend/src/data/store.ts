import fs from 'fs';
import path from 'path';
import { Character, Message, NpcRelationship } from '../types';

const DATA_DIR = path.join(__dirname, '../../data');
const DEFAULT_NPCS_FILE = path.join(__dirname, '../../data-seed/default-npcs.json');
const NPCS_FILE = path.join(DATA_DIR, 'npcs.json');
const CONVERSATIONS_FILE = path.join(DATA_DIR, 'conversations.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DEFAULT_NPCS: Character[] = JSON.parse(fs.readFileSync(DEFAULT_NPCS_FILE, 'utf-8')) as Character[];

/**
 * Load JSON from disk with fallback data if file is absent or invalid.
 * @template T
 * @param {string} filePath
 * @param {T} fallback
 * @returns {T}
 */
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

/**
 * Persist an object or array as pretty-printed JSON to disk.
 * @template T
 * @param {string} filePath
 * @param {T} data
 */
function saveJson<T>(filePath: string, data: T): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

class GameStore {
  private npcs: Map<string, Character>;
  private conversations: Map<string, Message[]>;

  /**
   * Initialize the game store, ensuring directories/files exist and migrate defaults.
   */
  constructor() {
    const savedNpcs: Character[] = loadJson(NPCS_FILE, DEFAULT_NPCS);

    // Migrate: populate missing or empty relationships from defaults
    savedNpcs.forEach((npc) => {
      if (!npc.relationships || npc.relationships.length === 0) {
        const defaultNpc = DEFAULT_NPCS.find((d) => d.id === npc.id);
        if (defaultNpc) {
          npc.relationships = defaultNpc.relationships;
          console.log(`🔄 Migrated default relationships for ${npc.name}`);
        } else {
          npc.relationships = [];
        }
      }
    });

    const savedConversations: Record<string, Message[]> = loadJson(CONVERSATIONS_FILE, {});

    this.npcs = new Map(savedNpcs.map((npc) => [npc.id, npc]));
    this.conversations = new Map(Object.entries(savedConversations));

    this.npcs.forEach((_, id) => {
      if (!this.conversations.has(id)) {
        this.conversations.set(id, []);
      }
    });

    this.saveNpcs();
    this.saveConversations();
  }

  /**
   * Write all NPC state to disk.
   */
  private saveNpcs(): void {
    saveJson(NPCS_FILE, Array.from(this.npcs.values()));
  }

  /**
   * Write conversation history to disk as keyed record.
   */
  private saveConversations(): void {
    const obj: Record<string, Message[]> = {};
    this.conversations.forEach((msgs, id) => {
      obj[id] = msgs;
    });
    saveJson(CONVERSATIONS_FILE, obj);
  }

  /**
   * Get an array of all NPCs in memory.
   * @returns {Character[]}
   */
  getAllNpcs(): Character[] {
    return Array.from(this.npcs.values());
  }

  /**
   * Get a single NPC by id.
   * @param {string} id
   * @returns {Character | undefined}
   */
  getNpcById(id: string): Character | undefined {
    return this.npcs.get(id);
  }

  /**
   * Update NPC bio text and timestamp, then persist.
   * @param {string} id
   * @param {string} newBio
   */
  updateBio(id: string, newBio: string): void {
    const npc = this.npcs.get(id);
    if (npc) {
      npc.bio.text = newBio;
      npc.bio.lastUpdated = new Date().toISOString();
      this.saveNpcs();
    }
  }

  /**
   * Update or add an NPC relationship, clamping trust between -10 and 10.
   * @param {string} npcId
   * @param {string} targetId
   * @param {string} description
   * @param {number} trustChange
   */
  updateRelationship(npcId: string, targetId: string, description: string, trustChange: number): void {
    const npc = this.npcs.get(npcId);
    if (!npc) return;

    const existing = npc.relationships.find((r) => r.targetId === targetId);
    if (existing) {
      existing.description = description;
      existing.trust = Math.max(-10, Math.min(10, existing.trust + trustChange));
    } else {
      // Auto-create relationship if it doesn't exist
      const targetNpc = this.npcs.get(targetId);
      const name = targetId === 'player' ? 'Player' : (targetNpc?.name || targetId);
      npc.relationships.push({
        targetId,
        name,
        description,
        trust: Math.max(-10, Math.min(10, trustChange)),
      });
    }

    this.saveNpcs();
  }

  /**
   * Retrieve a relationship record for one NPC to another.
   * @param {string} npcId
   * @param {string} targetId
   * @returns {NpcRelationship | undefined}
   */
  getRelationship(npcId: string, targetId: string): NpcRelationship | undefined {
    const npc = this.npcs.get(npcId);
    if (!npc) return undefined;
    return npc.relationships.find((r) => r.targetId === targetId);
  }

  /**
   * Get conversation history for an NPC.
   * @param {string} npcId
   * @returns {Message[]}
   */
  getConversation(npcId: string): Message[] {
    return this.conversations.get(npcId) || [];
  }

  /**
   * Add a message to NPC conversation history and persist.
   * @param {string} npcId
   * @param {Message} message
   */
  addMessage(npcId: string, message: Message): void {
    const conversation = this.conversations.get(npcId);
    if (conversation) {
      conversation.push(message);
      this.saveConversations();
    }
  }

  /**
   * Clear conversation history for an NPC and persist.
   * @param {string} npcId
   */
  clearConversation(npcId: string): void {
    this.conversations.set(npcId, []);
    this.saveConversations();
  }

  /**
   * Reset all NPCs and conversations to defaults and save.
   */
  resetAll(): void {
    this.npcs = new Map(DEFAULT_NPCS.map((npc) => [npc.id, { ...npc }]));
    this.conversations = new Map();
    this.npcs.forEach((_, id) => this.conversations.set(id, []));
    this.saveNpcs();
    this.saveConversations();
  }
}

export const gameStore = new GameStore();