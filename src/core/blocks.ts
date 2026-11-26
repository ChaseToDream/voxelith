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
} as const;

export type BlockId = number;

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
