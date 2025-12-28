import Phaser from 'phaser';
import { GameSocket } from './socket';
import { QRCodeDisplay } from './qrcode';
import { RemoteGamepadManager } from './remoteGamepad';

interface LevelGap {
  y: number;
  gapWidth: number;
  gapCenter: number;
  speed: number;
  direction: number;
  left: Phaser.GameObjects.Rectangle;
  right: Phaser.GameObjects.Rectangle;
}

export class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private platformSegments!: Phaser.Physics.Arcade.StaticGroup;
  private levels: LevelGap[] = [];
  private readonly platformThickness = 18;
  private readonly levelCount = 5;
  private readonly gapSpeedBase = 90;
  private readonly gapWidthBase = 190;
  private lastLevelTouched = -1;
  private levelsDropped = 0;
  private goalReached = false;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private socket!: GameSocket;
  private room: string;

  // UI elements
  private statusText!: Phaser.GameObjects.Text;
  private progressText!: Phaser.GameObjects.Text;
  private finalMessage!: Phaser.GameObjects.Text;
  private debugText!: Phaser.GameObjects.Text;
  private qrCode?: QRCodeDisplay;

  // Remote gamepad
  private remoteGamepad?: RemoteGamepadManager;
  private readonly remoteJumpButton = 0;
  private controllerConnected = false;

  // Controller input state (ensure defaults so debug code is safe)
  private stickX = 0;
  private stickY = 0;
  private jumpPressed = false;
  private pendingImpulseX = 0;
  private lastMoveImpulseStrength = 0;
  private lastMoveBeta = 0;
  private lastMoveGamma = 0;
  private gammaEnabled = true;
  private readonly MAX_HORIZONTAL_SPEED = 260;
  private readonly BASE_ACCEL = 1100;
  private readonly IMPULSE_ACCEL = 1800;
  private readonly IMPULSE_DECAY = 4;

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
    if (tunnelUrl) {
      return `${tunnelUrl}?room=${this.room}`;
    }
    if (window.location.protocol === 'https:') {
      const host = window.location.hostname;
      if (host.includes('trycloudflare.com')) {
        console.warn('[Game] Running on Cloudflare but no VITE_CONTROLLER_URL set');
        return `${window.location.origin.replace(':3003', ':' + wsPort)}?room=${this.room}`;
      } else if (host.includes('serveousercontent.com')) {
        console.warn('[Game] Running on Cloudflare but no VITE_CONTROLLER_URL set');
        return `${window.location.origin.replace(':3003', ':' + wsPort)}/controller?room=${this.room}`;
      }
      return `${window.location.protocol}//${window.location.hostname}:3003?room=${this.room}`;
    }
    return `http://${window.location.hostname}:3003?room=${this.room}`;
  }

  create() {
    this.cameras.main.setBackgroundColor('#87CEEB');
    const width = this.scale.width;
    const height = this.scale.height;

    this.platformSegments = this.physics.add.staticGroup();
    this.levels = [];
    this.createLevelLayout();

    const spawnY = this.levels[0]?.y ?? height * 0.35;
    this.player = this.physics.add.sprite(100, spawnY - 40, '');
    this.player.setDisplaySize(32, 48);
    this.player.setTint(0xff0000);
    this.player.setBounce(0.1);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.platformSegments);

    this.cursors = this.input.keyboard!.createCursorKeys();

    this.statusText = this.add
      .text(10, 10, `Room: ${this.room}\nController: Waiting...`, {
        fontSize: '18px',
        color: '#000',
        backgroundColor: '#fff',
        padding: { x: 10, y: 10 },
      })
      .setScrollFactor(0)
      .setDepth(100);

    this.progressText = this.add
      .text(10, 60, `Levels dropped: 0/${this.levelCount}`, {
        fontSize: '16px',
        color: '#222',
        backgroundColor: '#f5f5f5',
        padding: { x: 10, y: 6 },
      })
      .setScrollFactor(0)
      .setDepth(100);

    this.finalMessage = this.add
      .text(width / 2, 45, 'Jump through the moving gaps', {
        fontSize: '18px',
        color: '#000',
        backgroundColor: '#ffffff',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5, 0.5)
      .setDepth(102);

    this.debugText = this.add
      .text(10, 120, '', {
        fontSize: '14px',
        color: '#000',
        backgroundColor: '#ffffff',
        padding: { x: 10, y: 6 },
      })
      .setScrollFactor(0)
      .setDepth(100);

    this.add
      .rectangle(width / 2, height - 40, 260, 32, 0x2ecc71)
      .setOrigin(0.5, 0.5)
      .setDepth(0)
      .setAlpha(0.35);

    this.add
      .text(width / 2, height - 40, 'FINAL GOAL', {
        fontSize: '16px',
        color: '#004000',
        fontStyle: 'bold',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(101);

    // Get controller URL from environment or generate from current location
    const controllerUrl = this.getControllerURL();

    // Create QR code
    this.qrCode = new QRCodeDisplay(controllerUrl);

    // Show controller URL on screen (for reference)
    this.add
      .text(400, 50, `Controller URL:\n${controllerUrl}`, {
        fontSize: '12px',
        color: '#000',
        backgroundColor: '#ffff00',
        padding: { x: 10, y: 10 },
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100);

    // Debug panel for pad1
    const padPanel = this.add
      .text(600, 10, 'Pad1: (none)', {
        fontSize: '14px',
        color: '#000',
        backgroundColor: '#fff',
        padding: { x: 8, y: 6 },
        align: 'left',
      })
      .setScrollFactor(0)
      .setDepth(200)
      .setOrigin(0, 0);

    this.add
      .text(600, 80, 'Remote pad test', {
        fontSize: '14px',
        color: '#fff',
        backgroundColor: '#007bff',
        padding: { x: 10, y: 8 },
      })
      .setInteractive()
      .setScrollFactor(0)
      .setDepth(200)
      .on('pointerdown', async () => {
        // Ensure remote pad exists and connect it
        this.remoteGamepad = this.remoteGamepad || new RemoteGamepadManager(this, { id: 'Phone Controller', buttonCount: 8, axisCount: 4 });
        this.remoteGamepad.connect();

        // Listen for the Phaser input.gamepad connected event
        const onConnected = (pad: any) => {
          padPanel.setText(`Pad1: connected id=${pad.id} index=${pad.index} buttons=${pad.buttons?.length || 0} axes=${pad.axes?.length || 0}`);
        };

        this.input.gamepad?.once('connected', onConnected);

        // Check navigator.getGamepads()
        const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
        const found = pads.find((p: any) => p && p.id && p.id.indexOf('Phone Controller') !== -1);
        if (found) {
          padPanel.setText(`Pad1: detected via navigator.getGamepads() id=${found.id} index=${found.index}`);
        }
        // Also update after small delay to allow plugin to pick it up
        setInterval(() => {
          const pad1 = this.input.gamepad?.pad1 as any;
          if (pad1) {
            padPanel.setText(`Pad1: plugin id=${pad1.id} index=${pad1.index} buttons=${pad1.buttons?.length || 0} axes=${pad1.axes?.length || 0}`);

            // padPanel.setText(`Pad1: plugin id=${pad1.id} index=${pad1.index} buttons=${pad1.buttons?.length}`);
          //   this.debugDiv.innerText = `Pad1 Debug Info:\n` +
          //     `ID: ${pad1.id}\n` +
          //     `Index: ${pad1.index}\n` +
          //     `Buttons: ${pad1.buttons.length}\n` +
          //     `Axes: ${pad1.axes.length}\n` +
          //     `Axes State:\n${pad1.axes.map((a: Phaser.Input.Gamepad.Axis, i: number) => `  [${i}]: value=${a.getValue()}, threshold=${a.threshold}`).join('\n')}\n` +
          //     `Connected: ${pad1.connected}\n` +
          //     `Mapping: ${pad1.mapping}\n` +
          //     `Buttons State:\n${pad1.buttons.map((b: any, i: number) => `  [${i}]: pressed=${b.pressed} value=${b.value}`).join('\n')}\n` +
          //     ``;
          }
        }, 250);
      });

    // Prepare remote gamepad representation
    this.remoteGamepad = new RemoteGamepadManager(this, {
      id: 'Phone Controller',
      buttonCount: 12,
      axisCount: 4,
    });

    // Initialize WebSocket
    this.socket = new GameSocket(this.room, {
      onStick: (x, y) => {
        this.stickX = x;
        this.stickY = y;
      },
      onJump: () => {
        console.log('Jump command received');
        this.jumpPressed = true;
        if (this.remoteGamepad) {
          if (!this.remoteGamepad.isConnected()) {
            // ensure it's connected so setButton will operate on a valid pad state
            try {
              this.remoteGamepad.connect();
            } catch (err) {
              console.warn('[Game] failed to auto-connect remoteGamepad', err);
            }
          }
          this.remoteGamepad.pulseButton(this.remoteJumpButton);
        }
      },
      onMove: (msg) => {
        console.log('Received move message:', msg);
        this.stickX = Phaser.Math.Clamp(msg.x, -1, 1);
        this.stickY = Phaser.Math.Clamp(msg.y, -1, 1);
        this.pendingImpulseX = msg.dx;
        this.lastMoveImpulseStrength = msg.impulse;
        this.lastMoveBeta = msg.beta;
        this.lastMoveGamma = msg.gamma;
        this.gammaEnabled = msg.useGamma;
        this.remoteGamepad?.setAxis(0, msg.x);
        this.remoteGamepad?.setAxis(1, msg.y);
        this.remoteGamepad?.setAxis(2, Phaser.Math.Clamp(msg.dx, -1, 1));
        this.remoteGamepad?.setAxis(3, Phaser.Math.Clamp(msg.dy, -1, 1));
      },
      onGamepadButton: (msg) => {
        this.remoteGamepad?.setButton(msg.button, msg.pressed, msg.value);
      },
      onConnected: () => {
        this.controllerConnected = true;
        this.remoteGamepad?.connect();
        this.updateStatus();
      },
      onDisconnected: () => {
        this.controllerConnected = false;
        this.remoteGamepad?.disconnect();
        this.updateStatus();
      },
    });

    this.socket.connect();
  }

  update() {
    const onGround = this.player.body!.touching.down;
    const deltaSec = this.game.loop.delta / 1000;

    let targetVelocityX = 0;
    if (Math.abs(this.stickX) > 0.01) {
      targetVelocityX = this.stickX * this.MAX_HORIZONTAL_SPEED;
    } else if (this.cursors.left.isDown) {
      targetVelocityX = -this.MAX_HORIZONTAL_SPEED;
    } else if (this.cursors.right.isDown) {
      targetVelocityX = this.MAX_HORIZONTAL_SPEED;
    }

    const currentVel = this.player.body!.velocity.x;
    const impulseBoost = Phaser.Math.Clamp(Math.abs(this.pendingImpulseX), 0, 1);
    const totalAccel = this.BASE_ACCEL + impulseBoost * this.IMPULSE_ACCEL;
    const velocityDelta = targetVelocityX - currentVel;
    const maxVelocityChange = totalAccel * deltaSec;
    const appliedChange = Phaser.Math.Clamp(velocityDelta, -maxVelocityChange, maxVelocityChange);
    this.player.setVelocityX(currentVel + appliedChange);

    if ((this.jumpPressed || this.cursors.up.isDown || this.cursors.space?.isDown) && onGround) {
      this.player.setVelocityY(-400);
    }

    this.jumpPressed = false;

    const decay = this.IMPULSE_DECAY * deltaSec;
    if (this.pendingImpulseX > 0) {
      this.pendingImpulseX = Math.max(0, this.pendingImpulseX - decay);
    } else {
      this.pendingImpulseX = Math.min(0, this.pendingImpulseX + decay);
    }

    this.updateMovingGaps(deltaSec);
    this.updateLevelProgress();
    this.updateDebugText();

  }

  private createLevelLayout() {
    const width = this.scale.width;
    const startY = 140;
    const spacing = 95;
    for (let i = 0; i < this.levelCount; i += 1) {
      const y = startY + i * spacing;
      const gapWidth = Phaser.Math.Clamp(this.gapWidthBase - i * 18, 70, this.gapWidthBase);
      const halfGap = gapWidth / 2;
      const minCenter = halfGap + 24;
      const maxCenter = width - halfGap - 24;
      const gapCenter = Phaser.Math.Between(minCenter, maxCenter);
      const { left, right } = this.createLevelSegments(y, gapCenter, gapWidth);
      this.levels.push({
        y,
        gapWidth,
        gapCenter,
        speed: this.gapSpeedBase + i * 35,
        direction: i % 2 === 0 ? 1 : -1,
        left,
        right,
      });
    }
  }

  private createLevelSegments(y: number, gapCenter: number, gapWidth: number) {
    const width = this.scale.width;
    const halfGap = gapWidth / 2;
    const leftWidth = Math.max(0, gapCenter - halfGap);
    const rightX = gapCenter + halfGap;
    const rightWidth = Math.max(0, width - rightX);
    const left = this.add.rectangle(0, y, Math.max(leftWidth, 2), this.platformThickness, 0x8b4513).setOrigin(0, 0.5);
    const right = this.add.rectangle(rightX, y, Math.max(rightWidth, 2), this.platformThickness, 0x8b4513).setOrigin(0, 0.5);
    this.physics.add.existing(left, true);
    this.physics.add.existing(right, true);
    this.platformSegments.add(left);
    this.platformSegments.add(right);
    this.positionPlatformSegment(left, 0, y, leftWidth);
    this.positionPlatformSegment(right, rightX, y, rightWidth);
    return { left, right };
  }

  private positionPlatformSegment(rect: Phaser.GameObjects.Rectangle, x: number, y: number, width: number) {
    const safeWidth = Math.max(width, 2);
    rect.setPosition(x, y);
    rect.setDisplaySize(safeWidth, this.platformThickness);
    rect.setVisible(width > 2);
    const body = rect.body as Phaser.Physics.Arcade.StaticBody | undefined;
    if (body) {
      body.setSize(safeWidth, this.platformThickness);
      body.setOffset(0, -this.platformThickness / 2);
      body.updateFromGameObject();
    }
  }

  private updateMovingGaps(deltaSec: number) {
    const width = this.scale.width;
    const buffer = 24;
    this.levels.forEach((level) => {
      const halfGap = level.gapWidth / 2;
      level.gapCenter += level.speed * level.direction * deltaSec;
      const minCenter = halfGap + buffer;
      const maxCenter = width - halfGap - buffer;
      if (level.gapCenter <= minCenter) {
        level.gapCenter = minCenter;
        level.direction = 1;
      } else if (level.gapCenter >= maxCenter) {
        level.gapCenter = maxCenter;
        level.direction = -1;
      }
      this.positionPlatformSegment(level.left, 0, level.y, level.gapCenter - halfGap);
      this.positionPlatformSegment(level.right, level.gapCenter + halfGap, level.y, width - (level.gapCenter + halfGap));
    });
  }

  private updateLevelProgress() {
    const touched = this.levels.reduce((max, level, index) => {
      if (this.player.y >= level.y - this.platformThickness) {
        return Math.max(max, index);
      }
      return max;
    }, -1);
    if (touched > this.lastLevelTouched) {
      this.lastLevelTouched = touched;
      this.levelsDropped = Math.max(0, touched + 1);
      this.progressText.setText(`Levels dropped: ${this.levelsDropped}/${this.levelCount}`);
      if (touched === this.levelCount - 1) {
        this.finalMessage.setText('Final gap below — drop through it!');
      }
    }
    const bottomLevelY = this.levels[this.levels.length - 1]?.y;
    if (!this.goalReached && bottomLevelY !== undefined && this.player.y > bottomLevelY + 60) {
      this.goalReached = true;
      this.finalMessage.setText('Goal reached! ZX Jumping Jack down!');
      this.finalMessage.setStyle({ backgroundColor: '#00a000', color: '#fff' });
    }
  }

  private updateDebugText() {
    const nextIndex = Math.min(this.levels.length - 1, Math.max(0, this.lastLevelTouched + 1));
    const nextGap = this.levels[nextIndex];
    const gapCenterText = nextGap ? Math.round(nextGap.gapCenter).toString() : '—';
      const gapWidthText = nextGap ? Math.round(nextGap.gapWidth).toString() : '—';
      // include lastMove* fields so TS knows they are used for debugging
      const moveInfo = `Impulse: ${this.lastMoveImpulseStrength.toFixed(2)} Beta: ${Math.round(this.lastMoveBeta)} Gamma: ${Math.round(this.lastMoveGamma)}`;
      const fmt = (v: number) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '0.00');
      this.debugText.setText(
        `Stick X: ${fmt(this.stickX)}\n` +
          `Stick Y: ${fmt(this.stickY)}\n` +
          `Levels dropped: ${this.levelsDropped}/${this.levelCount}\n` +
          `Next gap center: ${gapCenterText}\n` +
          `Gap width: ${gapWidthText}\n` +
          `${moveInfo}\n` +
          `Gamma axis: ${this.gammaEnabled ? 'Enabled' : 'Disabled'}\n` +
          `Goal: ${this.goalReached ? 'Achieved' : 'Pursuing'}`
      );
  }

  private updateStatus() {
    const status = this.controllerConnected ? '🟢 Connected' : '🔴 Disconnected';
    this.statusText.setText(`Room: ${this.room}\nController: ${status}`);
  }

  shutdown() {
    // Cleanup QR code
    if (this.qrCode) {
      this.qrCode.destroy();
    }
  }
}
