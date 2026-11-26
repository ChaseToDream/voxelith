/**
 * 图集切片名。放在 core 下，保证 Worker 引用方块表时不会拖入 DOM/Three。
 * 索引顺序决定图集格子位置，只允许追加。
 */
export const TILE_NAMES = [
  'grass_top',
  'dirt',
  'dirt_grass',
  'stone',
  'sand',
  'trunk_top',
  'trunk_side',
  'leaves',
  'wood',
  'brick_red',
  'greystone',
  'glass',
  'water',
  'apple',
  'wood_helmet',
  'wood_chestplate',
  'wood_leggings',
  'wood_boots',
  'stone_helmet',
  'stone_chestplate',
  'stone_leggings',
  'stone_boots',
] as const;

export type TileName = (typeof TILE_NAMES)[number];

export const TILE_INDEX = Object.fromEntries(
  TILE_NAMES.map((name, index) => [name, index]),
) as Readonly<Record<TileName, number>>;
