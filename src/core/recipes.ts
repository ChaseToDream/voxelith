import { Block } from './blocks';
import type { ItemStack } from './inventory';
import { getItemDef, Item } from './items';

export const CRAFT_GRID_SIZE = 4;

export interface RecipeResult {
  itemId: number;
  count: number;
}

export interface Recipe {
  id: string;
  /** 无序配方：每个 ingredient 占一个格子。 */
  ingredients?: readonly number[];
  /** 有序配方：空格用 ' ' 表示，其余字符查 key。 */
  pattern?: readonly string[];
  key?: Readonly<Record<string, number>>;
  result: RecipeResult;
}

/** 合成结果写入的最小背包接口。 */
export interface CraftInventory {
  hasSpaceFor(itemId: number, count?: number): boolean;
  add(itemId: number, count: number): number;
}

const P = Block.PLANKS;
const C = Block.COBBLE;
const S = Item.STICK;
const I = Item.IRON_INGOT;
const D = Item.DIAMOND;

function toolRecipes(
  material: string,
  materialId: number,
): Recipe[] {
  return [
    {
      id: `${material}-pickaxe`,
      pattern: ['MMM', ' S ', ' S '],
      key: { M: materialId, S },
      result: { itemId: toolId(material, 'pickaxe'), count: 1 },
    },
    {
      id: `${material}-axe`,
      pattern: ['MM ', 'MS ', ' S '],
      key: { M: materialId, S },
      result: { itemId: toolId(material, 'axe'), count: 1 },
    },
    {
      id: `${material}-shovel`,
      pattern: [' M ', ' S ', ' S '],
      key: { M: materialId, S },
      result: { itemId: toolId(material, 'shovel'), count: 1 },
    },
    {
      id: `${material}-sword`,
      pattern: [' M ', ' M ', ' S '],
      key: { M: materialId, S },
      result: { itemId: toolId(material, 'sword'), count: 1 },
    },
  ];
}

function toolId(
  material: string,
  type: 'pickaxe' | 'axe' | 'shovel' | 'sword',
): number {
  const table: Record<string, Record<string, number>> = {
    wood: {
      pickaxe: Item.WOOD_PICKAXE,
      axe: Item.WOOD_AXE,
      shovel: Item.WOOD_SHOVEL,
      sword: Item.WOOD_SWORD,
    },
    stone: {
      pickaxe: Item.STONE_PICKAXE,
      axe: Item.STONE_AXE,
      shovel: Item.STONE_SHOVEL,
      sword: Item.STONE_SWORD,
    },
    iron: {
      pickaxe: Item.IRON_PICKAXE,
      axe: Item.IRON_AXE,
      shovel: Item.IRON_SHOVEL,
      sword: Item.IRON_SWORD,
    },
    diamond: {
      pickaxe: Item.DIAMOND_PICKAXE,
      axe: Item.DIAMOND_AXE,
      shovel: Item.DIAMOND_SHOVEL,
      sword: Item.DIAMOND_SWORD,
    },
  };
  return table[material][type];
}

function armorRecipes(
  material: string,
  materialId: number,
): Recipe[] {
  const ids: Record<string, readonly number[]> = {
    wood: [Item.WOOD_HELMET, Item.WOOD_CHESTPLATE, Item.WOOD_LEGGINGS, Item.WOOD_BOOTS],
    stone: [Item.STONE_HELMET, Item.STONE_CHESTPLATE, Item.STONE_LEGGINGS, Item.STONE_BOOTS],
    iron: [Item.IRON_HELMET, Item.IRON_CHESTPLATE, Item.IRON_LEGGINGS, Item.IRON_BOOTS],
    diamond: [
      Item.DIAMOND_HELMET,
      Item.DIAMOND_CHESTPLATE,
      Item.DIAMOND_LEGGINGS,
      Item.DIAMOND_BOOTS,
    ],
  };
  const parts = ['helmet', 'chestplate', 'leggings', 'boots'] as const;
  const patterns: Record<(typeof parts)[number], readonly string[]> = {
    helmet: ['MMM', 'M M'],
    chestplate: ['M M', 'MMM', 'MMM'],
    leggings: ['MMM', 'M M', 'M M'],
    boots: ['M M', 'M M'],
  };

  return parts.map((part, index) => ({
    id: `${material}-${part}`,
    pattern: patterns[part],
    key: { M: materialId },
    result: { itemId: ids[material][index], count: 1 },
  }));
}

/**
 * 合成表：保留原有的无序基础配方，并加入 MC 风格的有序工具/护甲配方。
 * 新增配方只允许追加，避免旧存档中的合成结果变化。
 */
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
    id: 'chest',
    pattern: ['PPP', 'P P', 'PPP'],
    key: { P },
    result: { itemId: Block.CHEST, count: 1 },
  },
  {
    id: 'workbench',
    pattern: ['PP', 'PP'],
    key: { P },
    result: { itemId: Block.WORKBENCH, count: 1 },
  },
  {
    id: 'furnace',
    pattern: ['CCC', 'C C', 'CCC'],
    key: { C },
    result: { itemId: Block.FURNACE, count: 1 },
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
    id: 'enchanting-table',
    pattern: ['DCD', 'CPC', 'DCD'],
    key: { D, C, P },
    result: { itemId: Block.ENCHANTING_TABLE, count: 1 },
  },
  {
    id: 'golden-apple',
    pattern: ['GGG', 'GAG', 'GGG'],
    key: { G: Item.GOLD_INGOT, A: Item.APPLE },
    result: { itemId: Item.GOLDEN_APPLE, count: 1 },
  },
  {
    id: 'iron-block',
    pattern: ['III', 'III', 'III'],
    key: { I },
    result: { itemId: Block.IRON_BLOCK, count: 1 },
  },
  {
    id: 'anvil',
    pattern: ['BBB', ' I ', 'III'],
    key: { B: Block.IRON_BLOCK, I },
    result: { itemId: Block.ANVIL, count: 1 },
  },
  {
    id: 'brewing-stand',
    pattern: [' S ', 'CCC'],
    key: { S, C },
    result: { itemId: Block.BREWING_STAND, count: 1 },
  },
  {
    id: 'glass-bottle',
    pattern: ['G G', ' G '],
    key: { G: Block.GLASS },
    result: { itemId: Item.GLASS_BOTTLE, count: 3 },
  },
  {
    id: 'book',
    ingredients: [P, P, P],
    result: { itemId: Item.BOOK, count: 1 },
  },
  {
    id: 'bookshelf',
    pattern: ['PPP', 'BBB', 'PPP'],
    key: { P, B: Item.BOOK },
    result: { itemId: Block.BOOKSHELF, count: 1 },
  },
  ...toolRecipes('wood', P),
  ...toolRecipes('stone', C),
  ...toolRecipes('iron', I),
  ...toolRecipes('diamond', D),
  ...armorRecipes('wood', P),
  ...armorRecipes('stone', C),
  ...armorRecipes('iron', I),
  ...armorRecipes('diamond', D),
];

interface TrimmedPattern {
  rows: string[];
  width: number;
  height: number;
}

function trimPattern(pattern: readonly string[]): TrimmedPattern {
  const width = Math.max(...pattern.map((row) => row.length));
  const rows = pattern.map((row) => row.padEnd(width, ' '));
  let minRow = rows.length;
  let maxRow = -1;
  let minCol = width;
  let maxCol = -1;

  for (let row = 0; row < rows.length; row += 1) {
    for (let col = 0; col < width; col += 1) {
      if (rows[row][col] === ' ') continue;
      minRow = Math.min(minRow, row);
      maxRow = Math.max(maxRow, row);
      minCol = Math.min(minCol, col);
      maxCol = Math.max(maxCol, col);
    }
  }

  if (maxRow < 0) return { rows: [], width: 0, height: 0 };

  return {
    rows: rows.slice(minRow, maxRow + 1).map((row) => row.slice(minCol, maxCol + 1)),
    width: maxCol - minCol + 1,
    height: maxRow - minRow + 1,
  };
}

interface TrimmedGrid {
  cells: Array<Array<ItemStack | null>>;
  width: number;
  height: number;
}

function trimGrid(grid: ReadonlyArray<ItemStack | null>, size: number): TrimmedGrid {
  const matrix: Array<Array<ItemStack | null>> = [];
  for (let row = 0; row < size; row += 1) {
    matrix.push(grid.slice(row * size, row * size + size));
  }

  let minRow = size;
  let maxRow = -1;
  let minCol = size;
  let maxCol = -1;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!matrix[row][col]) continue;
      minRow = Math.min(minRow, row);
      maxRow = Math.max(maxRow, row);
      minCol = Math.min(minCol, col);
      maxCol = Math.max(maxCol, col);
    }
  }

  if (maxRow < 0) return { cells: [], width: 0, height: 0 };

  return {
    cells: matrix.slice(minRow, maxRow + 1).map((row) => row.slice(minCol, maxCol + 1)),
    width: maxCol - minCol + 1,
    height: maxRow - minRow + 1,
  };
}

function matchesShaped(recipe: Recipe, grid: TrimmedGrid): boolean {
  if (!recipe.pattern || !recipe.key) return false;
  const pattern = trimPattern(recipe.pattern);
  if (pattern.width !== grid.width || pattern.height !== grid.height) return false;

  for (let row = 0; row < pattern.height; row += 1) {
    for (let col = 0; col < pattern.width; col += 1) {
      const char = pattern.rows[row][col];
      const expected = char === ' ' ? undefined : recipe.key[char];
      const actual = grid.cells[row][col] ?? null;
      if (expected === undefined) {
        if (actual) return false;
      } else if (!actual || actual.itemId !== expected) {
        return false;
      }
    }
  }
  return true;
}

function recipeIngredients(recipe: Recipe): readonly number[] {
  if (recipe.ingredients) return recipe.ingredients;
  if (!recipe.pattern || !recipe.key) return [];
  const result: number[] = [];
  for (const row of recipe.pattern) {
    for (const char of row) {
      if (char === ' ') continue;
      const itemId = recipe.key[char];
      if (itemId !== undefined) result.push(itemId);
    }
  }
  return result;
}

/** 有序/无序统一匹配；size 为合成格边长（2 或 3）。 */
export function matchRecipe(
  grid: ReadonlyArray<ItemStack | null>,
  size = 3,
): Recipe | null {
  const trimmed = trimGrid(grid, size);
  if (trimmed.width === 0) return null;

  for (const recipe of RECIPES) {
    if (recipe.pattern) {
      if (matchesShaped(recipe, trimmed)) return recipe;
      continue;
    }

    const ids: number[] = [];
    for (const stack of grid) {
      if (stack && stack.count > 0) ids.push(stack.itemId);
    }
    const ingredients = recipe.ingredients ?? [];
    if (ids.length !== ingredients.length) continue;
    ids.sort((a, b) => a - b);
    const needed = [...ingredients].sort((a, b) => a - b);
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
  const ingredients = recipeIngredients(recipe);
  const used = new Set<number>();
  const picks: number[] = [];

  for (const ingredient of ingredients) {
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
  size = 3,
): Recipe | null {
  const recipe = matchRecipe(grid, size);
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
  size = 3,
  limit = 64,
): number {
  let crafted = 0;
  while (crafted < limit && craftOnce(grid, inventory, size)) crafted += 1;
  return crafted;
}

export interface SmeltingRecipe {
  input: number;
  output: number;
  count: number;
}

export const SMELTING_RECIPES: readonly SmeltingRecipe[] = [
  { input: Item.RAW_IRON, output: Item.IRON_INGOT, count: 1 },
  { input: Block.IRON_ORE, output: Item.IRON_INGOT, count: 1 },
  { input: Item.RAW_GOLD, output: Item.GOLD_INGOT, count: 1 },
  { input: Block.GOLD_ORE, output: Item.GOLD_INGOT, count: 1 },
  { input: Block.SAND, output: Block.GLASS, count: 1 },
  { input: Block.LOG, output: Item.CHARCOAL, count: 1 },
  { input: Item.RAW_PORKCHOP, output: Item.COOKED_PORKCHOP, count: 1 },
  { input: Block.COBBLE, output: Block.STONE, count: 1 },
];

export function getSmeltingRecipe(itemId: number): SmeltingRecipe | null {
  return SMELTING_RECIPES.find((recipe) => recipe.input === itemId) ?? null;
}

/** 燃料可燃烧秒数；0 表示不可燃。 */
export function fuelSeconds(itemId: number): number {
  if (itemId === Item.COAL || itemId === Item.CHARCOAL) return 80;
  if (itemId === Block.PLANKS || itemId === Block.LOG) return 15;
  if (itemId === Item.STICK) return 5;
  if (itemId === Block.WORKBENCH || itemId === Block.CHEST) return 15;

  const def = getItemDef(itemId);
  if (def?.maxDurability && def.tool) return 10;
  return 0;
}
