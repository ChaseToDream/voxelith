import { isSolid } from './blocks';
import { MAX_DELTA } from './constants';
import type { Enchantments } from './enchantments';
import { sanitizeItemStack } from './inventory';
import type { ItemStack } from './inventory';
import { getItemDef } from './items';

export const MAX_DROPS = 128;
export const DROP_HALF_SIZE = 0.14;
export const DROP_SIZE = DROP_HALF_SIZE * 2;
export const DROP_PICKUP_DELAY = 0.4;
export const DROP_PICKUP_RADIUS = 0.8;
export const DROP_MAGNET_RADIUS = 2.6;
export const DROP_MAGNET_SPEED = 8;
export const DROP_MERGE_RADIUS = 0.9;
/** 未被拾取的掉落物在 5 分钟后消失。 */
export const DROP_DESPAWN_SECONDS = 300;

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
  /** 存在时长（秒），用于拾取延迟、浮动动画与消失。 */
  age: number;
  /** 动画相位，避免所有掉落同步浮动。 */
  phase: number;
  /** 被玩家吸附后忽略重力与地形碰撞，直飞玩家。 */
  magnetized: boolean;
  durability?: number;
  enchantments?: Enchantments;
  name?: string;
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

/** 拾取带耐久/附魔的堆；返回放不下的数量。 */
export type DropStackCollector = (stack: ItemStack) => number;

/** 背包是否还能放入该物品；用于避免满包时掉落物吸附后悬停。 */
export type DropSpaceCheck = (itemId: number) => boolean;

export interface SerializedDrop {
  itemId: number;
  count: number;
  x: number;
  y: number;
  z: number;
  durability?: number;
  enchantments?: Enchantments;
  name?: string;
}

export interface DropSystemOptions {
  maxDrops?: number;
  pickupRadius?: number;
  pickupDelay?: number;
  mergeRadius?: number;
  magnetRadius?: number;
  magnetSpeed?: number;
}

/** 校验并规范化存档中的掉落物；非法条目直接丢弃。 */
export function sanitizeDrops(value: unknown, maxDrops = MAX_DROPS): SerializedDrop[] {
  if (!Array.isArray(value)) return [];

  const result: SerializedDrop[] = [];
  for (const entry of value) {
    if (result.length >= maxDrops) break;
    if (typeof entry !== 'object' || entry === null) continue;

    const stack = sanitizeItemStack(entry);
    if (!stack) continue;

    const record = entry as Record<string, unknown>;
    const x = record.x;
    const y = record.y;
    const z = record.z;
    if (
      typeof x !== 'number' ||
      typeof y !== 'number' ||
      typeof z !== 'number' ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z)
    ) {
      continue;
    }

    result.push({
      itemId: stack.itemId,
      count: stack.count,
      x,
      y,
      z,
      durability: stack.durability,
      enchantments: stack.enchantments,
      name: stack.name,
    });
  }
  return result;
}

/** 掉落物模型：重力、固体碰撞、同物品合并、磁吸与近距离自动拾取。 */
export class DropSystem {
  readonly drops: Drop[] = [];
  private readonly maxDrops: number;
  private readonly pickupRadius: number;
  private readonly pickupDelay: number;
  private readonly mergeRadius: number;
  private readonly magnetRadius: number;
  private readonly magnetSpeed: number;
  private nextId = 1;

  constructor(options: DropSystemOptions = {}) {
    this.maxDrops = options.maxDrops ?? MAX_DROPS;
    this.pickupRadius = options.pickupRadius ?? DROP_PICKUP_RADIUS;
    this.pickupDelay = options.pickupDelay ?? DROP_PICKUP_DELAY;
    this.mergeRadius = options.mergeRadius ?? DROP_MERGE_RADIUS;
    this.magnetRadius = options.magnetRadius ?? DROP_MAGNET_RADIUS;
    this.magnetSpeed = options.magnetSpeed ?? DROP_MAGNET_SPEED;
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
      magnetized: false,
    };
    this.nextId += 1;
    this.drops.push(drop);
    return drop;
  }

  /** 掉落一个可能带耐久/附魔的堆（死亡掉落、工具拾取）。 */
  spawnStack(
    stack: ItemStack,
    x: number,
    y: number,
    z: number,
    velocity: DropVelocity = { vx: 0, vy: 0, vz: 0 },
  ): Drop | null {
    const clean = sanitizeItemStack(stack);
    if (!clean) return null;
    if (clean.durability === undefined && !clean.enchantments) {
      return this.spawn(clean.itemId, clean.count, x, y, z, velocity);
    }
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;

    if (this.drops.length >= this.maxDrops) this.drops.shift();

    const drop: Drop = {
      id: this.nextId,
      itemId: clean.itemId,
      count: clean.count,
      x,
      y,
      z,
      vx: velocity.vx,
      vy: velocity.vy,
      vz: velocity.vz,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      magnetized: false,
      durability: clean.durability,
      enchantments: clean.enchantments,
      name: clean.name,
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
    canCollect?: DropSpaceCheck,
    collectStack?: DropStackCollector,
  ): number {
    if (!(dt > 0)) return 0;

    const step = Math.min(dt, MAX_DELTA);
    const centerY = player.y + 0.9;
    let picked = 0;

    const take = (drop: Drop, index: number): void => {
      if (drop.durability !== undefined || drop.enchantments || drop.name) {
        if (!collectStack) return;
        const remaining = collectStack({
          itemId: drop.itemId,
          count: drop.count,
          durability: drop.durability,
          enchantments: drop.enchantments,
          name: drop.name,
        });
        if (remaining >= drop.count) {
          drop.magnetized = false;
          return;
        }
        picked += drop.count - remaining;
        drop.count = remaining;
        if (drop.count <= 0) this.drops.splice(index, 1);
        return;
      }

      if (!collect) return;
      const before = drop.count;
      const remaining = Math.max(0, Math.min(before, collect(drop.itemId, before)));
      const taken = before - remaining;
      if (taken <= 0) {
        drop.magnetized = false;
        return;
      }

      drop.count -= taken;
      picked += taken;
      if (drop.count <= 0) this.drops.splice(index, 1);
    };

    for (let index = this.drops.length - 1; index >= 0; index -= 1) {
      const drop = this.drops[index];
      drop.age += step;

      if (!drop.magnetized && drop.age >= DROP_DESPAWN_SECONDS) {
        this.drops.splice(index, 1);
        continue;
      }

      if (!collect || drop.age < this.pickupDelay) {
        drop.magnetized = false;
        this.move(drop, world, step);
        continue;
      }

      if (canCollect && !canCollect(drop.itemId)) {
        drop.magnetized = false;
        this.move(drop, world, step);
        continue;
      }

      const dx = player.x - drop.x;
      const dy = centerY - drop.y;
      const dz = player.z - drop.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (!drop.magnetized && distSq <= this.magnetRadius * this.magnetRadius) {
        drop.magnetized = true;
      }

      if (drop.magnetized) {
        const dist = Math.sqrt(distSq);
        if (dist <= this.pickupRadius) {
          take(drop, index);
          continue;
        }

        const travel = this.magnetSpeed * step;
        const ratio = Math.min(1, travel / dist);
        drop.x += dx * ratio;
        drop.y += dy * ratio;
        drop.z += dz * ratio;

        const ndx = player.x - drop.x;
        const ndy = centerY - drop.y;
        const ndz = player.z - drop.z;
        if (
          ndx * ndx + ndy * ndy + ndz * ndz <=
          this.pickupRadius * this.pickupRadius
        ) {
          take(drop, index);
        }
        continue;
      }

      this.move(drop, world, step);

      const pdx = player.x - drop.x;
      const pdy = centerY - drop.y;
      const pdz = player.z - drop.z;
      if (pdx * pdx + pdy * pdy + pdz * pdz <= this.pickupRadius * this.pickupRadius) {
        take(drop, index);
      }
    }

    return picked;
  }

  /** 导出可写入存档的最小状态；速度/年龄不持久化。 */
  exportDrops(): SerializedDrop[] {
    return this.drops.map((drop) => ({
      itemId: drop.itemId,
      count: drop.count,
      x: drop.x,
      y: drop.y,
      z: drop.z,
      durability: drop.durability,
      enchantments: drop.enchantments,
      name: drop.name,
    }));
  }

  /** 用存档数据重建掉落物；非法条目丢弃，重建后从零开始计时。 */
  restoreDrops(value: unknown): void {
    this.clear();
    for (const saved of sanitizeDrops(value, this.maxDrops)) {
      this.spawnStack(
        {
          itemId: saved.itemId,
          count: saved.count,
          durability: saved.durability,
          enchantments: saved.enchantments,
          name: saved.name,
        },
        saved.x,
        saved.y,
        saved.z,
      );
    }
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
      if (drop.durability !== undefined || drop.enchantments || drop.name) continue;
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
