import Phaser from 'phaser';
import type { NpcSummary } from '../../api';

export class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private npcs: Phaser.Physics.Arcade.Sprite[] = [];
  private nearbyNpc: Phaser.Physics.Arcade.Sprite | null = null;
  private interactText!: Phaser.GameObjects.Text;
  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
  };
  private lastDirection: string = 'walk-down';
  private dialogueOpen: boolean = false;
  private readonly SPEED = 100;
  private readonly INTERACT_DISTANCE = 32;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(data: { npcs: NpcSummary[] }) {
    const map = this.make.tilemap({ key: 'village' });
    const tileset = map.addTilesetImage('ai-village', 'ai-village')!;

    // Layers
    const undergroundLayer = map.createLayer('UnderGround', tileset, 0, 0)!;
    const groundLayer = map.createLayer('Ground', tileset, 0, 0)!;
    const wallsLayer = map.createLayer('Walls', tileset, 0, 0)!;
    const roofsLayer = map.createLayer('Roofs', tileset, 0, 0);
    const layer3 = map.createLayer('3', tileset, 0, 0);
    const layer2 = map.createLayer('2', tileset, 0, 0);
    const layer1 = map.createLayer('1', tileset, 0, 0);

    // Layer collisions
    wallsLayer.setCollisionByExclusion([-1, 0]);
    if (roofsLayer) roofsLayer.setCollisionByExclusion([-1, 0]);
    if (layer3) layer3.setCollisionByExclusion([-1, 0]);
    if (layer2) layer2.setCollisionByExclusion([-1, 0]);
    if (layer1) layer1.setCollisionByExclusion([-1, 0]);

    // Player
    this.player = this.physics.add.sprite(
      6 * 16,
      21 * 16,
      'player',
      0,
    );

    this.player.setSize(12, 12);
    this.player.setOffset(10, 18);
    this.player.setCollideWorldBounds(true);

    // NPCs from backend
    this.createNpcs(data.npcs);

    // Colliders
    this.physics.add.collider(this.player, wallsLayer);
    if (roofsLayer) this.physics.add.collider(this.player, roofsLayer);
    if (layer3) this.physics.add.collider(this.player, layer3);
    if (layer2) this.physics.add.collider(this.player, layer2);
    if (layer1) this.physics.add.collider(this.player, layer1);

    this.npcs.forEach((npc) => {
      this.physics.add.collider(this.player, npc);
    });

    // Depth
    undergroundLayer.setDepth(0);
    groundLayer.setDepth(1);
    wallsLayer.setDepth(2);
    this.player.setDepth(3);
    if (roofsLayer) roofsLayer.setDepth(3);
    if (layer3) layer3.setDepth(5);
    if (layer2) layer2.setDepth(6);
    if (layer1) layer1.setDepth(7);

    // Interact text
    this.interactText = this.add.text(0, 0, 'Press E', {
      fontSize: '16px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 4, y: 2 },
      fontFamily: 'monospace',
      resolution: 2,
    });
    this.interactText.setOrigin(0.5, 1);
    this.interactText.setScale(0.5);
    this.interactText.setDepth(10);
    this.interactText.setVisible(false);

    // Camera
    this.cameras.main.setZoom(2);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.cameras.main.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    // World bounds
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    // Animations
    this.createAnimations();

    // Input
    this.keys = {
      W: this.input.keyboard!.addKey('W'),
      A: this.input.keyboard!.addKey('A'),
      S: this.input.keyboard!.addKey('S'),
      D: this.input.keyboard!.addKey('D'),
      E: this.input.keyboard!.addKey('E'),
    };

    // Listen for dialogue close
    this.events.on('dialogueClosed', () => {
      this.dialogueOpen = false;
      // Re-enable game input after a small delay to avoid E key bleeding through
      this.time.delayedCall(100, () => {
        this.input.keyboard!.enabled = true;
      });
    });
  }

  private createNpcs(npcList: NpcSummary[]) {
    npcList.forEach((npcData) => {
      const npc = this.physics.add.sprite(
        npcData.x,
        npcData.y,
        npcData.sprite,
        0,
      );

      npc.setSize(12, 12);
      npc.setOffset(10, 18);
      npc.setImmovable(true);
      npc.setDepth(3);
      npc.setData('id', npcData.id);
      npc.setData('name', npcData.name);

      const idleFrames: Record<string, number> = {
        down: 0,
        right: 4,
        up: 8,
        left: 12,
      };
      npc.setFrame(idleFrames[npcData.direction] || 0);

      this.npcs.push(npc);
    });
  }

  private createAnimations() {
    const directions = [
      { key: 'walk-down', start: 0, end: 3 },
      { key: 'walk-right', start: 4, end: 7 },
      { key: 'walk-up', start: 8, end: 11 },
      { key: 'walk-left', start: 12, end: 15 },
    ];

    directions.forEach((dir) => {
      this.anims.create({
        key: dir.key,
        frames: this.anims.generateFrameNumbers('player', {
          start: dir.start,
          end: dir.end,
        }),
        frameRate: 8,
        repeat: -1,
      });
    });
  }

  private findNearbyNpc(): Phaser.Physics.Arcade.Sprite | null {
    let closest: Phaser.Physics.Arcade.Sprite | null = null;
    let closestDist = Infinity;

    this.npcs.forEach((npc) => {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        npc.x,
        npc.y,
      );
      if (dist < this.INTERACT_DISTANCE && dist < closestDist) {
        closest = npc;
        closestDist = dist;
      }
    });

    return closest;
  }

  private openDialogue(npcId: string, npcName: string) {
    this.dialogueOpen = true;

    // Stop player movement
    this.player.setVelocity(0);
    this.player.anims.stop();
    const idleFrame: Record<string, number> = {
      'walk-down': 0,
      'walk-right': 4,
      'walk-up': 8,
      'walk-left': 12,
    };
    this.player.setFrame(idleFrame[this.lastDirection]);

    // Launch dialogue scene in parallel
    this.scene.launch('DialogueScene', { npcId, npcName });
  }

  update() {
    // If dialogue is open, freeze the player
    if (this.dialogueOpen) {
      this.player.setVelocity(0);
      return;
    }

    const { W, A, S, D, E } = this.keys;
    this.player.setVelocity(0);

    let moving = false;

    if (A.isDown) {
      this.player.setVelocityX(-this.SPEED);
      this.player.anims.play('walk-left', true);
      this.lastDirection = 'walk-left';
      moving = true;
    } else if (D.isDown) {
      this.player.setVelocityX(this.SPEED);
      this.player.anims.play('walk-right', true);
      this.lastDirection = 'walk-right';
      moving = true;
    }

    if (W.isDown) {
      this.player.setVelocityY(-this.SPEED);
      if (!moving) {
        this.player.anims.play('walk-up', true);
        this.lastDirection = 'walk-up';
      }
      moving = true;
    } else if (S.isDown) {
      this.player.setVelocityY(this.SPEED);
      if (!moving) {
        this.player.anims.play('walk-down', true);
        this.lastDirection = 'walk-down';
      }
      moving = true;
    }

    if (!moving) {
      this.player.anims.stop();
      const idleFrame: Record<string, number> = {
        'walk-down': 0,
        'walk-right': 4,
        'walk-up': 8,
        'walk-left': 12,
      };
      this.player.setFrame(idleFrame[this.lastDirection]);
    }

    if (this.player.body!.velocity.length() > this.SPEED) {
      this.player.body!.velocity.normalize().scale(this.SPEED);
    }

    // Check for nearby NPC
    this.nearbyNpc = this.findNearbyNpc();

    if (this.nearbyNpc) {
      this.interactText.setVisible(true);
      this.interactText.setPosition(
        this.nearbyNpc.x,
        this.nearbyNpc.y - 20,
      );

      if (Phaser.Input.Keyboard.JustDown(E)) {
        const npcName = this.nearbyNpc.getData('name');
        const npcId = this.nearbyNpc.getData('id');
        console.log(`Opening dialogue with ${npcName} (${npcId})`);
        this.openDialogue(npcId, npcName);
      }

      // Y-sort depth
      [this.player, ...this.npcs].forEach((sprite) => {
        sprite.setDepth(2 + sprite.y / 1000);
      });
    } else {
      this.interactText.setVisible(false);
    }
  }
}