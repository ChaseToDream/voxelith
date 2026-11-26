import { Block } from './blocks';
import type { ItemStack } from './inventory';
import { Item } from './items';

export const CRAFT_GRID_SIZE = 4;

export interface RecipeResult {
  itemId: number;
  count: number;
}

export interface Recipe {
  id: string;
  /** 每个 ingredient 占一个格子，匹配时忽略格子里的堆叠数量。 */
  ingredients: readonly number[];
  result: RecipeResult;
}

/** 合成结果写入的最小背包接口。 */
export interface CraftInventory {
  hasSpaceFor(itemId: number, count?: number): boolean;
  add(itemId: number, count: number): number;
}

/** 2×2 无序配方；新增配方只允许追加。 */
export const RECIPES: readonly Recipe[] = [
  {
    id: 'log-to-planks',
    ingredients: [Block.LOG],
    result: { itemId: Block.PLANKS, count: 4 },
  },
  {
    id: 'planks-to-sticks',
    ingredients: [Block.PLANKS, Block.PLANKS],
    result: { itemId: Item.STICK, count: 4 },
  },
  {
    id: 'sand-to-glass',
    ingredients: [Block.SAND, Block.SAND],
    result: { itemId: Block.GLASS, count: 1 },
  },
  {
    id: 'workbench',
    ingredients: [Block.PLANKS, Block.PLANKS, Block.PLANKS, Block.PLANKS],
    result: { itemId: Block.WORKBENCH, count: 1 },
  },
  {
    id: 'stone-bricks',
    ingredients: [
      Block.COBBLE,
      Block.COBBLE,
      Block.COBBLE,
      Block.COBBLE,
      Block.COBBLE,
      Block.COBBLE,
      Block.COBBLE,
      Block.COBBLE,
      Block.COBBLE,
    ],
    result: { itemId: Block.STONE_BRICK, count: 9 },
  },
  {
    id: 'chest',
    ingredients: [
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
    ],
    result: { itemId: Block.CHEST, count: 1 },
  },
  {
    id: 'wood-helmet',
    ingredients: [Block.PLANKS, Block.PLANKS, Block.PLANKS, Block.PLANKS, Block.PLANKS],
    result: { itemId: Item.WOOD_HELMET, count: 1 },
  },
  {
    id: 'wood-chestplate',
    ingredients: [
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Item.STICK,
    ],
    result: { itemId: Item.WOOD_CHESTPLATE, count: 1 },
  },
  {
    id: 'wood-leggings',
    ingredients: [
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
      Block.PLANKS,
    ],
    result: { itemId: Item.WOOD_LEGGINGS, count: 1 },
  },
  {
    id: 'wood-boots',
    ingredients: [Block.PLANKS, Block.PLANKS, Block.PLANKS, Item.STICK],
    result: { itemId: Item.WOOD_BOOTS, count: 1 },
  },
  {
    id: 'stone-helmet',
    ingredients: [Block.STONE, Block.STONE, Block.STONE, Block.STONE, Block.STONE],
    result: { itemId: Item.STONE_HELMET, count: 1 },
  },
  {
    id: 'stone-chestplate',
    ingredients: [
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
    ],
    result: { itemId: Item.STONE_CHESTPLATE, count: 1 },
  },
  {
    id: 'stone-leggings',
    ingredients: [
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
      Block.STONE,
    ],
    result: { itemId: Item.STONE_LEGGINGS, count: 1 },
  },
  {
    id: 'stone-boots',
    ingredients: [Block.STONE, Block.STONE, Block.STONE, Block.STONE],
    result: { itemId: Item.STONE_BOOTS, count: 1 },
  },
];

/** 无序匹配：非空格物品 ID 排序后与配方 ingredients 完全一致。 */
export function matchRecipe(grid: ReadonlyArray<ItemStack | null>): Recipe | null {
  const ids: number[] = [];
  for (const stack of grid) {
    if (stack && stack.count > 0) ids.push(stack.itemId);
  }
  if (ids.length === 0) return null;
  ids.sort((a, b) => a - b);

  for (const recipe of RECIPES) {
    if (recipe.ingredients.length !== ids.length) continue;
    const needed = [...recipe.ingredients].sort((a, b) => a - b);
    let matched = true;
    for (let index = 0; index < needed.length; index += 1) {
      if (ids[index] !== needed[index]) {
        matched = false;
        break;
      }
    }
    if (matched) return recipe;
  }
  return null;
}

/** 每个 ingredient 从独立槽位扣 1；槽位不足时不修改并返回 false。 */
export function consumeIngredients(
  grid: Array<ItemStack | null>,
  recipe: Recipe,
): boolean {
  const used = new Set<number>();
  const picks: number[] = [];

  for (const ingredient of recipe.ingredients) {
    let found = -1;
    for (let index = 0; index < grid.length; index += 1) {
      if (used.has(index)) continue;
      const stack = grid[index];
      if (stack && stack.itemId === ingredient && stack.count > 0) {
        found = index;
        break;
      }
    }
    if (found < 0) return false;
    used.add(found);
    picks.push(found);
  }

  for (const index of picks) {
    const stack = grid[index];
    if (!stack) continue;
    stack.count -= 1;
    if (stack.count <= 0) grid[index] = null;
  }
  return true;
}

/** 合成一次并写入背包；无配方、无空间或材料不足返回 null。 */
export function craftOnce(
  grid: Array<ItemStack | null>,
  inventory: CraftInventory,
): Recipe | null {
  const recipe = matchRecipe(grid);
  if (!recipe) return null;
  if (!inventory.hasSpaceFor(recipe.result.itemId, recipe.result.count)) return null;
  if (!consumeIngredients(grid, recipe)) return null;
  inventory.add(recipe.result.itemId, recipe.result.count);
  return recipe;
}

/** 连续合成，直到材料耗尽、背包满或达到上限；返回合成次数。 */
export function craftAll(
  grid: Array<ItemStack | null>,
  inventory: CraftInventory,
  limit = 64,
): number {
  let crafted = 0;
  while (crafted < limit && craftOnce(grid, inventory)) crafted += 1;
  return crafted;
}
