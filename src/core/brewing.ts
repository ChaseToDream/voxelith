import type { ItemStack } from './inventory';
import { createItemStack, sanitizeItemStack } from './inventory';
import { Item } from './itemIds';

export const BREW_SECONDS = 20;
export const BREW_FUEL_SECONDS = 80;
export const MAX_BREWING_STANDS = 256;

export interface BrewingRecipe {
  ingredient: number;
  output: number;
}

/** 简化配方：现有资源即可酿造，不依赖下界材料。 */
export const BREWING_RECIPES: readonly BrewingRecipe[] = [
  { ingredient: Item.APPLE, output: Item.POTION_HEALING },
  { ingredient: Item.GOLDEN_APPLE, output: Item.POTION_GREATER_HEALING },
  { ingredient: Item.REDSTONE, output: Item.POTION_SWIFTNESS },
  { ingredient: Item.IRON_INGOT, output: Item.POTION_STRENGTH },
  { ingredient: Item.ROTTEN_FLESH, output: Item.POTION_POISON },
  { ingredient: Item.LAPIS_LAZULI, output: Item.POTION_RESISTANCE },
];

export function getBrewingRecipe(ingredient: number): BrewingRecipe | null {
  return BREWING_RECIPES.find((recipe) => recipe.ingredient === ingredient) ?? null;
}

export function isBrewFuel(itemId: number): boolean {
  return itemId === Item.COAL || itemId === Item.CHARCOAL;
}

export interface BrewingState {
  ingredient: ItemStack | null;
  fuel: ItemStack | null;
  bottles: Array<ItemStack | null>;
  brewTime: number;
  fuelTime: number;
  fuelTotal: number;
}

export type SerializedBrewing = {
  ingredient: ItemStack | null;
  fuel: ItemStack | null;
  bottles: Array<ItemStack | null>;
  brewTime: number;
  fuelTime: number;
  fuelTotal: number;
};

export type SerializedBrewingStands = Record<string, SerializedBrewing>;

export function brewingKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function createState(): BrewingState {
  return {
    ingredient: null,
    fuel: null,
    bottles: [null, null, null],
    brewTime: 0,
    fuelTime: 0,
    fuelTotal: 0,
  };
}

function sanitizeState(value: unknown): BrewingState | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const bottles = Array.isArray(record.bottles)
    ? record.bottles.slice(0, 3).map((entry) => sanitizeItemStack(entry))
    : [null, null, null];
  while (bottles.length < 3) bottles.push(null);

  const state: BrewingState = {
    ingredient: sanitizeItemStack(record.ingredient),
    fuel: sanitizeItemStack(record.fuel),
    bottles,
    brewTime: Number.isFinite(record.brewTime) ? Math.max(0, Number(record.brewTime)) : 0,
    fuelTime: Number.isFinite(record.fuelTime) ? Math.max(0, Number(record.fuelTime)) : 0,
    fuelTotal: Number.isFinite(record.fuelTotal) ? Math.max(0, Number(record.fuelTotal)) : 0,
  };
  if (!state.ingredient && !state.fuel && !state.bottles.some(Boolean) && state.fuelTime <= 0) {
    return null;
  }
  return state;
}

/** 按坐标维护酿造台状态；与熔炉一样写入存档。 */
export class BrewingStore {
  private readonly stands = new Map<string, BrewingState>();

  get size(): number {
    return this.stands.size;
  }

  getOrCreate(key: string): BrewingState {
    let state = this.stands.get(key);
    if (!state) {
      state = createState();
      this.stands.set(key, state);
    }
    return state;
  }

  get(key: string): BrewingState | undefined {
    return this.stands.get(key);
  }

  remove(key: string): BrewingState | null {
    const state = this.stands.get(key);
    if (!state) return null;
    this.stands.delete(key);
    return state;
  }

  /** 每帧推进所有酿造台；返回产出的经验总量。 */
  tick(dt: number): number {
    if (!(dt > 0)) return 0;
    let xp = 0;
    for (const state of this.stands.values()) {
      xp += this.tickOne(state, dt);
    }
    return xp;
  }

  private tickOne(state: BrewingState, dt: number): number {
    const recipe = state.ingredient ? getBrewingRecipe(state.ingredient.itemId) : null;
    const waterSlots = state.bottles.filter(
      (bottle) => bottle?.itemId === Item.WATER_BOTTLE,
    ).length;
    if (!recipe || waterSlots === 0) {
      state.brewTime = 0;
      return 0;
    }

    if (state.fuelTime <= 0) {
      if (!state.fuel || !isBrewFuel(state.fuel.itemId)) return 0;
      state.fuel.count -= 1;
      if (state.fuel.count <= 0) state.fuel = null;
      state.fuelTime = BREW_FUEL_SECONDS;
      state.fuelTotal = BREW_FUEL_SECONDS;
    }

    state.fuelTime = Math.max(0, state.fuelTime - dt);
    state.brewTime += dt;
    if (state.brewTime < BREW_SECONDS) return 0;

    state.brewTime = 0;
    if (!state.ingredient) return 0;
    state.ingredient.count -= 1;
    if (state.ingredient.count <= 0) state.ingredient = null;

    for (let index = 0; index < state.bottles.length; index += 1) {
      const bottle = state.bottles[index];
      if (!bottle || bottle.itemId !== Item.WATER_BOTTLE) continue;
      state.bottles[index] = createItemStack(recipe.output, 1);
    }
    return 1;
  }

  serialize(): SerializedBrewingStands {
    const result: SerializedBrewingStands = {};
    let count = 0;
    for (const [key, state] of this.stands) {
      if (count >= MAX_BREWING_STANDS) break;
      const serialized = sanitizeState(state);
      if (!serialized) continue;
      result[key] = serialized;
      count += 1;
    }
    return result;
  }

  restore(value: unknown): void {
    this.stands.clear();
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return;
    let count = 0;
    for (const [key, raw] of Object.entries(value)) {
      if (count >= MAX_BREWING_STANDS) break;
      const state = sanitizeState(raw);
      if (!state) continue;
      this.stands.set(key, state);
      count += 1;
    }
  }
}
