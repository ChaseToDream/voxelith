import type { ItemStack } from './inventory';
import { createItemStack, sanitizeItemStack } from './inventory';
import { fuelSeconds, getSmeltingRecipe } from './recipes';

export const FURNACE_COOK_SECONDS = 8;
export const MAX_FURNACES = 256;

export interface FurnaceState {
  input: ItemStack | null;
  fuel: ItemStack | null;
  output: ItemStack | null;
  /** 当前燃料剩余燃烧秒数。 */
  burnTime: number;
  /** 当前燃料总燃烧秒数，用于 UI 火焰比例。 */
  burnTotal: number;
  cookTime: number;
}

export type SerializedFurnace = {
  input: ItemStack | null;
  fuel: ItemStack | null;
  output: ItemStack | null;
  burnTime: number;
  burnTotal: number;
  cookTime: number;
};

export type SerializedFurnaces = Record<string, SerializedFurnace>;

export function furnaceKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function createState(): FurnaceState {
  return {
    input: null,
    fuel: null,
    output: null,
    burnTime: 0,
    burnTotal: 0,
    cookTime: 0,
  };
}

function sanitizeState(value: unknown): FurnaceState | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const state: FurnaceState = {
    input: sanitizeItemStack(record.input),
    fuel: sanitizeItemStack(record.fuel),
    output: sanitizeItemStack(record.output),
    burnTime: Number.isFinite(record.burnTime) ? Math.max(0, Number(record.burnTime)) : 0,
    burnTotal: Number.isFinite(record.burnTotal) ? Math.max(0, Number(record.burnTotal)) : 0,
    cookTime: Number.isFinite(record.cookTime) ? Math.max(0, Number(record.cookTime)) : 0,
  };
  if (!state.input && !state.fuel && !state.output && state.burnTime <= 0) return null;
  return state;
}

/** 按坐标维护熔炉状态；与箱子一样写入 SaveV2。 */
export class FurnaceStore {
  private readonly furnaces = new Map<string, FurnaceState>();

  get size(): number {
    return this.furnaces.size;
  }

  getOrCreate(key: string): FurnaceState {
    let state = this.furnaces.get(key);
    if (!state) {
      state = createState();
      this.furnaces.set(key, state);
    }
    return state;
  }

  get(key: string): FurnaceState | undefined {
    return this.furnaces.get(key);
  }

  /** 破坏方块时取出内容并从存储中删除。 */
  remove(key: string): FurnaceState | null {
    const state = this.furnaces.get(key);
    if (!state) return null;
    this.furnaces.delete(key);
    return state;
  }

  /** 每帧推进所有熔炉；返回本次产出的经验总量。 */
  tick(dt: number): number {
    if (!(dt > 0)) return 0;
    let xp = 0;

    for (const state of this.furnaces.values()) {
      xp += this.tickOne(state, dt);
    }
    return xp;
  }

  private tickOne(state: FurnaceState, dt: number): number {
    const recipe = state.input ? getSmeltingRecipe(state.input.itemId) : null;
    const canOutput = recipe
      ? this.canAcceptOutput(state, recipe.output, recipe.count)
      : false;

    if (!recipe || !canOutput) {
      state.cookTime = 0;
      state.burnTime = Math.max(0, state.burnTime - dt);
      return 0;
    }

    if (state.burnTime <= 0) {
      if (!state.fuel) return 0;
      const seconds = fuelSeconds(state.fuel.itemId);
      if (seconds <= 0) return 0;
      state.fuel.count -= 1;
      if (state.fuel.count <= 0) state.fuel = null;
      state.burnTotal = seconds;
      state.burnTime = seconds;
    }

    state.burnTime = Math.max(0, state.burnTime - dt);
    state.cookTime += dt;
    if (state.cookTime < FURNACE_COOK_SECONDS) return 0;

    state.cookTime = 0;
    if (!state.input) return 0;
    state.input.count -= 1;
    if (state.input.count <= 0) state.input = null;
    this.addOutput(state, recipe.output, recipe.count);
    return 1;
  }

  private canAcceptOutput(state: FurnaceState, itemId: number, count: number): boolean {
    if (!state.output) return true;
    if (state.output.itemId !== itemId) return false;
    const stack = createItemStack(itemId, 1);
    if (!stack) return false;
    return state.output.count + count <= 64;
  }

  private addOutput(state: FurnaceState, itemId: number, count: number): void {
    if (state.output && state.output.itemId === itemId) {
      state.output.count += count;
      return;
    }
    state.output = createItemStack(itemId, count);
  }

  serialize(): SerializedFurnaces {
    const result: SerializedFurnaces = {};
    let count = 0;
    for (const [key, state] of this.furnaces) {
      if (count >= MAX_FURNACES) break;
      const serialized = sanitizeState(state);
      if (!serialized) continue;
      result[key] = {
        input: serialized.input,
        fuel: serialized.fuel,
        output: serialized.output,
        burnTime: serialized.burnTime,
        burnTotal: serialized.burnTotal,
        cookTime: serialized.cookTime,
      };
      count += 1;
    }
    return result;
  }

  restore(value: unknown): void {
    this.furnaces.clear();
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return;

    let count = 0;
    for (const [key, raw] of Object.entries(value)) {
      if (count >= MAX_FURNACES) break;
      const state = sanitizeState(raw);
      if (!state) continue;
      this.furnaces.set(key, state);
      count += 1;
    }
  }
}
