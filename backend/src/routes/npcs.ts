import { Router } from 'express';
import { gameStore } from '../data/store';
import { Message } from '../types';
import { getAIProvider } from '../services/ai';

const router = Router();

const BIO_UPDATE_INTERVAL = parseInt(process.env.BIO_UPDATE_INTERVAL || '6', 10);

router.get('/', (_req, res) => {
  const npcs = gameStore.getAllNpcs();
  const summary = npcs.map((npc) => ({
    id: npc.id,
    name: npc.name,
    sprite: npc.sprite,
    x: npc.x,
    y: npc.y,
    direction: npc.direction,
  }));
  res.json(summary);
});

router.get('/:id', (req, res) => {
  const npc = gameStore.getNpcById(req.params.id);
  if (!npc) {
    res.status(404).json({ error: 'NPC not found' });
    return;
  }
  res.json(npc);
});

router.get('/:id/conversation', (req, res) => {
  const npc = gameStore.getNpcById(req.params.id);
  if (!npc) {
    res.status(404).json({ error: 'NPC not found' });
    return;
  }
  res.json(gameStore.getConversation(req.params.id));
});

router.post('/:id/interact', async (req, res) => {
  const npc = gameStore.getNpcById(req.params.id);
  if (!npc) {
    res.status(404).json({ error: 'NPC not found' });
    return;
  }

  const { message } = req.body;
  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    res.status(400).json({ error: 'Message is required' });
    return;
  }

  const playerMessage: Message = {
    senderId: 'player',
    senderName: 'Player',
    text: message.trim(),
    timestamp: new Date().toISOString(),
  };

  // Store player message
  gameStore.addMessage(npc.id, playerMessage);

  // Get conversation history
  const history = gameStore.getConversation(npc.id);

  // Generate NPC response via AI provider
  const provider = getAIProvider();
  let responseText: string;

  try {
    responseText = await provider.generateDialogue({
      npc,
      playerMessage: message.trim(),
      conversationHistory: history,
    });
  } catch (err) {
    console.error(`AI dialogue generation failed for ${npc.name}:`, err);
    responseText = '*looks at you but says nothing*';
  }

  const npcMessage: Message = {
    senderId: npc.id,
    senderName: npc.name,
    text: responseText,
    timestamp: new Date().toISOString(),
  };

  // Store NPC response
  gameStore.addMessage(npc.id, npcMessage);

  // Check if it's time for a bio update (async, don't block response)
  const totalMessages = gameStore.getConversation(npc.id).length;
  if (totalMessages > 0 && totalMessages % BIO_UPDATE_INTERVAL === 0) {
    triggerBioUpdate(npc.id);
  }

  res.json({
    response: responseText,
    npcId: npc.id,
    npcName: npc.name,
  });
});

/**
 * Triggers a biography update in the background.
 * Does not block the response to the player.
 */
async function triggerBioUpdate(npcId: string) {
  try {
    const npc = gameStore.getNpcById(npcId);
    if (!npc) return;

    const history = gameStore.getConversation(npcId);
    const recentMessages = history.slice(-BIO_UPDATE_INTERVAL * 2);

    console.log(`📝 Triggering bio update for ${npc.name} (${history.length} total messages)...`);

    const provider = getAIProvider();
    const update = await provider.updateBiography({ npc, recentMessages });

    if (update) {
      const oldBio = npc.bio.text;
      gameStore.updateBio(npcId, update.newBio);
      console.log(`✅ Bio updated for ${npc.name}`);
      console.log(`   OLD: ${oldBio.substring(0, 80)}...`);
      console.log(`   NEW: ${update.newBio.substring(0, 80)}...`);
    } else {
      console.log(`⏭️  No bio update needed for ${npc.name}`);
    }
  } catch (err) {
    console.error(`Bio update failed for ${npcId}:`, err);
  }
}

export default router;