import { clamp } from '../core/noise';
import type { InputState, Player } from './player';

const LOOK_SENSITIVITY = 0.0022;
const MAX_PITCH = Math.PI / 2 - 0.02;

export interface PlayerControlsOptions {
  onStart?: () => void;
  onLockChange?: (locked: boolean) => void;
}

/** 桌面输入：PointerLock 视角 + WASD/空格/Shift/F。 */
export class PlayerControls {
  readonly input: InputState = {
    forward: false,
    back: false,
    left: false,
    right: false,
    jump: false,
    sprint: false,
  };

  private readonly keys = new Set<string>();
  private started = false;
  private locked = false;

  get isStarted(): boolean {
    return this.started;
  }

  get isLocked(): boolean {
    return this.locked;
  }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly player: Player,
    private readonly options: PlayerControlsOptions = {},
  ) {
    canvas.addEventListener('click', this.handleClick);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private readonly handleClick = (): void => {
    if (!this.started) {
      this.started = true;
      this.options.onStart?.();
    }

    if (document.pointerLockElement === this.canvas) return;

    try {
      const result = this.canvas.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // 指针锁不可用时仍保留键盘移动。
    }
  };

  private readonly handlePointerLockChange = (): void => {
    this.locked = document.pointerLockElement === this.canvas;
    this.options.onLockChange?.(this.locked);
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (!this.locked) return;
    this.player.yaw -= event.movementX * LOOK_SENSITIVITY;
    this.player.pitch = clamp(
      this.player.pitch - event.movementY * LOOK_SENSITIVITY,
      -MAX_PITCH,
      MAX_PITCH,
    );
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.code === 'Space') event.preventDefault();
    if (event.code === 'KeyF' && !event.repeat) this.player.toggleFly();

    this.keys.add(event.code);
    this.syncInput();
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
    this.syncInput();
  };

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.syncInput();
  };

  private syncInput(): void {
    const keys = this.keys;
    this.input.forward = keys.has('KeyW');
    this.input.back = keys.has('KeyS');
    this.input.left = keys.has('KeyA');
    this.input.right = keys.has('KeyD');
    this.input.jump = keys.has('Space');
    this.input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }
}
