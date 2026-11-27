export interface TileRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export const ATLAS_TILE_SIZE = 128;
export const ATLAS_GUTTER = 2;
export const ATLAS_GRID = 10;
export const ATLAS_CELL = ATLAS_TILE_SIZE + ATLAS_GUTTER * 2;
export const ATLAS_SIZE = ATLAS_CELL * ATLAS_GRID;

/**
 * 主线程绘制图集与 Worker 计算 UV 共用同一套布局，避免两边漂移。
 * 返回的 UV 已内缩半个纹素。
 */
export function atlasTileRect(index: number): TileRect {
  const column = index % ATLAS_GRID;
  const row = Math.floor(index / ATLAS_GRID);
  const x = column * ATLAS_CELL + ATLAS_GUTTER;
  const y = row * ATLAS_CELL + ATLAS_GUTTER;
  const inset = 0.5 / ATLAS_SIZE;

  return {
    u0: x / ATLAS_SIZE + inset,
    u1: (x + ATLAS_TILE_SIZE) / ATLAS_SIZE - inset,
    // CanvasTexture 默认 flipY，画布顶部对应 v=1。
    v0: 1 - (y + ATLAS_TILE_SIZE) / ATLAS_SIZE + inset,
    v1: 1 - y / ATLAS_SIZE - inset,
  };
}
