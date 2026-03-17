# 🏘️ AI Village — LLM-Powered NPCs in Games

A RPG village game where NPCs are powered by Large Language Models. No scripted dialogue trees — NPCs hold real conversations, remember what you've said, and their biographies evolve over time based on your interactions.

This is a technical exploration, not a commercial product. The goal is to test how practical it is to plug LLMs into a game's dialogue system and what kind of NPC behavior emerges from it.

![Top-down RPG village with AI-powered NPCs](https://img.shields.io/badge/status-prototype-yellow)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)
![Phaser](https://img.shields.io/badge/Phaser-3.x-green)
![React](https://img.shields.io/badge/React-18.x-cyan)

---

## 🧠 The Concept

RPG NPCs are typically locked into dialogue trees — pick option A, get line B. Every player gets the same static experience.

AI Village replaces that with LLM-generated dialogue:

- **Personality-driven responses** — Each NPC has defined personality traits (shy, ironic, curious, etc.) that shape how the AI generates their lines. A melancholic blacksmith doesn't talk like a cheerful shopkeeper.
- **Persistent memory** — Conversations are stored and fed back into the AI context. NPCs remember what you said three conversations ago.
- **Evolving biographies** — Every few messages, the AI rewrites the NPC's biography to incorporate what happened. These updated bios feed into future conversations — the NPC changes over time.
- **Provider agnostic** — Swap between Claude, GPT, Llama, or a simple placeholder with one environment variable. No code changes. Makes it easy to compare how different models handle the same NPC.

---

## 🎮 What It Looks Like

A top-down 16-bit RPG (think Final Fantasy 6 / early Zelda):

- Walk around a village with WASD
- Approach NPCs and press **E** to talk — a dialogue box opens at the bottom of the screen
- Type anything. The NPC responds in character, powered by whatever LLM you've configured
- Press **Q** near an NPC to read their biography — watch it change as you interact with them
- Every 6 messages, the AI silently rewrites the NPC's bio. A notification appears: *"📝 Marcus's story has evolved..."*

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────┐
│                   Frontend                       │
│                                                  │
│   React (shell)          Phaser 3 (game engine) │
│   ├── Main menu          ├── Tile map + camera   │
│   ├── Screen routing     ├── Player movement     │
│   └── (future: char      ├── NPC sprites         │
│        creation, etc.)   ├── Dialogue UI          │
│                          └── Biography viewer     │
└──────────────────────┬──────────────────────────┘
                       │ HTTP (fetch)
                       │
┌──────────────────────▼──────────────────────────┐
│                   Backend                        │
│                                                  │
│   Express API                                    │
│   ├── GET  /npcs              (list NPCs)        │
│   ├── GET  /npcs/:id          (full NPC detail)  │
│   ├── GET  /npcs/:id/conversation (chat history) │
│   └── POST /npcs/:id/interact (send message)     │
│                                                  │
│   AI Provider Layer (swappable)                  │
│   ├── Claude  (Anthropic SDK)                    │
│   ├── GPT     (OpenAI SDK)                       │
│   ├── Llama   (Ollama REST)                      │
│   └── Placeholder (no API, template responses)   │
│                                                  │
│   Data Persistence                               │
│   ├── data-seed/default-npcs.json  (defaults)    │
│   ├── data/npcs.json     (live NPC state + bios) │
│   └── data/conversations.json (message history)  │
└─────────────────────────────────────────────────┘
```

### Why this stack?

- **Phaser 3** handles all in-game rendering — map, sprites, dialogue boxes, camera. It's battle-tested for 2D games and runs in the browser.
- **React** wraps Phaser and handles non-game UI (menus, future character creation). Communication happens through Phaser scene events.
- **Node/Express** backend keeps the AI integration server-side. API keys never touch the browser. Swapping AI providers is a config change, not a refactor.
- **JSON file storage** keeps things simple — no database setup, easy to inspect/reset data. This is a prototype, not a production system. `data-seed/default-npcs.json` holds the canonical starting state for all NPCs (bios, traits, relationships). On first run, `data/npcs.json` is seeded from it. If the runtime data is deleted or corrupted, the store falls back to the seed. The `data/` folder is gitignored so live NPC evolution never pollutes the repo.

---

## 🤖 AI Provider System

The core design principle: **the game doesn't know or care which AI is generating dialogue.**

```typescript
interface AIProvider {
  generateDialogue(context: DialogueContext): Promise<string>;
  updateBiography(context: BiographyUpdateContext): Promise<BiographyUpdate | null>;
  updateRelationship(context: RelationshipUpdateContext): Promise<RelationshipUpdate | null>;
}
```

Every provider implements this interface. The factory reads `AI_PROVIDER` from `.env` and returns the right one. The game code just calls `provider.generateDialogue()` and gets a string back.

### Providers

| Provider      | Model                | Notes                                                                |
|---------------|----------------------|----------------------------------------------------------------------|
| `claude`      | Claude Opus / Sonnet | Best roleplay quality in testing. Stays in character well.           |
| `openai`      | GPT-4o / GPT-4o-mini | Good quality, fast responses with mini.                              |
| `ollama`      | Llama 3.2 (local)    | Free, runs locally, no API key needed. Quality varies by model size. |
| `placeholder` | N/A                  | Template personality traits. No AI needed. Good for testing.         |

### How dialogue works

1. Player types a message
2. Backend builds a system prompt from the NPC's **current biography** + **personality traits**
3. Recent conversation history is included as context
4. The AI generates a response in character
5. Both messages are stored
6. Every N messages, a separate AI call rewrites the NPC's biography

The system prompt tells the AI:
- Who it is (name, bio, personality)
- How to behave (stay in character, 1-3 sentences, use personality traits)
- What not to do (don't break character, don't mention being an AI, don't repeat yourself)

### Bio evolution

This is the most interesting part. Every `BIO_UPDATE_INTERVAL` messages (default: 6), the backend:

1. Takes the NPC's current biography + recent conversation
2. Asks the AI to write an **updated** biography incorporating new information
3. Saves the new bio
4. Future conversations use the new bio as context

The NPC's personality shifts based on your interactions. Tell them something sad, and their bio might mention they've been thinking about it. Be rude, and their bio might note they're wary of strangers now.

---

## 📁 Project Structure

```
ai-village/
├── backend/
│   ├── .env                       — AI provider config + API keys
│   ├── package.json
│   ├── tsconfig.json
│   ├── data-seed/
│   │   └── default-npcs.json      — default NPC state (bios, traits, relationships)
│   ├── data/                      — auto-created runtime data (gitignored)
│   │   ├── npcs.json              — live NPC state (bios evolve here)
│   │   └── conversations.json     — full message history
│   └── src/
│       ├── index.ts               — Express server (port 3001)
│       ├── types.ts               — Character, Message, Biography, PersonalityTrait
│       ├── data/
│       │   └── store.ts           — GameStore (Map + JSON persistence, seeds from data-seed/)
│       ├── routes/
│       │   └── npcs.ts            — all NPC endpoints + bio/relationship update trigger
│       └── services/
│           ├── dialogue.ts        — personality-aware template responses
│           └── ai/
│               ├── provider.ts    — AIProvider interface + context types
│               ├── prompts.ts     — shared system prompt builders
│               ├── parsers.ts     — shared response parsers
│               ├── retry.ts       — shared retry logic
│               ├── claude.ts      — Anthropic SDK implementation
│               ├── openai.ts      — OpenAI SDK implementation
│               ├── ollama.ts      — Ollama REST implementation
│               ├── placeholder.ts — template fallback
│               └── index.ts       — provider factory
├── frontend/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx               — React entry point
│       ├── App.tsx                — screen routing (menu ↔ game)
│       ├── index.css
│       ├── api/
│       │   └── index.ts          — API client (fetchNpcs)
│       ├── game/
│       │   ├── PhaserGame.tsx     — React ↔ Phaser bridge
│       │   └── scenes/
│       │       ├── BootScene.ts   — asset preloading + NPC fetch
│       │       ├── GameScene.ts   — map, player, NPCs, movement, interaction
│       │       ├── DialogueScene.ts — RPG dialogue box with AI chat
│       │       └── BioScene.ts    — NPC biography viewer
│       └── screens/
│           └── MainMenu.tsx       — title screen + backend health check
│   └── public/
│       └── assets/
│           ├── tilesets/
│           │   └── ai-village.png
│           ├── sprites/
│           │   ├── player.png
│           │   ├── red-man.png
│           │   └── red-woman.png
│           └── maps/
│               └── village.json
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm or yarn
- (Optional) [Ollama](https://ollama.ai/) for local LLM inference
- (Optional) Anthropic or OpenAI API key

### 1. Clone and install

```bash
git clone <repo-url>
cd ai-village

# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 2. Configure AI provider

```bash
# backend/.env
AI_PROVIDER=placeholder    # Options: placeholder, ollama, claude, openai

# For Ollama (free, local)
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2

# For Claude
ANTHROPIC_API_KEY=sk-ant-your-key-here
CLAUDE_MODEL=claude-sonnet-4-20250514

# For OpenAI
OPENAI_API_KEY=sk-your-key-here
OPENAI_MODEL=gpt-4o-mini

# Bio evolution frequency (messages between updates)
BIO_UPDATE_INTERVAL=6
```

Start with `placeholder` to test the game without any AI setup. Switch to `ollama` for free local AI, or `claude`/`openai` for cloud models.

### 3. Run

```bash
# Terminal 1 — Backend
cd backend
npm run dev

# Terminal 2 — Frontend
cd frontend
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3001

### 4. Play

1. Click **Start Game** on the menu
2. Walk around with **WASD**
3. Approach an NPC → press **E** to talk
4. Type anything and press **Enter**
5. Press **Q** near an NPC to view their biography
6. Watch the bio evolve after every 6 messages
7. Press **ESC** to close dialogue/bio

---


### A few considerations:

- **Context window limits.** Long conversations eventually hit token limits. Currently we just truncate to the last 20 messages, which means NPCs "forget" older interactions. A summarization layer could help.
- **Bio updates are coarse.** Rewriting the entire biography every N messages works but isn't subtle. A more granular system (individual memories, relationship scores) would allow finer evolution.
- **Cost at scale.** Each message is an API call. A village with 20 NPCs and active players would rack up costs quickly. Caching, batching, or hybrid approaches (template responses for small talk, AI for meaningful exchanges) could mitigate this. This cost can be ignored if you are using a local or free model.


---

## 🗺️ Roadmap

### Completed

- ✅ Project setup (React + Phaser + Node + TypeScript)
- ✅ Tiled map, player movement, collisions, camera
- ✅ NPCs on map, interaction detection, backend API
- ✅ RPG-style dialogue UI with text input
- ✅ Message sending/receiving with backend
- ✅ AI provider layer (Claude + OpenAI + Ollama + placeholder)
- ✅ Biography evolution system
- ✅ Relationship tracking + AI-driven relationship updates
- ✅ Full integration (live dialogue, bio viewer)
- ✅ Provider refactor — shared prompts, parsers, and retry logic across all providers
- ✅ data-seed system — default NPC state seeded from `data-seed/`, runtime data gitignored

### Planned

- ⬜ More NPCs with diverse personalities
- ⬜ NPC wandering movement with idle behaviors
- ⬜ NPC-to-NPC autonomous conversations
- ⬜ Sound effects and ambient audio
- ⬜ Player naming (carried into AI prompts)

---

## 🛠️ Technical Notes

- Village map is 40×30 tiles (16×16 each), made in Tiled. When re-saving in Tiled, the tileset reference must be manually re-embedded
- Sprite sheets are 32×32 frames, 4 columns × 8 rows (4 directions × walk cycle)
- Phaser handles all in-game rendering; React handles menus and non-game UI
- Game camera runs at 2x zoom with player follow

---

This is a research prototype / proof of concept.