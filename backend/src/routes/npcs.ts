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

  gameStore.addMessage(npc.id, playerMessage);

  const history = gameStore.getConversation(npc.id);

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

  gameStore.addMessage(npc.id, npcMessage);

  const playerMessages = gameStore.getConversation(npc.id)
    .filter((m) => m.senderId === 'player').length;
  let bioUpdated = false;
  let relationshipUpdated = false;

  if (playerMessages > 0 && playerMessages % BIO_UPDATE_INTERVAL === 0) {
    const results = await triggerEvolutionUpdates(npc.id);
    bioUpdated = results.bioUpdated;
    relationshipUpdated = results.relationshipUpdated;
  }

  res.json({
    response: responseText,
    npcId: npc.id,
    npcName: npc.name,
    bioUpdated,
    relationshipUpdated,
    messageCount: playerMessages,
  });
});

async function triggerEvolutionUpdates(
  npcId: string,
): Promise<{ bioUpdated: boolean; relationshipUpdated: boolean }> {
  const result = { bioUpdated: false, relationshipUpdated: false };

  try {
    const npc = gameStore.getNpcById(npcId);
    if (!npc) return result;

    const history = gameStore.getConversation(npcId);
    const recentMessages = history.slice(-BIO_UPDATE_INTERVAL * 2);
    const provider = getAIProvider();

    // Bio update
    console.log(`📝 Triggering bio update for ${npc.name} (${history.length} total messages)...`);
    const bioUpdate = await provider.updateBiography({ npc, recentMessages });

    if (bioUpdate) {
      const oldBio = npc.bio.text;
      gameStore.updateBio(npcId, bioUpdate.newBio);
      console.log(`✅ Bio updated for ${npc.name}`);
      console.log(`   OLD: ${oldBio.substring(0, 80)}...`);
      console.log(`   NEW: ${bioUpdate.newBio.substring(0, 80)}...`);
      result.bioUpdated = true;
    } else {
      console.log(`⏭️  No bio update needed for ${npc.name}`);
    }

    // Relationship update with player
    const playerRelationship = gameStore.getRelationship(npcId, 'player');
    if (playerRelationship) {
      console.log(`💛 Triggering relationship update for ${npc.name} → Player...`);
      const relUpdate = await provider.updateRelationship({
        npc,
        currentRelationship: playerRelationship,
        recentMessages,
      });

      if (relUpdate) {
        const oldTrust = playerRelationship.trust;
        gameStore.updateRelationship(npcId, 'player', relUpdate.description, relUpdate.trustChange);
        const newTrust = Math.max(-10, Math.min(10, oldTrust + relUpdate.trustChange));
        console.log(`✅ Relationship updated for ${npc.name} → Player`);
        console.log(`   Trust: ${oldTrust} → ${newTrust} (${relUpdate.trustChange >= 0 ? '+' : ''}${relUpdate.trustChange})`);
        console.log(`   ${relUpdate.description.substring(0, 80)}...`);
        result.relationshipUpdated = true;
      } else {
        console.log(`⏭️  No relationship change for ${npc.name} → Player`);
      }
    }
  } catch (err) {
    console.error(`Evolution updates failed for ${npcId}:`, err);
  }

  return result;
}

export default router;