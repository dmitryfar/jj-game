import Phaser from 'phaser';
import { GameSocket } from './socket';
import { QRCodeDisplay } from './qrcode';
import { RemoteGamepadManager } from './remoteGamepad';

export class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private socket!: GameSocket;
  private room: string;

  // Controller input state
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

  // UI
  private statusText!: Phaser.GameObjects.Text;
  private debugText!: Phaser.GameObjects.Text;
  private controllerConnected = false;
  private qrCode?: QRCodeDisplay;
  private readonly remoteJumpButton = 0;
  private remoteGamepad?: RemoteGamepadManager;

  constructor() {
    super({ key: 'GameScene' });
    this.room = this.getRoomFromURL();
  }

  private getRoomFromURL(): string {
    const params = new URLSearchParams(window.location.search);
    return params.get('room') || Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  private getControllerURL(): string {
    // Check if CLOUDFLARE_TUNNEL_URL is set in environment
    const tunnelUrl = import.meta.env.VITE_CONTROLLER_URL;
    const wsPort = import.meta.env.VITE_WS_PORT || '3001';
    
    if (tunnelUrl) {
      // Use provided tunnel URL
      return `${tunnelUrl}?room=${this.room}`;
    }
    
    // Check if we're on https (likely using tunnel)
    if (window.location.protocol === 'https:') {
      // Try to construct controller URL from current host
      const host = window.location.hostname;
      if (host.includes('trycloudflare.com')) {
        // We're on Cloudflare tunnel, but we need the controller tunnel URL
        // This should be set via environment variable
        console.warn('[Game] Running on Cloudflare but no VITE_CONTROLLER_URL set');
        return `${window.location.origin.replace(':3003', ':'+wsPort)}?room=${this.room}`;
      } else if (host.includes('serveousercontent.com')) {
        // We're on Serveo tunnel, but we need the controller tunnel URL
        console.warn('[Game] Running on Cloudflare but no VITE_CONTROLLER_URL set');
        return `${window.location.origin.replace(':3003', ':'+wsPort)}/controller?room=${this.room}`;
      }
      // HTTPS on local network (mkcert)
      return `${window.location.protocol}//${window.location.hostname}:3003?room=${this.room}`;
    }
    
    // Fallback to HTTP (development)
    return `http://${window.location.hostname}:3003?room=${this.room}`;
  }

  create() {
    // Background
    this.cameras.main.setBackgroundColor('#87CEEB');

    // Platforms
    this.platforms = this.physics.add.staticGroup();

    // Ground
    const ground = this.add.rectangle(400, 568, 800, 64, 0x6b8e23);
    this.platforms.add(ground);

    // Platform 1
    const platform1 = this.add.rectangle(600, 400, 200, 32, 0x8b4513);
    this.platforms.add(platform1);

    // Platform 2
    const platform2 = this.add.rectangle(200, 300, 200, 32, 0x8b4513);
    this.platforms.add(platform2);

    // Player
    this.player = this.physics.add.sprite(100, 450, '');
    this.player.setDisplaySize(32, 48);
    this.player.setTint(0xff0000);
    this.player.setBounce(0.1);
    this.player.setCollideWorldBounds(true);

    // Physics
    this.physics.add.collider(this.player, this.platforms);

    // Keyboard fallback
    this.cursors = this.input.keyboard!.createCursorKeys();

    // UI
    this.statusText = this.add
      .text(10, 10, `Room: ${this.room}\nController: Waiting...`, {
        fontSize: '18px',
        color: '#000',
        backgroundColor: '#fff',
        padding: { x: 10, y: 10 },
      })
      .setScrollFactor(0)
      .setDepth(100);

    this.debugText = this.add
      .text(10, 100, '', {
        fontSize: '14px',
        color: '#000',
        backgroundColor: '#fff',
        padding: { x: 10, y: 5 },
      })
      .setScrollFactor(0)
      .setDepth(100);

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
        this.remoteGamepad?.pulseButton(this.remoteJumpButton);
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

    this.debugText.setText(
      `Stick X: ${this.stickX.toFixed(2)}\n` +
        `Stick Y: ${this.stickY.toFixed(2)}\n` +
        `Beta raw: ${Math.round(this.lastMoveBeta)}°\n` +
        `Gamma raw: ${Math.round(this.lastMoveGamma)}°\n` +
        `Impulse: ${this.lastMoveImpulseStrength.toFixed(2)}\n` +
        `Gamma axis: ${this.gammaEnabled ? 'Enabled' : 'Disabled'}\n` +
        `Player X: ${Math.round(this.player.x)}\n` +
        `Player Y: ${Math.round(this.player.y)}\n` +
        `On Ground: ${onGround}`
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
