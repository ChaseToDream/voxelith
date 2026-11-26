import { blockIndex, Chunk } from './chunk';
import { CHUNK_X, CHUNK_Y, CHUNK_Z } from './constants';

/** 水平方向外扩 2 格：1 格用于面剔除，1 格用于 AO 对角采样。 */
export const PAD_MARGIN = 2;
export const PAD_X = CHUNK_X + PAD_MARGIN * 2;
export const PAD_Z = CHUNK_Z + PAD_MARGIN * 2;
export const PAD_Y = CHUNK_Y;
export const PADDED_VOLUME_SIZE = PAD_X * PAD_Y * PAD_Z;

export function paddedIndex(x: number, y: number, z: number): number {
  return (y * PAD_Z + z) * PAD_X + x;
}

export interface ChunkNeighbors {
  west?: Chunk;
  east?: Chunk;
  north?: Chunk;
  south?: Chunk;
  northWest?: Chunk;
  northEast?: Chunk;
  southWest?: Chunk;
  southEast?: Chunk;
}

function copyVerticalStrip(
  volume: Uint8Array,
  source: Chunk,
  sourceX: number,
  destinationX: number,
): void {
  for (let y = 0; y < CHUNK_Y; y += 1) {
    for (let z = 0; z < CHUNK_Z; z += 1) {
      volume[paddedIndex(destinationX, y, z + PAD_MARGIN)] =
        source.data[blockIndex(sourceX, y, z)];
    }
  }
}

function copyHorizontalStrip(
  volume: Uint8Array,
  source: Chunk,
  sourceZ: number,
  destinationZ: number,
): void {
  for (let y = 0; y < CHUNK_Y; y += 1) {
    for (let x = 0; x < CHUNK_X; x += 1) {
      volume[paddedIndex(x + PAD_MARGIN, y, destinationZ)] =
        source.data[blockIndex(x, y, sourceZ)];
    }
  }
}

function copyCorner(
  volume: Uint8Array,
  source: Chunk,
  sourceX: number,
  sourceZ: number,
  destinationX: number,
  destinationZ: number,
): void {
  for (let y = 0; y < CHUNK_Y; y += 1) {
    for (let offsetZ = 0; offsetZ < PAD_MARGIN; offsetZ += 1) {
      for (let offsetX = 0; offsetX < PAD_MARGIN; offsetX += 1) {
        volume[paddedIndex(destinationX + offsetX, y, destinationZ + offsetZ)] =
          source.data[blockIndex(sourceX + offsetX, y, sourceZ + offsetZ)];
      }
    }
  }
}

/**
 * 20×20×64 邻接体：中心为当前区块，四周写入相邻区块的 2 格边界与对角角块。
 * 缺失邻居保持空气，调用方需保证首次网格化前 8 个邻居齐备。
 */
export function buildPaddedVolume(chunk: Chunk, neighbors: ChunkNeighbors): Uint8Array {
  const volume = new Uint8Array(PADDED_VOLUME_SIZE);
  const data = chunk.data;

  for (let y = 0; y < CHUNK_Y; y += 1) {
    for (let z = 0; z < CHUNK_Z; z += 1) {
      const padRow = paddedIndex(PAD_MARGIN, y, z + PAD_MARGIN);
      const srcRow = blockIndex(0, y, z);
      for (let x = 0; x < CHUNK_X; x += 1) {
        volume[padRow + x] = data[srcRow + x];
      }
    }
  }

  const rightX = PAD_MARGIN + CHUNK_X;
  const rightZ = PAD_MARGIN + CHUNK_Z;

  if (neighbors.west) {
    copyVerticalStrip(volume, neighbors.west, CHUNK_X - 2, 0);
    copyVerticalStrip(volume, neighbors.west, CHUNK_X - 1, 1);
  }

  if (neighbors.east) {
    copyVerticalStrip(volume, neighbors.east, 0, rightX);
    copyVerticalStrip(volume, neighbors.east, 1, rightX + 1);
  }

  if (neighbors.north) {
    copyHorizontalStrip(volume, neighbors.north, CHUNK_Z - 2, 0);
    copyHorizontalStrip(volume, neighbors.north, CHUNK_Z - 1, 1);
  }

  if (neighbors.south) {
    copyHorizontalStrip(volume, neighbors.south, 0, rightZ);
    copyHorizontalStrip(volume, neighbors.south, 1, rightZ + 1);
  }

  if (neighbors.northWest) {
    copyCorner(volume, neighbors.northWest, CHUNK_X - 2, CHUNK_Z - 2, 0, 0);
  }
  if (neighbors.northEast) {
    copyCorner(volume, neighbors.northEast, 0, CHUNK_Z - 2, rightX, 0);
  }
  if (neighbors.southWest) {
    copyCorner(volume, neighbors.southWest, CHUNK_X - 2, 0, 0, rightZ);
  }
  if (neighbors.southEast) {
    copyCorner(volume, neighbors.southEast, 0, 0, rightX, rightZ);
  }

  return volume;
}
