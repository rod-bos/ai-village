import Phaser from 'phaser';
import { fetchNpcs } from '../../api';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    this.load.tilemapTiledJSON('village', '/assets/maps/village.json');
    this.load.image('ai-village', '/assets/tilesets/ai-village.png');

    this.load.spritesheet('player', '/assets/sprites/player.png', {
      frameWidth: 32,
      frameHeight: 32,
    });

    this.load.spritesheet('red-man', '/assets/sprites/red-man.png', {
      frameWidth: 32,
      frameHeight: 32,
    });

    this.load.spritesheet('red-woman', '/assets/sprites/red-woman.png', {
      frameWidth: 32,
      frameHeight: 32,
    });
  }

  async create() {
    try {
      const npcs = await fetchNpcs();
      this.scene.start('GameScene', { npcs });
    } catch (err) {
      console.error('Failed to load NPC data from backend:', err);
      // Start with empty NPCs if backend is down
      this.scene.start('GameScene', { npcs: [] });
    }
  }
}