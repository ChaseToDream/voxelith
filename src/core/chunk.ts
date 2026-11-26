import { Block } from './blocks';
import { CHUNK_VOLUME, CHUNK_X, CHUNK_Y, CHUNK_Z } from './constants';

/**
 * 区块内一维索引：x 最快变化，y 最慢。
 * index = (y * CHUNK_Z + z) * CHUNK_X + x
 */
export function blockIndex(x: number, y: number, z: number): number {
  return (y * CHUNK_Z + z) * CHUNK_X + x;
}

export function isInsideChunk(x: number, y: number, z: number): boolean {
  return x >= 0 && x < CHUNK_X && y >= 0 && y < CHUNK_Y && z >= 0 && z < CHUNK_Z;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function parseChunkKey(key: string): [number, number] {
  const comma = key.indexOf(',');
  return [Number(key.slice(0, comma)), Number(key.slice(comma + 1))];
}

export function worldToChunkCoord(worldValue: number): number {
  return Math.floor(worldValue / CHUNK_X);
}

export class Chunk {
  readonly cx: number;
  readonly cz: number;
  readonly data: Uint8Array;

  constructor(cx: number, cz: number, data?: Uint8Array) {
    this.cx = cx;
    this.cz = cz;
    this.data = data ?? new Uint8Array(CHUNK_VOLUME);
  }

  getBlock(x: number, y: number, z: number): number {
    if (!isInsideChunk(x, y, z)) return Block.AIR;
    return this.data[blockIndex(x, y, z)];
  }

  /** 返回是否发生了实际改动。 */
  setBlock(x: number, y: number, z: number, id: number): boolean {
    if (!isInsideChunk(x, y, z)) return false;
    const index = blockIndex(x, y, z);
    if (this.data[index] === id) return false;
    this.data[index] = id;
    return true;
  }
}
