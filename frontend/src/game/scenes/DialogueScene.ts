import Phaser from 'phaser';

interface DialogueMessage {
  sender: string;
  text: string;
  isPlayer: boolean;
}

interface DialogueData {
  npcId: string;
  npcName: string;
}

export class DialogueScene extends Phaser.Scene {
  // UI elements
  private bg!: Phaser.GameObjects.Rectangle;
  private border!: Phaser.GameObjects.Rectangle;
  private nameText!: Phaser.GameObjects.Text;
  private messagesContainer!: Phaser.GameObjects.Container;
  private inputBg!: Phaser.GameObjects.Rectangle;
  private inputText!: Phaser.GameObjects.Text;
  private cursorBlink!: Phaser.Time.TimerEvent;
  private cursorVisible: boolean = true;
  private closeHint!: Phaser.GameObjects.Text;

  // State
  private npcId: string = '';
  private npcName: string = '';
  private messages: DialogueMessage[] = [];
  private currentInput: string = '';
  private isWaitingForResponse: boolean = false;

  // Layout constants
  private readonly BOX_WIDTH = 780;
  private readonly BOX_HEIGHT = 220;
  private readonly BOX_X = 400;
  private readonly BOX_Y = 490;
  private readonly PADDING = 12;
  private readonly INPUT_HEIGHT = 24;
  private readonly HEADER_HEIGHT = 22;
  private readonly MSG_GAP = 4;

  // The actual pixel area where messages can appear
  private visibleAreaHeight: number = 0;
  private visibleAreaTop: number = 0;

  // Scroll (pixel-based)
  private scrollY: number = 0;
  private maxScrollY: number = 0;
  private messageObjects: Phaser.GameObjects.Text[] = [];

  constructor() {
    super({ key: 'DialogueScene' });
  }

  create(data: DialogueData) {
    this.npcId = data.npcId;
    this.npcName = data.npcName;
    this.messages = [];
    this.currentInput = '';
    this.scrollY = 0;
    this.maxScrollY = 0;
    this.isWaitingForResponse = false;
    this.messageObjects = [];

    // Calculate visible message area
    const boxTop = this.BOX_Y - this.BOX_HEIGHT / 2;
    this.visibleAreaTop = boxTop + this.HEADER_HEIGHT + 6;
    const boxBottom = this.BOX_Y + this.BOX_HEIGHT / 2;
    const inputAreaHeight = this.INPUT_HEIGHT + 12;
    this.visibleAreaHeight = boxBottom - inputAreaHeight - this.visibleAreaTop;

    this.createUI();
    this.setupInput();

    // Fetch existing conversation from backend
    this.loadConversation();
  }

  private createUI() {
    // Border
    this.border = this.add.rectangle(
      this.BOX_X,
      this.BOX_Y,
      this.BOX_WIDTH + 4,
      this.BOX_HEIGHT + 4,
      0x555555,
      0.9,
    );
    this.border.setOrigin(0.5, 0.5);
    this.border.setDepth(99);

    // Background
    this.bg = this.add.rectangle(
      this.BOX_X,
      this.BOX_Y,
      this.BOX_WIDTH,
      this.BOX_HEIGHT,
      0x000000,
      0.85,
    );
    this.bg.setOrigin(0.5, 0.5);
    this.bg.setDepth(100);

    // NPC name header
    this.nameText = this.add.text(
      this.BOX_X - this.BOX_WIDTH / 2 + this.PADDING,
      this.BOX_Y - this.BOX_HEIGHT / 2 + 6,
      this.npcName,
      {
        fontSize: '16px',
        color: '#ffcc00',
        fontFamily: 'monospace',
        fontStyle: 'bold',
      },
    );
    this.nameText.setDepth(101);

    // Close hint
    this.closeHint = this.add.text(
      this.BOX_X + this.BOX_WIDTH / 2 - this.PADDING,
      this.BOX_Y - this.BOX_HEIGHT / 2 + 6,
      'ESC to close',
      {
        fontSize: '11px',
        color: '#888888',
        fontFamily: 'monospace',
      },
    );
    this.closeHint.setOrigin(1, 0);
    this.closeHint.setDepth(101);

    // Messages container
    this.messagesContainer = this.add.container(
      this.BOX_X - this.BOX_WIDTH / 2 + this.PADDING,
      this.visibleAreaTop,
    );
    this.messagesContainer.setDepth(101);

    // Mask for messages area
    const maskShape = this.make.graphics({ x: 0, y: 0 });
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(
      this.BOX_X - this.BOX_WIDTH / 2 + this.PADDING,
      this.visibleAreaTop,
      this.BOX_WIDTH - this.PADDING * 2,
      this.visibleAreaHeight,
    );
    const mask = maskShape.createGeometryMask();
    this.messagesContainer.setMask(mask);

    // Input area background
    this.inputBg = this.add.rectangle(
      this.BOX_X,
      this.BOX_Y + this.BOX_HEIGHT / 2 - this.INPUT_HEIGHT / 2 - 6,
      this.BOX_WIDTH - this.PADDING * 2,
      this.INPUT_HEIGHT,
      0x222222,
      1,
    );
    this.inputBg.setOrigin(0.5, 0.5);
    this.inputBg.setDepth(101);

    // Input text
    this.inputText = this.add.text(
      this.BOX_X - this.BOX_WIDTH / 2 + this.PADDING + 6,
      this.BOX_Y + this.BOX_HEIGHT / 2 - this.INPUT_HEIGHT - 2,
      '> _',
      {
        fontSize: '13px',
        color: '#ffffff',
        fontFamily: 'monospace',
        wordWrap: { width: this.BOX_WIDTH - this.PADDING * 2 - 16 },
      },
    );
    this.inputText.setDepth(102);

    // Cursor blink
    this.cursorVisible = true;
    this.cursorBlink = this.time.addEvent({
      delay: 530,
      loop: true,
      callback: () => {
        this.cursorVisible = !this.cursorVisible;
        this.updateInputDisplay();
      },
    });
  }

  private setupInput() {
    this.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (this.isWaitingForResponse) return;

      if (event.key === 'Escape') {
        this.closeDialogue();
        return;
      }

      if (event.key === 'Enter') {
        this.submitMessage();
        return;
      }

      if (event.key === 'Backspace') {
        this.currentInput = this.currentInput.slice(0, -1);
        this.updateInputDisplay();
        return;
      }

      if (event.key.length === 1 && this.currentInput.length < 200) {
        this.currentInput += event.key;
        this.updateInputDisplay();
      }
    });

    // Scroll with mouse wheel
    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _gameObjects: any, _deltaX: number, deltaY: number) => {
      this.scrollY = Phaser.Math.Clamp(
        this.scrollY + (deltaY > 0 ? 20 : -20),
        0,
        this.maxScrollY,
      );
      this.applyScroll();
    });
  }

  private updateInputDisplay() {
    const cursor = this.cursorVisible ? '_' : ' ';
    this.inputText.setText(`> ${this.currentInput}${cursor}`);
  }

  private addMessage(sender: string, text: string, isPlayer: boolean) {
    this.messages.push({ sender, text, isPlayer });
    this.rebuildMessageObjects();
    this.scrollToBottom();
  }

  private rebuildMessageObjects() {
    // Destroy old text objects
    this.messageObjects.forEach((obj) => obj.destroy());
    this.messageObjects = [];

    const maxWidth = this.BOX_WIDTH - this.PADDING * 2 - 10;
    let yPos = 0;

    this.messages.forEach((msg) => {
      const color = msg.isPlayer ? '#88ccff' : '#ffcc00';
      const prefix = msg.isPlayer ? 'You' : msg.sender;
      const textObj = this.add.text(0, yPos, `${prefix}: ${msg.text}`, {
        fontSize: '12px',
        color,
        fontFamily: 'monospace',
        wordWrap: { width: maxWidth },
      });
      textObj.setDepth(101);
      this.messagesContainer.add(textObj);
      this.messageObjects.push(textObj);

      yPos += textObj.height + this.MSG_GAP;
    });

    // Calculate how far we can scroll
    const totalContentHeight = yPos;
    this.maxScrollY = Math.max(0, totalContentHeight - this.visibleAreaHeight);
  }

  private scrollToBottom() {
    this.scrollY = this.maxScrollY;
    this.applyScroll();
  }

  private applyScroll() {
    // Move the entire container up by scrollY pixels
    this.messagesContainer.setPosition(
      this.BOX_X - this.BOX_WIDTH / 2 + this.PADDING,
      this.visibleAreaTop - this.scrollY,
    );
  }

  private async submitMessage() {
    const text = this.currentInput.trim();
    if (text.length === 0) return;

    this.currentInput = '';
    this.updateInputDisplay();

    // Add player message
    this.addMessage('You', text, true);

    // Show waiting indicator
    this.isWaitingForResponse = true;
    this.addMessage(this.npcName, '...', false);

    try {
      const res = await fetch(`http://localhost:3001/npcs/${this.npcId}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();

      // Remove the "..." waiting message
      this.messages.pop();

      // Add the real response
      this.addMessage(this.npcName, data.response || '...', false);

      // Check if bio was updated — notify GameScene
      if (data.bioUpdated) {
        this.scene.get('GameScene').events.emit('bioUpdated', this.npcName);
      }
    } catch (err) {
      console.error('Interaction failed:', err);
      this.messages.pop();
      this.addMessage(this.npcName, '*stares silently*  (backend not responding)', false);
    }

    this.isWaitingForResponse = false;
  }

  private async loadConversation() {
    try {
      const res = await fetch(`http://localhost:3001/npcs/${this.npcId}/conversation`);
      if (!res.ok) return;

      const history: { senderId: string; senderName: string; text: string }[] = await res.json();

      if (history.length > 0) {
        this.messages = [];
        history.forEach((msg) => {
          this.messages.push({
            sender: msg.senderName,
            text: msg.text,
            isPlayer: msg.senderId === 'player',
          });
        });
        this.rebuildMessageObjects();
        this.scrollToBottom();
      }
    } catch (err) {
      console.error('Failed to load conversation history:', err);
    }
  }

  private closeDialogue() {
    this.scene.get('GameScene').events.emit('dialogueClosed');
    this.scene.stop();
  }
}