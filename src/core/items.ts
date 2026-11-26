import { Block, getBlockDef } from './blocks';
import type { TileName } from './tiles';

export interface ItemDef {
  id: number;
  name: string;
  /** 快捷栏/背包图标使用的图集切片。 */
  tile: TileName;
  /** 放置时对应的方块 ID；非方块物品缺省。 */
  blockId?: number;
  maxStack: number;
}

export const MAX_STACK = 64;

/** 非方块物品 ID 从 100 开始。 */
export const Item = {
  STICK: 100,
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
