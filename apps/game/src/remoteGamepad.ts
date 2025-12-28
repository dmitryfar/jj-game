import type { Scene } from 'phaser';

type MutableGamepadButton = {
  pressed: boolean;
  touched: boolean;
  value: number;
};

interface RemoteGamepadOptions {
  id?: string;
  buttonCount?: number;
  axisCount?: number;
  mapping?: any;
}

interface RemotePadState {
  id: string;
  index: number;
  connected: boolean;
  timestamp: number;
  mapping: any;
  buttons: MutableGamepadButton[];
  axes: number[];
  vibrationActuator: any | null;
}

export class RemoteGamepadManager {
  private static patched = false;
  private static originalGetGamepads: any = null;
  private static readonly instances: RemoteGamepadManager[] = [];

  private readonly padState: RemotePadState;
  private readonly releaseTimers = new Map<number, any>();
  private connected = false;
  private allocatedIndex: number | null = null;

  constructor(private scene: Scene, options: RemoteGamepadOptions = {}) {
    this.padState = {
      id: options.id ?? 'Remote Controller',
      index: -1,
      connected: false,
      timestamp: Date.now(),
      mapping: options.mapping ?? 'standard',
      axes: new Array(options.axisCount ?? 4).fill(0),
      buttons: Array.from({ length: options.buttonCount ?? 16 }).map(() =>
        RemoteGamepadManager.createButtonState()
      ),
      vibrationActuator: null,
    };

    RemoteGamepadManager.instances.push(this);
    RemoteGamepadManager.ensurePatched();

    this.scene.events.once('shutdown', this.disconnect, this);
    this.scene.events.once('destroy', this.destroy, this);
  }

  isConnected(): boolean {
    return this.connected;
  }

  connect() {
    if (this.connected) {
      return;
    }

    const index = this.allocateIndex();
    if (index === null) {
      return;
    }

    this.allocatedIndex = index;
    this.padState.index = index;
    this.connected = true;
    this.padState.connected = true;
    this.bumpTimestamp();

    this.dispatchEvent('gamepadconnected');
  }

  disconnect() {
    if (!this.connected) {
      return;
    }

    this.connected = false;
    this.padState.connected = false;
    this.bumpTimestamp();

    this.releaseTimers.forEach((timer) => clearTimeout(timer));
    this.releaseTimers.clear();

    this.dispatchEvent('gamepaddisconnected');
  }

  setAxis(axisIndex: number, value: number) {
    if (!this.connected) {
      return;
    }

    this.ensureAxisCapacity(axisIndex);
    this.padState.axes[axisIndex] = Math.max(-1, Math.min(1, value));
    this.bumpTimestamp();
  }

  setButton(buttonIndex: number, pressed: boolean, value: number = pressed ? 1 : 0) {
    if (!this.connected) {
      return;
    }

    this.ensureButtonCapacity(buttonIndex);
    // Defensive: if the button entry is unexpectedly missing, create it
    if (!this.padState.buttons[buttonIndex]) {
      this.padState.buttons[buttonIndex] = RemoteGamepadManager.createButtonState();
    }
    const button: MutableGamepadButton = this.padState.buttons[buttonIndex];
    button.pressed = pressed;
    button.value = Math.max(0, Math.min(1, value));
    button.touched = pressed;
    this.bumpTimestamp();

    if (!pressed) {
      const timer = this.releaseTimers.get(buttonIndex);
      if (timer) {
        clearTimeout(timer);
        this.releaseTimers.delete(buttonIndex);
      }
    }
  }

  pulseButton(buttonIndex: number, duration = 120, value = 1) {
    this.setButton(buttonIndex, true, value);

    if (duration <= 0) {
      return;
    }

    const existing = this.releaseTimers.get(buttonIndex);
    if (existing) {
      clearTimeout(existing);
    }

    const timer = window.setTimeout(() => {
      this.releaseTimers.delete(buttonIndex);
      this.setButton(buttonIndex, false, 0);
    }, duration);

    this.releaseTimers.set(buttonIndex, timer);
  }

  private allocateIndex(): number | null {
    const occupied = new Set<number>();
    const currentNative: any = RemoteGamepadManager.originalGetGamepads?.() ?? null;

    if (currentNative) {
      Array.from(currentNative as any[]).forEach((pad: any, index: number) => {
        if (pad && pad.connected !== false) {
          occupied.add(index);
        }
      });
    }

    RemoteGamepadManager.instances.forEach((instance) => {
      if (instance === this || !instance.connected || instance.allocatedIndex === null) {
        return;
      }
      occupied.add(instance.allocatedIndex);
    });

    if (this.allocatedIndex !== null && !occupied.has(this.allocatedIndex)) {
      return this.allocatedIndex;
    }

    for (let i = 0; i < 4; i++) {
      if (!occupied.has(i)) {
        return i;
      }
    }

    let fallback = 0;
    while (occupied.has(fallback)) {
      fallback += 1;
    }

    return fallback;
  }

  private ensureAxisCapacity(axisIndex: number) {
    while (this.padState.axes.length <= axisIndex) {
      this.padState.axes.push(0);
    }
  }

  private ensureButtonCapacity(buttonIndex: number) {
    while (this.padState.buttons.length <= buttonIndex) {
      this.padState.buttons.push(RemoteGamepadManager.createButtonState());
    }
  }

  private bumpTimestamp() {
    this.padState.timestamp = Date.now();
  }

  private dispatchEvent(type: 'gamepadconnected' | 'gamepaddisconnected') {
    if (typeof window === 'undefined') {
      return;
    }

    const payload = { gamepad: this.padState as any };
    let event: Event;

    const Win: any = window as any;
    if (Win && typeof Win.GamepadEvent === 'function') {
      try {
        // Some environments have a different constructor signature; try it and fallback
        event = new Win.GamepadEvent(type, { gamepad: payload.gamepad });
      } catch (err) {
        event = new Event(type);
        (event as any).gamepad = payload.gamepad;
      }
    } else {
      event = new Event(type);
      (event as any).gamepad = payload.gamepad;
    }

    window.dispatchEvent(event);
  }

  private destroy() {
    this.disconnect();
    const index = RemoteGamepadManager.instances.indexOf(this);
    if (index >= 0) {
      RemoteGamepadManager.instances.splice(index, 1);
    }
  }

  private static createButtonState(): MutableGamepadButton {
    return { pressed: false, touched: false, value: 0 };
  }

  private static ensurePatched() {
    if (this.patched) {
      return;
    }

    this.patched = true;

    if (typeof navigator === 'undefined') {
      return;
    }

    try {
      this.originalGetGamepads = (navigator.getGamepads && navigator.getGamepads.bind(navigator)) || null;
    } catch (err) {
      this.originalGetGamepads = null;
    }

    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore - we intentionally patch this method to expose virtual pads
    navigator.getGamepads = () => {
      const nativePads = typeof this.originalGetGamepads === 'function' ? this.originalGetGamepads() : null;
      const list: any[] = nativePads ? Array.from(nativePads as any) : [];

      let requiredLength = list.length;
      this.instances.forEach((instance) => {
        if (!instance.connected || instance.allocatedIndex === null) {
          return;
        }
        requiredLength = Math.max(requiredLength, instance.allocatedIndex + 1);
      });

      if (requiredLength > list.length) {
        list.length = requiredLength;
      }

      this.instances.forEach((instance) => {
        if (!instance.connected || instance.allocatedIndex === null) {
          return;
        }
        list[instance.allocatedIndex] = instance.padState as unknown as Gamepad;
      });

      return list as Gamepad[];
    };
  }
}
