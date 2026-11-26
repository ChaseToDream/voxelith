import { Block, getBlockDef } from './blocks';
import type { TileName } from './tiles';

export type ArmorSlot = 'head' | 'chest' | 'legs' | 'feet';

export const ARMOR_SLOTS: readonly ArmorSlot[] = ['head', 'chest', 'legs', 'feet'];

export const ARMOR_SLOT_NAMES: Readonly<Record<ArmorSlot, string>> = {
  head: '头盔',
  chest: '胸甲',
  legs: '护腿',
  feet: '靴子',
};

export interface FoodValue {
  /** 恢复的饥饿值（20 为满）。 */
  hunger: number;
  /** 恢复的饱和度。 */
  saturation: number;
}

export interface ItemDef {
  id: number;
  name: string;
  /** 快捷栏/背包图标使用的图集切片。 */
  tile: TileName;
  /** 放置时对应的方块 ID；非方块物品缺省。 */
  blockId?: number;
  maxStack: number;
  /** 装备护甲时的槽位。 */
  armorSlot?: ArmorSlot;
  /** 装备后提供的护甲点数。 */
  armorPoints?: number;
  /** 可作为食物食用时的恢复量。 */
  food?: FoodValue;
  /** 图标带透明背景，掉落物材质需要开启透明。 */
  alphaTexture?: boolean;
}

export const MAX_STACK = 64;

/** 非方块物品 ID 从 100 开始。 */
export const Item = {
  STICK: 100,
  APPLE: 101,
  WOOD_HELMET: 102,
  WOOD_CHESTPLATE: 103,
  WOOD_LEGGINGS: 104,
  WOOD_BOOTS: 105,
  STONE_HELMET: 106,
  STONE_CHESTPLATE: 107,
  STONE_LEGGINGS: 108,
  STONE_BOOTS: 109,
} as const;

/** 可物品化的方块：AIR 与 BEDROCK 不建物品。 */
const ITEM_BLOCK_IDS: readonly number[] = [
  Block.GRASS,
  Block.DIRT,
  Block.STONE,
  Block.SAND,
  Block.LOG,
  Block.LEAVES,
  Block.PLANKS,
  Block.BRICK,
  Block.COBBLE,
  Block.WATER,
  Block.GLASS,
  Block.WORKBENCH,
  Block.STONE_BRICK,
  Block.CHEST,
];

const TILE_OVERRIDES: Readonly<Record<number, TileName>> = {
  [Block.GRASS]: 'dirt_grass',
  [Block.LOG]: 'trunk_side',
};

const NON_BLOCK_DEFS: readonly ItemDef[] = [
  {
    id: Item.STICK,
    name: '木棍',
    tile: 'trunk_side',
    maxStack: MAX_STACK,
  },
  {
    id: Item.APPLE,
    name: '苹果',
    tile: 'apple',
    maxStack: MAX_STACK,
    food: { hunger: 4, saturation: 2.4 },
    alphaTexture: true,
  },
  {
    id: Item.WOOD_HELMET,
    name: '木头盔',
    tile: 'wood_helmet',
    maxStack: 1,
    armorSlot: 'head',
    armorPoints: 1,
    alphaTexture: true,
  },
  {
    id: Item.WOOD_CHESTPLATE,
    name: '木胸甲',
    tile: 'wood_chestplate',
    maxStack: 1,
    armorSlot: 'chest',
    armorPoints: 3,
    alphaTexture: true,
  },
  {
    id: Item.WOOD_LEGGINGS,
    name: '木护腿',
    tile: 'wood_leggings',
    maxStack: 1,
    armorSlot: 'legs',
    armorPoints: 2,
    alphaTexture: true,
  },
  {
    id: Item.WOOD_BOOTS,
    name: '木靴子',
    tile: 'wood_boots',
    maxStack: 1,
    armorSlot: 'feet',
    armorPoints: 1,
    alphaTexture: true,
  },
  {
    id: Item.STONE_HELMET,
    name: '石头盔',
    tile: 'stone_helmet',
    maxStack: 1,
    armorSlot: 'head',
    armorPoints: 2,
    alphaTexture: true,
  },
  {
    id: Item.STONE_CHESTPLATE,
    name: '石胸甲',
    tile: 'stone_chestplate',
    maxStack: 1,
    armorSlot: 'chest',
    armorPoints: 6,
    alphaTexture: true,
  },
  {
    id: Item.STONE_LEGGINGS,
    name: '石护腿',
    tile: 'stone_leggings',
    maxStack: 1,
    armorSlot: 'legs',
    armorPoints: 5,
    alphaTexture: true,
  },
  {
    id: Item.STONE_BOOTS,
    name: '石靴子',
    tile: 'stone_boots',
    maxStack: 1,
    armorSlot: 'feet',
    armorPoints: 2,
    alphaTexture: true,
  },
];

const DEFS: readonly ItemDef[] = [
  ...ITEM_BLOCK_IDS.map((blockId) => {
    const block = getBlockDef(blockId);
    return {
      id: blockId,
      name: block.name,
      tile: TILE_OVERRIDES[blockId] ?? block.side,
      blockId,
      maxStack: MAX_STACK,
    };
  }),
  ...NON_BLOCK_DEFS,
];

export const ITEMS: ReadonlyMap<number, ItemDef> = new Map(
  DEFS.map((def) => [def.id, def]),
);

export function getItemDef(id: number): ItemDef | undefined {
  return ITEMS.get(id);
}

export function itemForBlock(blockId: number): ItemDef | undefined {
  return ITEMS.get(blockId);
}
