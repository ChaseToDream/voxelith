import { blockIndex, Chunk } from './chunk';
import { CHUNK_X, CHUNK_Y, CHUNK_Z } from './constants';

export const PAD_X = CHUNK_X + 2;
export const PAD_Z = CHUNK_Z + 2;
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
}

/**
 * 18×18×64 邻接体：中心为当前区块，四周写入相邻区块的边界列。
 * 缺失邻居保持空气，调用方需保证首次网格化前邻居齐备。
 */
export function buildPaddedVolume(chunk: Chunk, neighbors: ChunkNeighbors): Uint8Array {
  const volume = new Uint8Array(PADDED_VOLUME_SIZE);
  const data = chunk.data;

  for (let y = 0; y < CHUNK_Y; y += 1) {
    for (let z = 0; z < CHUNK_Z; z += 1) {
      const padRow = paddedIndex(1, y, z + 1);
      const srcRow = blockIndex(0, y, z);
      for (let x = 0; x < CHUNK_X; x += 1) {
        volume[padRow + x] = data[srcRow + x];
      }
    }
  }

  if (neighbors.west) {
    const source = neighbors.west.data;
    for (let y = 0; y < CHUNK_Y; y += 1) {
      for (let z = 0; z < CHUNK_Z; z += 1) {
        volume[paddedIndex(0, y, z + 1)] = source[blockIndex(CHUNK_X - 1, y, z)];
      }
    }
  }

  if (neighbors.east) {
    const source = neighbors.east.data;
    for (let y = 0; y < CHUNK_Y; y += 1) {
      for (let z = 0; z < CHUNK_Z; z += 1) {
        volume[paddedIndex(CHUNK_X + 1, y, z + 1)] = source[blockIndex(0, y, z)];
      }
    }
  }

  if (neighbors.north) {
    const source = neighbors.north.data;
    for (let y = 0; y < CHUNK_Y; y += 1) {
      for (let x = 0; x < CHUNK_X; x += 1) {
        volume[paddedIndex(x + 1, y, 0)] = source[blockIndex(x, y, CHUNK_Z - 1)];
      }
    }
  }

  if (neighbors.south) {
    const source = neighbors.south.data;
    for (let y = 0; y < CHUNK_Y; y += 1) {
      for (let x = 0; x < CHUNK_X; x += 1) {
        volume[paddedIndex(x + 1, y, CHUNK_Z + 1)] = source[blockIndex(x, y, 0)];
      }
    }
  }

  return volume;
}
