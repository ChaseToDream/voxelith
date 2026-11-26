import { isSolid } from './blocks';
import { MAX_DELTA } from './constants';
import { getItemDef } from './items';

export const MAX_DROPS = 128;
export const DROP_HALF_SIZE = 0.14;
export const DROP_SIZE = DROP_HALF_SIZE * 2;
export const DROP_PICKUP_DELAY = 0.4;
export const DROP_PICKUP_RADIUS = 1.6;
export const DROP_MERGE_RADIUS = 0.9;

const GRAVITY = 22;
const MAX_FALL_SPEED = 18;
const GROUND_FRICTION = 10;
const COLLISION_EPSILON = 1e-4;

export interface Drop {
  id: number;
  itemId: number;
  count: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** 存在时长（秒），用于拾取延迟与浮动动画。 */
  age: number;
  /** 动画相位，避免所有掉落同步浮动。 */
  phase: number;
}

export interface DropVelocity {
  vx: number;
  vy: number;
  vz: number;
}

export interface DropWorld {
  getBlock(x: number, y: number, z: number): number;
}

export interface DropPlayer {
  x: number;
  y: number;
  z: number;
}

/** 把物品放入背包，返回放不下的剩余数量。 */
export type DropCollector = (itemId: number, count: number) => number;

export interface DropSystemOptions {
  maxDrops?: number;
  pickupRadius?: number;
  pickupDelay?: number;
  mergeRadius?: number;
}

/** 掉落物模型：重力、固体碰撞、同物品合并、近距离自动拾取。 */
export class DropSystem {
  readonly drops: Drop[] = [];
  private readonly maxDrops: number;
  private readonly pickupRadius: number;
  private readonly pickupDelay: number;
  private readonly mergeRadius: number;
  private nextId = 1;

  constructor(options: DropSystemOptions = {}) {
    this.maxDrops = options.maxDrops ?? MAX_DROPS;
    this.pickupRadius = options.pickupRadius ?? DROP_PICKUP_RADIUS;
    this.pickupDelay = options.pickupDelay ?? DROP_PICKUP_DELAY;
    this.mergeRadius = options.mergeRadius ?? DROP_MERGE_RADIUS;
  }

  spawn(
    itemId: number,
    count: number,
    x: number,
    y: number,
    z: number,
    velocity: DropVelocity = { vx: 0, vy: 0, vz: 0 },
  ): Drop | null {
    const def = getItemDef(itemId);
    if (!def || !Number.isFinite(count)) return null;

    const amount = Math.min(Math.trunc(count), def.maxStack);
    if (amount <= 0) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;

    const merged = this.findMergeTarget(itemId, amount, x, y, z);
    if (merged) {
      merged.count += amount;
      return merged;
    }

    if (this.drops.length >= this.maxDrops) this.drops.shift();

    const drop: Drop = {
      id: this.nextId,
      itemId,
      count: amount,
      x,
      y,
      z,
      vx: velocity.vx,
      vy: velocity.vy,
      vz: velocity.vz,
      age: 0,
      phase: Math.random() * Math.PI * 2,
    };
    this.nextId += 1;
    this.drops.push(drop);
    return drop;
  }

  /** 破坏方块时调用：方块 ID 即物品 ID，水/基岩等无物品定义时返回 null。 */
  spawnFromBlock(blockId: number, x: number, y: number, z: number): Drop | null {
    return this.spawn(blockId, 1, x + 0.5, y + 0.5, z + 0.5, {
      vx: (Math.random() - 0.5) * 1.2,
      vy: 2.6,
      vz: (Math.random() - 0.5) * 1.2,
    });
  }

  update(
    dt: number,
    world: DropWorld,
    player: DropPlayer,
    collect?: DropCollector,
  ): number {
    if (!(dt > 0)) return 0;

    const step = Math.min(dt, MAX_DELTA);
    const centerY = player.y + 0.9;
    let picked = 0;

    for (let index = this.drops.length - 1; index >= 0; index -= 1) {
      const drop = this.drops[index];
      drop.age += step;
      this.move(drop, world, step);

      if (!collect || drop.age < this.pickupDelay) continue;

      const dx = drop.x - player.x;
      const dy = drop.y - centerY;
      const dz = drop.z - player.z;
      if (dx * dx + dy * dy + dz * dz > this.pickupRadius * this.pickupRadius) continue;

      const before = drop.count;
      const remaining = Math.max(0, Math.min(before, collect(drop.itemId, before)));
      const taken = before - remaining;
      if (taken <= 0) continue;

      drop.count -= taken;
      picked += taken;
      if (drop.count <= 0) this.drops.splice(index, 1);
    }

    return picked;
  }

  clear(): void {
    this.drops.length = 0;
  }

  private findMergeTarget(
    itemId: number,
    amount: number,
    x: number,
    y: number,
    z: number,
  ): Drop | null {
    const def = getItemDef(itemId);
    if (!def) return null;

    const radiusSq = this.mergeRadius * this.mergeRadius;
    for (const drop of this.drops) {
      if (drop.itemId !== itemId) continue;
      if (drop.count + amount > def.maxStack) continue;
      const dx = drop.x - x;
      const dy = drop.y - y;
      const dz = drop.z - z;
      if (dx * dx + dy * dy + dz * dz > radiusSq) continue;
      return drop;
    }
    return null;
  }

  private move(drop: Drop, world: DropWorld, step: number): void {
    drop.vy -= GRAVITY * step;
    if (drop.vy < -MAX_FALL_SPEED) drop.vy = -MAX_FALL_SPEED;

    drop.x += drop.vx * step;
    if (this.collides(world, drop.x, drop.y, drop.z)) {
      drop.x -= drop.vx * step;
      drop.vx = 0;
    }

    drop.z += drop.vz * step;
    if (this.collides(world, drop.x, drop.y, drop.z)) {
      drop.z -= drop.vz * step;
      drop.vz = 0;
    }

    drop.y += drop.vy * step;
    if (this.collides(world, drop.x, drop.y, drop.z)) {
      drop.y -= drop.vy * step;
      if (drop.vy < 0) {
        drop.vy = 0;
        const friction = Math.exp(-GROUND_FRICTION * step);
        drop.vx *= friction;
        drop.vz *= friction;
      } else {
        drop.vy = 0;
      }
    }
  }

  private collides(world: DropWorld, x: number, y: number, z: number): boolean {
    const minX = Math.floor(x - DROP_HALF_SIZE + COLLISION_EPSILON);
    const maxX = Math.floor(x + DROP_HALF_SIZE - COLLISION_EPSILON);
    const minY = Math.floor(y - DROP_HALF_SIZE + COLLISION_EPSILON);
    const maxY = Math.floor(y + DROP_HALF_SIZE - COLLISION_EPSILON);
    const minZ = Math.floor(z - DROP_HALF_SIZE + COLLISION_EPSILON);
    const maxZ = Math.floor(z + DROP_HALF_SIZE - COLLISION_EPSILON);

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
