import Phaser from 'phaser';
import { GameSocket } from './socket';
import { QRCodeDisplay } from './qrcode';
import { RemoteGamepadManager } from './remoteGamepad';

/**
 * JUMPING JACK - Authentic ZX Spectrum remake
 *
 * Original mechanics:
 * - 8 horizontal platform rows with moving holes
 * - Player walks LEFT/RIGHT with screen wrap-around
 * - Jump UP through a hole = climb one level
 * - Hole passes OVER player = fall down + stun
 * - Goal: reach TOP row and jump out
 * - 6 lives
 */

type GameMode = 'MENU' | 'PLAY' | 'STUN' | 'JUMPING' | 'FALLING' | 'BONKING' | 'TRANSITION' | 'GAMEOVER' | 'WIN';

interface Hole {
  id: number;
  row: number;    // 0=top, 7=bottom
  x: number;      // pixel x center
  speed: number;
  direction: -1 | 1;
}

export class GameScene extends Phaser.Scene {
  // === ZX Spectrum authentic constants ===
  private readonly ROW_COUNT = 8;        // 0-6 = platforms, 7 = ground
  private readonly GROUND_ROW = 7;       // bottom row is ground (no platform)
  private readonly HOLES_PER_STAGE_BASE = 5;
  private readonly MAX_HOLES = 20;       // max holes before they stop spawning
  private readonly PLATFORM_THICKNESS = 10;
  private readonly TOP_MARGIN = 80;
  private readonly BOTTOM_MARGIN = 60;
  private readonly PLAYER_W = 20;
  private readonly PLAYER_H = 26;
  private readonly HOLE_WIDTH = 52;

  private readonly BASE_HOLE_SPEED = 70;
  private readonly HOLE_SPEED_PER_STAGE = 12;
  private readonly PLAYER_SPEED = 200;

  private readonly JUMP_MS = 300;
  private readonly FALL_MS = 250;
  private readonly STUN_MS = 1000;
  private readonly START_LIVES = 6;
  private readonly MAX_STAGE = 20;

  // === Game state ===
  private mode: GameMode = 'MENU';
  private stage = 1;
  private score = 0;
  private hiScore = 0;
  private lives = this.START_LIVES;

  // === Player state (no physics - pure logic) ===
  private playerRow = 7;
  private playerX = 0;
  private jumpStartTime = 0;
  private jumpStartY = 0;
  private jumpTargetRow = 0;
  private stunEndTime = 0;

  // === World ===
  private rowYs: number[] = [];
  private holes: Hole[] = [];

  // === Graphics ===
  private playerSprite!: Phaser.GameObjects.Sprite;
  private platformGraphics!: Phaser.GameObjects.Graphics;

  // === Inputs ===
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private jumpPressed = false;
  private stickX = 0;

  // === Remote controller ===
  private socket!: GameSocket;
  private room: string;
  private controllerConnected = false;
  private qrCode?: QRCodeDisplay;
  private remoteGamepad?: RemoteGamepadManager;
  private readonly remoteJumpButton = 0;

  // === UI ===
  private hudText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private menuContainer!: Phaser.GameObjects.Container;
  private statusText!: Phaser.GameObjects.Text;
  private startHintText!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'GameScene' });
    this.room = this.getRoomFromURL();
  }

  private getRoomFromURL(): string {
    const params = new URLSearchParams(window.location.search);
    return params.get('room') || Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  private getControllerURL(): string {
    const tunnelUrl = import.meta.env.VITE_CONTROLLER_URL;
    const wsPort = import.meta.env.VITE_WS_PORT || '3001';
    if (tunnelUrl) return `${tunnelUrl}?room=${this.room}`;
    if (window.location.protocol === 'https:') {
      const host = window.location.hostname;
      if (host.includes('trycloudflare.com')) {
        return `${window.location.origin.replace(':3003', ':' + wsPort)}?room=${this.room}`;
      }
      if (host.includes('serveousercontent.com')) {
        return `${window.location.origin.replace(':3003', ':' + wsPort)}/controller?room=${this.room}`;
      }
      return `${window.location.protocol}//${window.location.hostname}:3003?room=${this.room}`;
    }
    return `http://${window.location.hostname}:3003?room=${this.room}`;
  }

  create() {
    const width = this.scale.width;

    this.cameras.main.setBackgroundColor('#000000');
    this.buildRows();

    this.platformGraphics = this.add.graphics();

    // Create player sprite texture
    this.createPlayerTexture();

    this.playerX = width / 2;
    this.playerSprite = this.add.sprite(
      this.playerX,
      this.getPlayerY(),
      'jack'
    );
    this.playerSprite.setDisplaySize(this.PLAYER_W, this.PLAYER_H);

    this.cursors = this.input.keyboard!.createCursorKeys();

    this.createHUD();
    this.createMenuOverlay();

    this.remoteGamepad = new RemoteGamepadManager(this, {
      id: 'Phone Controller',
      buttonCount: 12,
      axisCount: 4,
    });

    this.socket = new GameSocket(this.room, {
      onStick: (x) => {
        this.stickX = Phaser.Math.Clamp(x, -1, 1);
      },
      onJump: () => {
        this.jumpPressed = true;
        if (this.remoteGamepad?.isConnected()) {
          this.remoteGamepad.pulseButton(this.remoteJumpButton);
        }
      },
      onMove: (msg) => {
        this.stickX = Phaser.Math.Clamp(msg.x, -1, 1);
        this.remoteGamepad?.setAxis(0, this.stickX);
      },
      onGamepadButton: (msg) => {
        this.remoteGamepad?.setButton(msg.button, msg.pressed, msg.value);
      },
      onConnected: () => {
        this.controllerConnected = true;
        this.remoteGamepad?.connect();
        this.updateMenuStatus();
      },
      onDisconnected: () => {
        this.controllerConnected = false;
        this.remoteGamepad?.disconnect();
        this.updateMenuStatus();
      },
    });
    this.socket.connect();

    this.enterMenu();
  }

  private buildRows() {
    const h = this.scale.height;
    const usable = h - this.TOP_MARGIN - this.BOTTOM_MARGIN;
    const spacing = usable / (this.ROW_COUNT - 1);

    this.rowYs = [];
    for (let i = 0; i < this.ROW_COUNT; i++) {
      this.rowYs.push(Math.round(this.TOP_MARGIN + i * spacing));
    }
  }

  private createPlayerTexture() {
    // ZX Spectrum style Jack character
    // Simple pixel art: head, body, legs
    if (this.textures.exists('jack')) return;

    const g = this.make.graphics({ x: 0, y: 0 });
    const w = 16;
    const h = 24;

    // Body (yellow like ZX original)
    g.fillStyle(0xffff00, 1);
    g.fillRect(4, 6, 8, 10); // torso

    // Head (yellow)
    g.fillStyle(0xffff00, 1);
    g.fillRect(5, 0, 6, 6);

    // Legs (yellow)
    g.fillRect(4, 16, 3, 8); // left leg
    g.fillRect(9, 16, 3, 8); // right leg

    // Arms
    g.fillRect(0, 8, 4, 3); // left arm
    g.fillRect(12, 8, 4, 3); // right arm

    // Eyes (black)
    g.fillStyle(0x000000, 1);
    g.fillRect(6, 2, 2, 2);
    g.fillRect(9, 2, 2, 2);

    g.generateTexture('jack', w, h);
    g.destroy();

    // Create stunned texture (blue tint)
    const gs = this.make.graphics({ x: 0, y: 0 });
    gs.fillStyle(0x0000ff, 1);
    gs.fillRect(4, 6, 8, 10);
    gs.fillRect(5, 0, 6, 6);
    gs.fillRect(4, 16, 3, 8);
    gs.fillRect(9, 16, 3, 8);
    gs.fillRect(0, 8, 4, 3);
    gs.fillRect(12, 8, 4, 3);
    gs.fillStyle(0xffffff, 1);
    gs.fillRect(6, 2, 2, 2);
    gs.fillRect(9, 2, 2, 2);
    gs.generateTexture('jack_stun', w, h);
    gs.destroy();
  }

  private getPlayerY(): number {
    return this.rowYs[this.playerRow] - this.PLAYER_H / 2 - this.PLATFORM_THICKNESS / 2;
  }

  update(_time: number, deltaMs: number) {
    const dt = deltaMs / 1000;

    this.updateHoles(dt);
    this.drawPlatforms();

    switch (this.mode) {
      case 'MENU':
        this.updateMenuInput();
        break;
      case 'PLAY':
        this.updatePlayerMovement(dt);
        this.checkHoleCollisions();
        this.updatePlayerSprite();
        break;
      case 'JUMPING':
        this.updateJumpAnimation();
        break;
      case 'FALLING':
        this.updateFallAnimation();
        break;
      case 'BONKING':
        this.updateBonkAnimation();
        break;
      case 'STUN':
        this.updateStun();
        this.updatePlayerSprite();
        break;
      case 'GAMEOVER':
      case 'WIN':
        this.updateGameOverInput();
        break;
    }

    this.updateHUD();
  }

  // ===================== HOLES =====================

  private initHoles() {
    const width = this.scale.width;
    this.holes = [];

    const numHoles = this.HOLES_PER_STAGE_BASE + Math.floor(this.stage / 2);
    const speed = this.BASE_HOLE_SPEED + (this.stage - 1) * this.HOLE_SPEED_PER_STAGE;

    for (let i = 0; i < numHoles; i++) {
      // Holes on rows 0-6 only (not on ground row 7)
      const row = i % this.GROUND_ROW;
      this.holes.push({
        id: i,
        row,
        x: Phaser.Math.Between(50, width - 50),
        speed: speed + Phaser.Math.Between(-15, 15),
        direction: (i % 2 === 0 ? 1 : -1) as 1 | -1,
      });
    }
  }

  private spawnNewHole() {
    if (this.holes.length >= this.MAX_HOLES) return;

    const width = this.scale.width;
    const speed = this.BASE_HOLE_SPEED + (this.stage - 1) * this.HOLE_SPEED_PER_STAGE;

    // Spawn hole near player's row (above or same level)
    const targetRow = Math.max(0, this.playerRow - Phaser.Math.Between(0, 2));
    if (targetRow >= this.GROUND_ROW) return; // no holes on ground

    this.holes.push({
      id: this.holes.length,
      row: targetRow,
      x: Phaser.Math.Between(50, width - 50),
      speed: speed + Phaser.Math.Between(-15, 25),
      direction: (Phaser.Math.Between(0, 1) === 0 ? 1 : -1) as 1 | -1,
    });
  }

  private updateHoles(dt: number) {
    const width = this.scale.width;

    for (const hole of this.holes) {
      hole.x += hole.speed * hole.direction * dt;

      // ZX authentic wrap: holes change rows when wrapping!
      // Moving RIGHT (direction=1): wrap to LEFT side, go DOWN one row
      // Moving LEFT (direction=-1): wrap to RIGHT side, go UP one row
      // Holes only on rows 0-6 (GROUND_ROW-1)
      if (hole.direction === 1 && hole.x > width + this.HOLE_WIDTH / 2) {
        hole.x = -this.HOLE_WIDTH / 2;
        hole.row = (hole.row + 1) % this.GROUND_ROW; // go DOWN, wrap to 0
      } else if (hole.direction === -1 && hole.x < -this.HOLE_WIDTH / 2) {
        hole.x = width + this.HOLE_WIDTH / 2;
        hole.row = hole.row - 1; // go UP
        if (hole.row < 0) hole.row = this.GROUND_ROW - 1; // wrap to row 6
      }
    }
  }

  private drawPlatforms() {
    const width = this.scale.width;
    const g = this.platformGraphics;
    g.clear();

    g.fillStyle(0xff00ff, 1);

    // Draw platforms on rows 0-6 only (not ground row 7)
    for (let row = 0; row < this.GROUND_ROW; row++) {
      const y = this.rowYs[row];
      const rowHoles = this.holes.filter(h => h.row === row).sort((a, b) => a.x - b.x);

      if (rowHoles.length === 0) {
        g.fillRect(0, y, width, this.PLATFORM_THICKNESS);
      } else {
        let lastX = 0;
        for (const hole of rowHoles) {
          const left = Math.max(0, hole.x - this.HOLE_WIDTH / 2);
          const right = Math.min(width, hole.x + this.HOLE_WIDTH / 2);
          if (left > lastX) {
            g.fillRect(lastX, y, left - lastX, this.PLATFORM_THICKNESS);
          }
          lastX = Math.max(lastX, right);
        }
        if (lastX < width) {
          g.fillRect(lastX, y, width - lastX, this.PLATFORM_THICKNESS);
        }
      }
    }

    // Draw ground line (row 7) - just a thin line
    g.fillStyle(0x00ff00, 1);
    g.fillRect(0, this.rowYs[this.GROUND_ROW], width, 2);

    const topY = this.rowYs[0] - 35;
    const flash = (Math.floor(this.time.now / 250) % 2 === 0) ? 0x00ff00 : 0x008800;
    g.fillStyle(flash, 1);
    g.fillRect(width / 2 - 50, topY, 100, 8);
  }

  // ===================== PLAYER MOVEMENT =====================

  private updatePlayerMovement(dt: number) {
    const width = this.scale.width;

    let inputX = 0;
    if (Math.abs(this.stickX) > 0.1) {
      inputX = this.stickX;
    } else if (this.cursors.left?.isDown) {
      inputX = -1;
    } else if (this.cursors.right?.isDown) {
      inputX = 1;
    }

    this.playerX += inputX * this.PLAYER_SPEED * dt;

    // WRAP AROUND (authentic ZX)
    if (this.playerX < 0) {
      this.playerX = width;
    } else if (this.playerX > width) {
      this.playerX = 0;
    }

    // Jump input - check directly every frame
    const upKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
    const spaceKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    
    if (Phaser.Input.Keyboard.JustDown(upKey!) || Phaser.Input.Keyboard.JustDown(spaceKey!) || this.jumpPressed) {
      this.jumpPressed = false;
      this.tryJump();
    }
  }

  private tryJump() {
    // Every jump attempt spawns a new hole (ZX authentic)
    this.spawnNewHole();

    const holeAbove = this.findHoleAbove();
    if (holeAbove && this.playerRow > 0) {
      this.startJumpUp();
    } else if (this.playerRow > 0) {
      // No hole - bonk head on platform above!
      this.startBonk();
    }
    // At row 0 with hole = escape (handled in jump animation)
    // At row 0 without hole = nothing happens
  }

  private findHoleAbove(): Hole | null {
    if (this.playerRow <= 0) return null;
    const aboveRow = this.playerRow - 1;
    const tolerance = this.HOLE_WIDTH / 2 + this.PLAYER_W / 2 - 5;

    for (const hole of this.holes) {
      if (hole.row === aboveRow && Math.abs(hole.x - this.playerX) < tolerance) {
        return hole;
      }
    }
    return null;
  }

  private startJumpUp() {
    this.mode = 'JUMPING';
    this.jumpStartTime = this.time.now;
    this.jumpStartY = this.getPlayerY();
    this.jumpTargetRow = this.playerRow - 1;
  }

  private updateJumpAnimation() {
    const progress = Math.min((this.time.now - this.jumpStartTime) / this.JUMP_MS, 1);
    const startY = this.jumpStartY;
    const endY = this.rowYs[this.jumpTargetRow] - this.PLAYER_H / 2 - this.PLATFORM_THICKNESS / 2;

    const arcHeight = 30;
    const y = startY + (endY - startY) * progress - Math.sin(progress * Math.PI) * arcHeight;
    this.playerSprite.setY(y);
    this.playerSprite.setX(this.playerX);

    if (progress >= 1) {
      this.playerRow = this.jumpTargetRow;
      this.score += 10;

      if (this.playerRow === 0) {
        this.completeStage();
      } else {
        this.mode = 'PLAY';
      }
    }
  }

  // ===================== COLLISIONS =====================

  private checkHoleCollisions() {
    // No holes on ground row
    if (this.playerRow >= this.GROUND_ROW) return;

    const currentHoles = this.holes.filter(h => h.row === this.playerRow);
    const fallZone = this.HOLE_WIDTH / 2 - 8;

    for (const hole of currentHoles) {
      if (Math.abs(hole.x - this.playerX) < fallZone) {
        this.startFall();
        return;
      }
    }
  }

  private startFall() {
    this.mode = 'FALLING';
    this.jumpStartTime = this.time.now;
    this.jumpStartY = this.getPlayerY();
    this.jumpTargetRow = this.playerRow + 1;
  }

  private updateFallAnimation() {
    const progress = Math.min((this.time.now - this.jumpStartTime) / this.FALL_MS, 1);
    const startY = this.jumpStartY;
    const endY = this.rowYs[this.jumpTargetRow] - this.PLAYER_H / 2 - this.PLATFORM_THICKNESS / 2;

    const y = startY + (endY - startY) * progress;
    this.playerSprite.setY(y);
    this.playerSprite.setX(this.playerX);

    if (progress >= 1) {
      this.playerRow = this.jumpTargetRow;
      // Fell to ground = lose life + stun
      if (this.playerRow >= this.GROUND_ROW) {
        this.loseLife();
      } else {
        this.startStun();
      }
    }
  }

  private startStun() {
    this.mode = 'STUN';
    this.stunEndTime = this.time.now + this.STUN_MS;
    this.playerSprite.setTexture('jack_stun');
  }

  private updateStun() {
    const flash = Math.floor(this.time.now / 100) % 2 === 0;
    this.playerSprite.setTexture(flash ? 'jack_stun' : 'jack');

    // While stunned, if a hole passes over, fall through!
    if (this.playerRow < this.GROUND_ROW) {
      const currentHoles = this.holes.filter(h => h.row === this.playerRow);
      const fallZone = this.HOLE_WIDTH / 2 - 8;
      for (const hole of currentHoles) {
        if (Math.abs(hole.x - this.playerX) < fallZone) {
          this.startFall();
          return;
        }
      }
    }

    if (this.time.now >= this.stunEndTime) {
      this.playerSprite.setTexture('jack');
      this.mode = 'PLAY';
    }
  }

  // Bonk head on platform (no hole above)
  private startBonk() {
    this.mode = 'BONKING';
    this.jumpStartTime = this.time.now;
    this.jumpStartY = this.getPlayerY();
  }

  private updateBonkAnimation() {
    const totalTime = this.JUMP_MS * 2; // up and down
    const progress = Math.min((this.time.now - this.jumpStartTime) / totalTime, 1);

    // Jump up halfway, then fall back
    const jumpHeight = 25; // less than full jump
    const y = this.jumpStartY - Math.sin(progress * Math.PI) * jumpHeight;

    this.playerSprite.setY(y);
    this.playerSprite.setX(this.playerX);

    if (progress >= 1) {
      // Bonk complete - if on ground, lose life, otherwise just stun
      if (this.playerRow >= this.GROUND_ROW) {
        this.loseLife();
      } else {
        this.startStun();
      }
    }
  }

  private updatePlayerSprite() {
    this.playerSprite.setPosition(this.playerX, this.getPlayerY());
  }

  // ===================== STAGE/GAME STATE =====================

  private completeStage() {
    this.stage++;
    this.score += 100 * this.stage;

    if (this.stage > this.MAX_STAGE) {
      this.mode = 'WIN';
      this.showMessage('CONGRATULATIONS!\nYOU ESCAPED!\n\nPress ENTER');
      return;
    }

    this.cameras.main.flash(300, 255, 255, 255);
    this.mode = 'TRANSITION';

    this.time.delayedCall(400, () => {
      this.respawnPlayer();
      this.initHoles();
      this.mode = 'PLAY';
    });
  }

  private respawnPlayer() {
    this.playerRow = this.ROW_COUNT - 1;
    this.playerX = this.scale.width / 2;
    this.playerSprite.setTexture('jack');
    this.updatePlayerSprite();
  }

  private loseLife() {
    this.lives--;
    
    if (this.lives <= 0) {
      this.mode = 'GAMEOVER';
      if (this.score > this.hiScore) this.hiScore = this.score;
      this.showMessage('GAME OVER\\n\\nPress ENTER');
      return;
    }

    // Flash screen red
    this.cameras.main.flash(200, 255, 0, 0);
    this.mode = 'TRANSITION';

    this.time.delayedCall(300, () => {
      this.respawnPlayer();
      this.mode = 'PLAY';
    });
  }

  private showMessage(text: string) {
    this.messageText.setText(text);
    this.messageText.setVisible(true);
  }

  // ===================== HUD / MENU =====================

  private createHUD() {
    const width = this.scale.width;

    this.hudText = this.add
      .text(width / 2, 15, '', {
        fontSize: '20px',
        color: '#ffff00',
        fontFamily: 'monospace',
      })
      .setOrigin(0.5, 0)
      .setDepth(1000);

    this.livesText = this.add
      .text(10, this.scale.height - 28, '', {
        fontSize: '18px',
        color: '#00ff00',
        fontFamily: 'monospace',
      })
      .setDepth(1000);

    this.messageText = this.add
      .text(width / 2, this.scale.height / 2, '', {
        fontSize: '32px',
        color: '#ffffff',
        fontFamily: 'monospace',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(3000)
      .setVisible(false);
  }

  private createMenuOverlay() {
    const width = this.scale.width;
    const height = this.scale.height;

    const panel = this.add.rectangle(width / 2, height / 2, width * 0.8, height * 0.7, 0x000080, 0.95);
    panel.setStrokeStyle(4, 0xffff00);

    const title = this.add
      .text(width / 2, height * 0.18, 'JUMPING JACK', {
        fontSize: '32px',
        color: '#ffff00',
        fontFamily: 'monospace',
      })
      .setOrigin(0.5);

    const subtitle = this.add
      .text(width / 2, height * 0.25, 'ZX Spectrum Remake', {
        fontSize: '14px',
        color: '#00ffff',
        fontFamily: 'monospace',
      })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(width / 2, height * 0.33, '', {
        fontSize: '14px',
        color: '#ffffff',
        fontFamily: 'monospace',
        align: 'center',
      })
      .setOrigin(0.5);

    const info = this.add
      .text(width / 2, height * 0.52, [
        '<- -> or TILT: Move left/right',
        'UP/SPACE or BUTTON: Jump',
        '',
        '* Jump UP through holes to climb!',
        '* Holes passing over = you fall!',
        '* Reach the TOP to complete stage!',
        '* Screen wraps around!',
      ].join('\n'), {
        fontSize: '14px',
        color: '#ffffff',
        fontFamily: 'monospace',
        align: 'center',
      })
      .setOrigin(0.5);

    const startBtn = this.add
      .text(width / 2, height * 0.76, '[ START ]', {
        fontSize: '22px',
        color: '#00ff00',
        fontFamily: 'monospace',
        backgroundColor: '#003322',
        padding: { x: 16, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.startRun());

    this.startHintText = this.add
      .text(width / 2, height * 0.83, 'Press ENTER to start', {
        fontSize: '13px',
        color: '#ffffff',
        fontFamily: 'monospace',
      })
      .setOrigin(0.5);

    const controllerUrl = this.getControllerURL();
    this.qrCode = new QRCodeDisplay(controllerUrl);

    this.menuContainer = this.add.container(0, 0, [
      panel, title, subtitle, this.statusText, info, startBtn, this.startHintText
    ]);
    this.menuContainer.setDepth(2000);

    this.updateMenuStatus();
  }

  private updateMenuStatus() {
    const status = this.controllerConnected ? '🟢 Connected' : '🔴 Not connected';
    this.statusText?.setText(`Room: ${this.room}\nController: ${status}`);
    this.startHintText?.setText(
      this.controllerConnected ? 'Press ENTER or tap START' : 'Press ENTER to start'
    );
  }

  private updateMenuInput() {
    const enter = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    if ((enter && Phaser.Input.Keyboard.JustDown(enter)) || this.jumpPressed) {
      this.jumpPressed = false;
      this.startRun();
    }
  }

  private updateGameOverInput() {
    const enter = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    if ((enter && Phaser.Input.Keyboard.JustDown(enter)) || this.jumpPressed) {
      this.jumpPressed = false;
      this.enterMenu();
    }
  }

  private enterMenu() {
    this.mode = 'MENU';
    this.menuContainer.setVisible(true);
    this.playerSprite.setVisible(false);
    this.messageText.setVisible(false);
    this.initHoles();
  }

  private startRun() {
    this.mode = 'PLAY';
    this.menuContainer.setVisible(false);
    this.playerSprite.setVisible(true);
    this.messageText.setVisible(false);

    this.stage = 1;
    this.score = 0;
    this.lives = this.START_LIVES;

    this.initHoles();
    this.respawnPlayer();
  }

  private updateHUD() {
    if (this.score > this.hiScore) this.hiScore = this.score;

    const hi = this.hiScore.toString().padStart(6, '0');
    const sc = this.score.toString().padStart(6, '0');
    this.hudText.setText(`HI:${hi}  SC:${sc}  STAGE:${this.stage}`);

    const icons = new Array(this.lives).fill('J').join(' ');
    this.livesText.setText(`LIVES: ${icons}`);
  }

  shutdown() {
    this.qrCode?.destroy();
  }
}
