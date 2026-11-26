import { sanitizeSlots } from './inventory';
import type { ItemStack } from './inventory';

export const CHEST_SIZE = 27;
export const MAX_CHESTS = 256;

export type ChestSlots = Array<ItemStack | null>;
export type SerializedChests = Record<string, ChestSlots>;

const KEY_PATTERN = /^-?\d+,-?\d+,-?\d+$/;

export function chestKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

/** 校验并规范化存档中的箱子；非法键/槽位丢弃，空箱不写入。 */
export function sanitizeChests(value: unknown): SerializedChests {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};

  const result: SerializedChests = {};
  let count = 0;
  for (const [key, slots] of Object.entries(value)) {
    if (count >= MAX_CHESTS) break;
    if (!KEY_PATTERN.test(key)) continue;

    const clean = sanitizeSlots(slots, CHEST_SIZE);
    if (!clean.some((slot) => slot !== null)) continue;
    result[key] = clean;
    count += 1;
  }
  return result;
}

/** 按方块坐标维护 27 格箱子内容。 */
export class ChestStore {
  private readonly chests = new Map<string, ChestSlots>();

  get size(): number {
    return this.chests.size;
  }

  getOrCreate(key: string): ChestSlots {
    let slots = this.chests.get(key);
    if (!slots) {
      slots = new Array<ItemStack | null>(CHEST_SIZE).fill(null);
      this.chests.set(key, slots);
    }
    return slots;
  }

  get(key: string): ChestSlots | undefined {
    return this.chests.get(key);
  }

  /** 移除并返回箱子内容；用于破坏箱子时释放物品。 */
  remove(key: string): ChestSlots | null {
    const slots = this.chests.get(key);
    if (!slots) return null;
    this.chests.delete(key);
    return slots;
  }

  serialize(): SerializedChests {
    const result: SerializedChests = {};
    let count = 0;
    for (const [key, slots] of this.chests) {
      if (count >= MAX_CHESTS) break;
      if (!slots.some((slot) => slot !== null)) continue;
      result[key] = slots.map((slot) =>
        slot ? { itemId: slot.itemId, count: slot.count } : null,
      );
      count += 1;
    }
    return result;
  }

  restore(value: unknown): void {
    this.chests.clear();
    for (const [key, slots] of Object.entries(sanitizeChests(value))) {
      this.chests.set(key, slots);
    }
  }
}
