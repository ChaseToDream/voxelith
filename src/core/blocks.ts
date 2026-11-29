import { Item } from './itemIds';
import type { TileName } from './tiles';

export const Block = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  LOG: 5,
  LEAVES: 6,
  PLANKS: 7,
  BRICK: 8,
  COBBLE: 9,
  BEDROCK: 10,
  WATER: 11,
  GLASS: 12,
  WORKBENCH: 13,
  STONE_BRICK: 14,
  CHEST: 15,
  COAL_ORE: 16,
  IRON_ORE: 17,
  GOLD_ORE: 18,
  DIAMOND_ORE: 19,
  FURNACE: 20,
  ENCHANTING_TABLE: 21,
  REDSTONE_ORE: 22,
  LAPIS_ORE: 23,
  IRON_BLOCK: 24,
  ANVIL: 25,
  BREWING_STAND: 26,
  BOOKSHELF: 27,
} as const;

export type BlockId = number;

/** 方块偏好的工具类型；空手或错误工具会显著变慢。 */
export type ToolType = 'pickaxe' | 'axe' | 'shovel' | 'sword';

export interface BlockDef {
  id: BlockId;
  name: string;
  top: TileName;
  bottom: TileName;
  side: TileName;
  solid: boolean;
  opaque: boolean;
  breakable: boolean;
  liquid?: boolean;
  /** 空手挖掘所需秒数（工具速度会缩短）。 */
  hardness: number;
  /** 匹配该工具时使用工具速度。 */
  tool?: ToolType;
  /** 可掉落所需的最低工具等级：0 空手，1 木，2 石，3 铁，4 钻石。 */
  minTier?: number;
  /** 破坏后掉落的物品；缺省为方块自身。AIR 表示不掉落。 */
  dropItemId?: number;
  dropCount?: number;
  /** 首次破坏获得的经验。 */
  xp?: number;
}

const DEFS: readonly BlockDef[] = [
  {
    id: Block.GRASS,
    name: '草方块',
    top: 'grass_top',
    bottom: 'dirt',
    side: 'dirt_grass',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 0.6,
    tool: 'shovel',
    dropItemId: Block.DIRT,
  },
  {
    id: Block.DIRT,
    name: '泥土',
    top: 'dirt',
    bottom: 'dirt',
    side: 'dirt',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 0.5,
    tool: 'shovel',
  },
  {
    id: Block.STONE,
    name: '石头',
    top: 'stone',
    bottom: 'stone',
    side: 'stone',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 1.5,
    tool: 'pickaxe',
    minTier: 1,
    dropItemId: Block.COBBLE,
  },
  {
    id: Block.SAND,
    name: '沙子',
    top: 'sand',
    bottom: 'sand',
    side: 'sand',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 0.5,
    tool: 'shovel',
  },
  {
    id: Block.LOG,
    name: '原木',
    top: 'trunk_top',
    bottom: 'trunk_top',
    side: 'trunk_side',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 2,
    tool: 'axe',
  },
  {
    id: Block.LEAVES,
    name: '树叶',
    top: 'leaves',
    bottom: 'leaves',
    side: 'leaves',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 0.2,
  },
  {
    id: Block.PLANKS,
    name: '木板',
    top: 'wood',
    bottom: 'wood',
    side: 'wood',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 2,
    tool: 'axe',
  },
  {
    id: Block.BRICK,
    name: '红砖',
    top: 'brick_red',
    bottom: 'brick_red',
    side: 'brick_red',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 2,
    tool: 'pickaxe',
    minTier: 1,
  },
  {
    id: Block.COBBLE,
    name: '圆石',
    top: 'greystone',
    bottom: 'greystone',
    side: 'greystone',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 2,
    tool: 'pickaxe',
    minTier: 1,
  },
  {
    id: Block.BEDROCK,
    name: '基岩',
    top: 'greystone',
    bottom: 'greystone',
    side: 'greystone',
    solid: true,
    opaque: true,
    breakable: false,
    hardness: Number.POSITIVE_INFINITY,
  },
  {
    id: Block.WATER,
    name: '水',
    top: 'water',
    bottom: 'water',
    side: 'water',
    solid: false,
    opaque: false,
    breakable: false,
    liquid: true,
    hardness: Number.POSITIVE_INFINITY,
  },
  {
    id: Block.GLASS,
    name: '玻璃',
    top: 'glass',
    bottom: 'glass',
    side: 'glass',
    solid: true,
    opaque: false,
    breakable: true,
    hardness: 0.3,
    tool: 'pickaxe',
    dropItemId: Block.AIR,
  },
  {
    id: Block.WORKBENCH,
    name: '工作台',
    top: 'trunk_top',
    bottom: 'trunk_top',
    side: 'wood',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 2.5,
    tool: 'axe',
  },
  {
    id: Block.STONE_BRICK,
    name: '石砖',
    top: 'stone',
    bottom: 'stone',
    side: 'stone',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 1.5,
    tool: 'pickaxe',
    minTier: 1,
  },
  {
    id: Block.CHEST,
    name: '储物箱',
    top: 'wood',
    bottom: 'wood',
    side: 'trunk_side',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 2.5,
    tool: 'axe',
  },
  {
    id: Block.COAL_ORE,
    name: '煤矿石',
    top: 'coal_ore',
    bottom: 'coal_ore',
    side: 'coal_ore',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 3,
    tool: 'pickaxe',
    minTier: 1,
    dropItemId: Item.COAL,
    xp: 1,
  },
  {
    id: Block.IRON_ORE,
    name: '铁矿石',
    top: 'iron_ore',
    bottom: 'iron_ore',
    side: 'iron_ore',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 3,
    tool: 'pickaxe',
    minTier: 2,
    dropItemId: Item.RAW_IRON,
    xp: 1,
  },
  {
    id: Block.GOLD_ORE,
    name: '金矿石',
    top: 'gold_ore',
    bottom: 'gold_ore',
    side: 'gold_ore',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 3,
    tool: 'pickaxe',
    minTier: 3,
    dropItemId: Item.RAW_GOLD,
    xp: 1,
  },
  {
    id: Block.DIAMOND_ORE,
    name: '钻石矿石',
    top: 'diamond_ore',
    bottom: 'diamond_ore',
    side: 'diamond_ore',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 3,
    tool: 'pickaxe',
    minTier: 3,
    dropItemId: Item.DIAMOND,
    xp: 4,
  },
  {
    id: Block.REDSTONE_ORE,
    name: '红石矿石',
    top: 'redstone_ore',
    bottom: 'redstone_ore',
    side: 'redstone_ore',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 3,
    tool: 'pickaxe',
    minTier: 3,
    dropItemId: Item.REDSTONE,
    xp: 2,
  },
  {
    id: Block.LAPIS_ORE,
    name: '青金石矿石',
    top: 'lapis_ore',
    bottom: 'lapis_ore',
    side: 'lapis_ore',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 3,
    tool: 'pickaxe',
    minTier: 2,
    dropItemId: Item.LAPIS_LAZULI,
    xp: 2,
  },
  {
    id: Block.IRON_BLOCK,
    name: '铁块',
    top: 'iron_block',
    bottom: 'iron_block',
    side: 'iron_block',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 5,
    tool: 'pickaxe',
    minTier: 2,
  },
  {
    id: Block.ANVIL,
    name: '铁砧',
    top: 'anvil_top',
    bottom: 'anvil_top',
    side: 'anvil_side',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 5,
    tool: 'pickaxe',
    minTier: 2,
  },
  {
    id: Block.BREWING_STAND,
    name: '酿造台',
    top: 'brewing_stand_top',
    bottom: 'brewing_stand_side',
    side: 'brewing_stand_side',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 0.5,
    tool: 'pickaxe',
    minTier: 1,
  },
  {
    id: Block.BOOKSHELF,
    name: '书架',
    top: 'bookshelf_top',
    bottom: 'bookshelf_top',
    side: 'bookshelf_side',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 1.5,
    tool: 'axe',
  },
  {
    id: Block.FURNACE,
    name: '熔炉',
    top: 'furnace_top',
    bottom: 'furnace_top',
    side: 'furnace_front',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 3.5,
    tool: 'pickaxe',
    minTier: 1,
  },
  {
    id: Block.ENCHANTING_TABLE,
    name: '附魔台',
    top: 'enchanting_top',
    bottom: 'enchanting_side',
    side: 'enchanting_side',
    solid: true,
    opaque: true,
    breakable: true,
    hardness: 5,
    tool: 'pickaxe',
    minTier: 1,
  },
];

export const BLOCKS: ReadonlyMap<BlockId, BlockDef> = new Map(DEFS.map((def) => [def.id, def]));

export const HOTBAR_BLOCKS: readonly BlockId[] = [
  Block.GRASS,
  Block.DIRT,
  Block.STONE,
  Block.SAND,
  Block.LOG,
  Block.LEAVES,
  Block.PLANKS,
  Block.BRICK,
  Block.COBBLE,
];

const AIR_DEF: BlockDef = {
  id: Block.AIR,
  name: '空气',
  top: 'dirt',
  bottom: 'dirt',
  side: 'dirt',
  solid: false,
  opaque: false,
  breakable: false,
  hardness: 0,
};

export function getBlockDef(id: BlockId): BlockDef {
  return BLOCKS.get(id) ?? AIR_DEF;
}

export function isSolid(id: BlockId): boolean {
  return getBlockDef(id).solid;
}

export function isOpaque(id: BlockId): boolean {
  return getBlockDef(id).opaque;
}

export function isBreakable(id: BlockId): boolean {
  return getBlockDef(id).breakable;
}

export function isLiquid(id: BlockId): boolean {
  return getBlockDef(id).liquid === true;
}

/** 方块破坏后应掉落的物品；null 表示无掉落。 */
export function getBlockDrop(
  id: BlockId,
): { itemId: number; count: number } | null {
  const def = getBlockDef(id);
  if (!def.breakable) return null;
  const itemId = def.dropItemId ?? id;
  if (itemId === Block.AIR) return null;
  return { itemId, count: def.dropCount ?? 1 };
}
