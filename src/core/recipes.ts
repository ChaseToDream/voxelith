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
