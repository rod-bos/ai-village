import Phaser from 'phaser';

interface BioData {
  npcId: string;
  npcName: string;
}

interface NpcDetail {
  id: string;
  name: string;
  bio: {
    text: string;
    lastUpdated: string;
  };
  personality: string[];
  sprite: string;
}

export class BioScene extends Phaser.Scene {
  private bg!: Phaser.GameObjects.Rectangle;
  private border!: Phaser.GameObjects.Rectangle;
  private headerText!: Phaser.GameObjects.Text;
  private closeHint!: Phaser.GameObjects.Text;
  private bioContainer!: Phaser.GameObjects.Container;
  private bioText!: Phaser.GameObjects.Text;
  private traitsText!: Phaser.GameObjects.Text;
  private updatedText!: Phaser.GameObjects.Text;
  private loadingText!: Phaser.GameObjects.Text;
  private portraitSprite!: Phaser.GameObjects.Sprite;
  private dividerLine!: Phaser.GameObjects.Rectangle;

  private npcId: string = '';
  private npcName: string = '';

  // Scroll state — only for bio text
  private scrollY: number = 0;
  private maxScrollY: number = 0;
  private bioTop: number = 0;
  private bioVisibleHeight: number = 0;

  private readonly BOX_WIDTH = 600;
  private readonly BOX_HEIGHT = 300;
  private readonly BOX_X = 400;
  private readonly BOX_Y = 300;
  private readonly PADDING = 16;

  constructor() {
    super({ key: 'BioScene' });
  }

  create(data: BioData) {
    this.npcId = data.npcId;
    this.npcName = data.npcName;
    this.scrollY = 0;
    this.maxScrollY = 0;

    this.createUI();
    this.setupInput();
    this.loadBio();
  }

  private createUI() {
    const leftEdge = this.BOX_X - this.BOX_WIDTH / 2 + this.PADDING;
    const topEdge = this.BOX_Y - this.BOX_HEIGHT / 2 + this.PADDING;
    const rightEdge = this.BOX_X + this.BOX_WIDTH / 2 - this.PADDING;

    // Border — unchanged
    this.border = this.add.rectangle(
      this.BOX_X,
      this.BOX_Y,
      this.BOX_WIDTH + 4,
      this.BOX_HEIGHT + 4,
      0x8b7355,
      0.95,
    );
    this.border.setOrigin(0.5, 0.5);
    this.border.setDepth(99);

    // Background — unchanged
    this.bg = this.add.rectangle(
      this.BOX_X,
      this.BOX_Y,
      this.BOX_WIDTH,
      this.BOX_HEIGHT,
      0x1a1a0e,
      0.92,
    );
    this.bg.setOrigin(0.5, 0.5);
    this.bg.setDepth(100);

    // Header — unchanged
    this.headerText = this.add.text(
      leftEdge,
      topEdge,
      `📜 ${this.npcName}`,
      {
        fontSize: '18px',
        color: '#ffcc00',
        fontFamily: 'monospace',
        fontStyle: 'bold',
      },
    );
    this.headerText.setDepth(101);

    // Close hint — unchanged
    this.closeHint = this.add.text(
      rightEdge,
      topEdge,
      'ESC to close',
      {
        fontSize: '11px',
        color: '#888888',
        fontFamily: 'monospace',
      },
    );
    this.closeHint.setOrigin(1, 0);
    this.closeHint.setDepth(101);

    // Portrait — unchanged
    this.portraitSprite = this.add.sprite(
      rightEdge - 24,
      topEdge + 60,
      'player',
      0,
    );
    this.portraitSprite.setScale(2);
    this.portraitSprite.setDepth(101);
    this.portraitSprite.setVisible(false);

    // Divider — unchanged
    this.dividerLine = this.add.rectangle(
      this.BOX_X,
      topEdge + 28,
      this.BOX_WIDTH - this.PADDING * 2,
      1,
      0x555544,
      0.8,
    );
    this.dividerLine.setDepth(101);

    // Traits — unchanged
    this.traitsText = this.add.text(
      leftEdge,
      topEdge + 36,
      '',
      {
        fontSize: '12px',
        color: '#aa9977',
        fontFamily: 'monospace',
        fontStyle: 'italic',
      },
    );
    this.traitsText.setDepth(101);

    // Updated text — unchanged
    this.updatedText = this.add.text(
      leftEdge,
      this.BOX_Y + this.BOX_HEIGHT / 2 - this.PADDING - 12,
      '',
      {
        fontSize: '10px',
        color: '#666644',
        fontFamily: 'monospace',
        fontStyle: 'italic',
      },
    );
    this.updatedText.setDepth(101);

    // Loading — unchanged
    this.loadingText = this.add.text(
      this.BOX_X,
      this.BOX_Y,
      'Loading...',
      {
        fontSize: '14px',
        color: '#888866',
        fontFamily: 'monospace',
      },
    );
    this.loadingText.setOrigin(0.5, 0.5);
    this.loadingText.setDepth(102);

    // ==============================
    // NEW: Scrollable bio area ONLY
    // ==============================
    const bioMaxWidth = this.BOX_WIDTH - this.PADDING * 2 - 80;
    this.bioTop = topEdge + 60;
    const bioBottom = this.BOX_Y + this.BOX_HEIGHT / 2 - this.PADDING - 20;
    this.bioVisibleHeight = bioBottom - this.bioTop;

    // Container holds only bio text
    this.bioContainer = this.add.container(leftEdge, this.bioTop);
    this.bioContainer.setDepth(101);

    // Mask clips bio text to visible area
    const maskShape = this.make.graphics({ x: 0, y: 0 });
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(
      leftEdge,
      this.bioTop,
      bioMaxWidth,
      this.bioVisibleHeight,
    );
    this.bioContainer.setMask(maskShape.createGeometryMask());

    // Bio text inside container at local y=0
    this.bioText = this.add.text(0, 0, '', {
      fontSize: '13px',
      color: '#ccccaa',
      fontFamily: 'monospace',
      wordWrap: { width: bioMaxWidth },
      lineSpacing: 4,
    });
    this.bioContainer.add(this.bioText);
  }

  private setupInput() {
    this.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        this.closeBio();
      }
    });

    // Mouse wheel scrolls bio text only
    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _go: any, _dx: number, deltaY: number) => {
      if (this.maxScrollY <= 0) return;
      this.scrollY = Phaser.Math.Clamp(
        this.scrollY + (deltaY > 0 ? 20 : -20),
        0,
        this.maxScrollY,
      );
      this.bioContainer.setY(this.bioTop - this.scrollY);
    });
  }

  private async loadBio() {
    try {
      const res = await fetch(`http://localhost:3001/npcs/${this.npcId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const npc: NpcDetail = await res.json();

      this.loadingText.setVisible(false);

      this.portraitSprite.setTexture(npc.sprite, 0);
      this.portraitSprite.setVisible(true);

      const traitsList = npc.personality.map((t) => `• ${t}`).join('  ');
      this.traitsText.setText(`Traits: ${traitsList}`);

      this.bioText.setText(npc.bio.text);

      // Calculate scroll bounds based on actual text height
      this.maxScrollY = Math.max(0, this.bioText.height - this.bioVisibleHeight);

      const updated = new Date(npc.bio.lastUpdated);
      const timeAgo = this.formatTimeAgo(updated);
      this.updatedText.setText(`Last evolved: ${timeAgo}`);
    } catch (err) {
      console.error('Failed to load NPC bio:', err);
      this.loadingText.setText('Failed to load biography.');
      this.loadingText.setColor('#ff6666');
    }
  }

  private formatTimeAgo(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);

    if (diffSeconds < 60) return 'just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return date.toLocaleDateString();
  }

  private closeBio() {
    this.scene.get('GameScene').events.emit('dialogueClosed');
    this.scene.stop();
  }
}