import { isLiquid, isSolid } from '../core/blocks';
import {
  FLY_SPEED,
  GRAVITY,
  JUMP_SPEED,
  MAX_DELTA,
  MAX_SINK_SPEED,
  PLAYER_EYE_HEIGHT,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  SPRINT_SPEED,
  SWIM_SPEED,
  SWIM_SPRINT_SPEED,
  SWIM_UP_SPEED,
  WALK_SPEED,
  WATER_GRAVITY,
} from '../core/constants';
import type { World } from '../core/world';

export interface InputState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  sprint: boolean;
}

const HALF_WIDTH = PLAYER_WIDTH / 2;
const COLLISION_EPSILON = 1e-4;

export class Player {
  x: number;
  y: number;
  z: number;
  yaw = 0;
  pitch = 0;
  fly = false;
  grounded = false;
  inWater = false;

  private vx = 0;
  private vy = 0;
  private vz = 0;
  private readonly spawnX: number;
  private readonly spawnY: number;
  private readonly spawnZ: number;
  /** 当前腾空阶段的最高点，用于计算摔落距离。 */
  private fallPeakY: number | null = null;
  /** 落地时记录、由主循环消费的摔落距离。 */
  private pendingFallDistance = 0;

  constructor(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.spawnX = x;
    this.spawnY = y;
    this.spawnZ = z;
  }

  get eyeY(): number {
    return this.y + PLAYER_EYE_HEIGHT;
  }

  toggleFly(): void {
    this.fly = !this.fly;
    this.vy = 0;
    this.grounded = false;
  }

  teleport(x: number, y: number, z: number): void {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.grounded = false;
    this.fallPeakY = null;
    this.pendingFallDistance = 0;
  }

  /** 返回出生点并清空移动状态；区块未加载时由调用方稍后再次 resolveSpawn。 */
  respawn(world: World): void {
    this.teleport(this.spawnX, this.spawnY, this.spawnZ);
    this.resolveSpawn(world);
  }

  /** 区块就绪后把玩家推出固体方块（例如出生在树里）。 */
  resolveSpawn(world: World): void {
    for (let i = 0; i < 64 && this.collidesAt(world, this.x, this.y, this.z); i += 1) {
      this.y += 1;
    }
    this.vy = 0;
    this.grounded = false;
    this.fallPeakY = null;
    this.pendingFallDistance = 0;
  }

  /** 取出上次落地产生的摔落距离，并清空记录。 */
  consumeFallDistance(): number {
    const distance = this.pendingFallDistance;
    this.pendingFallDistance = 0;
    return distance;
  }

  /** 头部（眼睛所在方块）是否浸入液体。 */
  isHeadInWater(world: World): boolean {
    return isLiquid(
      world.getBlock(Math.floor(this.x), Math.floor(this.eyeY), Math.floor(this.z)),
    );
  }

  intersectsBlock(blockX: number, blockY: number, blockZ: number): boolean {
    return (
      blockX + 1 > this.x - HALF_WIDTH &&
      blockX < this.x + HALF_WIDTH &&
      blockY + 1 > this.y &&
      blockY < this.y + PLAYER_HEIGHT &&
      blockZ + 1 > this.z - HALF_WIDTH &&
      blockZ < this.z + HALF_WIDTH
    );
  }

  update(
    dt: number,
    input: InputState,
    world: World,
    allowSprint = true,
    speedScale = 1,
  ): void {
    const step = Math.min(dt, MAX_DELTA);
    if (step <= 0) return;

    this.inWater = !this.fly && this.isInWater(world);
    const sprint = input.sprint && allowSprint;

    const forward = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    let wishX = forward * -Math.sin(this.yaw) + strafe * Math.cos(this.yaw);
    let wishZ = forward * -Math.cos(this.yaw) + strafe * -Math.sin(this.yaw);
    const wishLength = Math.hypot(wishX, wishZ);
    if (wishLength > 1) {
      wishX /= wishLength;
      wishZ /= wishLength;
    }

    let speed = WALK_SPEED;
    if (this.fly) speed = FLY_SPEED;
    else if (this.inWater) speed = sprint ? SWIM_SPRINT_SPEED : SWIM_SPEED;
    else if (sprint) speed = SPRINT_SPEED;
    speed *= Math.max(0.1, speedScale);

    this.vx = wishX * speed;
    this.vz = wishZ * speed;

    if (this.fly) {
      const vertical = (input.jump ? 1 : 0) - (input.sprint ? 1 : 0);
      this.vy = vertical * FLY_SPEED;
    } else if (this.inWater) {
      if (input.jump) {
        this.vy = SWIM_UP_SPEED;
      } else {
        this.vy -= WATER_GRAVITY * step;
        if (this.vy < -MAX_SINK_SPEED) this.vy = -MAX_SINK_SPEED;
      }
    } else {
      this.vy -= GRAVITY * step;
      if (input.jump && this.grounded) {
        this.vy = JUMP_SPEED;
        this.grounded = false;
      }
    }

    this.moveAxis(world, 'x', this.vx * step);
    this.moveAxis(world, 'z', this.vz * step);
    this.moveAxis(world, 'y', this.vy * step);

    if (this.fly) {
      this.grounded = false;
    } else {
      this.grounded = this.collidesAt(world, this.x, this.y - 0.05, this.z);
      if (this.grounded && this.vy < 0) this.vy = 0;
    }

    this.updateFallTracking();

    if (this.y < -16) {
      this.x = this.spawnX;
      this.y = this.spawnY;
      this.z = this.spawnZ;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.fallPeakY = null;
      this.pendingFallDistance = 0;
    }
  }

  private updateFallTracking(): void {
    if (this.fly || this.inWater) {
      this.fallPeakY = null;
      return;
    }

    if (this.grounded) {
      if (this.fallPeakY !== null) {
        this.pendingFallDistance = Math.max(
          this.pendingFallDistance,
          this.fallPeakY - this.y,
        );
        this.fallPeakY = null;
      }
      return;
    }

    this.fallPeakY = this.fallPeakY === null ? this.y : Math.max(this.fallPeakY, this.y);
  }

  private isInWater(world: World): boolean {
    const blockX = Math.floor(this.x);
    const blockZ = Math.floor(this.z);
    const feetY = Math.floor(this.y + 0.1);
    const torsoY = Math.floor(this.y + 1);

    return (
      isLiquid(world.getBlock(blockX, feetY, blockZ)) ||
      isLiquid(world.getBlock(blockX, torsoY, blockZ))
    );
  }

  private moveAxis(world: World, axis: 'x' | 'y' | 'z', delta: number): void {
    if (delta === 0) return;

    const oldX = this.x;
    const oldY = this.y;
    const oldZ = this.z;

    if (axis === 'x') this.x += delta;
    else if (axis === 'y') this.y += delta;
    else this.z += delta;

    if (!this.collidesAt(world, this.x, this.y, this.z)) return;

    this.x = oldX;
    this.y = oldY;
    this.z = oldZ;

    if (axis === 'x') this.vx = 0;
    else if (axis === 'y') {
      if (delta < 0) this.grounded = true;
      this.vy = 0;
    } else this.vz = 0;
  }

  private collidesAt(world: World, x: number, y: number, z: number): boolean {
    const minX = Math.floor(x - HALF_WIDTH + COLLISION_EPSILON);
    const maxX = Math.floor(x + HALF_WIDTH - COLLISION_EPSILON);
    const minY = Math.floor(y + COLLISION_EPSILON);
    const maxY = Math.floor(y + PLAYER_HEIGHT - COLLISION_EPSILON);
    const minZ = Math.floor(z - HALF_WIDTH + COLLISION_EPSILON);
    const maxZ = Math.floor(z + HALF_WIDTH - COLLISION_EPSILON);

    for (let blockY = minY; blockY <= maxY; blockY += 1) {
      for (let blockZ = minZ; blockZ <= maxZ; blockZ += 1) {
        for (let blockX = minX; blockX <= maxX; blockX += 1) {
          if (isSolid(world.getBlock(blockX, blockY, blockZ))) return true;
        }
      }
    }
    return false;
  }
}
