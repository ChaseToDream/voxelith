import { Block } from './blocks';
import {
  blockIndex,
  chunkKey,
  Chunk,
  parseChunkKey,
  worldToChunkCoord,
} from './chunk';
import {
  CHUNK_VOLUME,
  CHUNK_X,
  CHUNK_Y,
  CHUNK_Z,
  GENERATE_DISTANCE,
  UNLOAD_DISTANCE,
} from './constants';
import { WorkerPool } from './workerPool';
import type { WorkerResponse } from './workerProtocol';

export interface WorldStats {
  loadedChunks: number;
  inFlight: number;
  queued: number;
  edits: number;
  centerCx: number;
  centerCz: number;
}

export interface WorldCallbacks {
  onChunkLoaded?: (chunk: Chunk) => void;
  onChunkUnloaded?: (chunk: Chunk) => void;
  onChunkEdited?: (chunk: Chunk, localX: number, y: number, localZ: number) => void;
}

const MAX_GEN_IN_FLIGHT = 6;

export class World {
  readonly seed: number;
  private readonly chunks = new Map<string, Chunk>();
  private readonly edits = new Map<string, Map<number, number>>();
  private readonly pool: WorkerPool;
  private readonly callbacks: WorldCallbacks;

  private centerCx = Number.NaN;
  private centerCz = Number.NaN;
  private genQueue: string[] = [];
  private readonly queued = new Set<string>();
  private readonly inFlight = new Set<string>();

  constructor(seed: number, callbacks: WorldCallbacks = {}, pool?: WorkerPool) {
    this.seed = seed >>> 0;
    this.callbacks = callbacks;
    this.pool = pool ?? new WorkerPool();
  }

  getChunk(cx: number, cz: number): Chunk | undefined {
    return this.chunks.get(chunkKey(cx, cz));
  }

  getChunks(): IterableIterator<Chunk> {
    return this.chunks.values();
  }

  getBlock(worldX: number, worldY: number, worldZ: number): number {
    if (worldY < 0 || worldY >= CHUNK_Y) return Block.AIR;
    const cx = worldToChunkCoord(worldX);
    const cz = worldToChunkCoord(worldZ);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return Block.AIR;
    return chunk.getBlock(worldX - cx * CHUNK_X, worldY, worldZ - cz * CHUNK_Z);
  }

  setBlock(worldX: number, worldY: number, worldZ: number, id: number): boolean {
    if (worldY < 0 || worldY >= CHUNK_Y) return false;
    const cx = worldToChunkCoord(worldX);
    const cz = worldToChunkCoord(worldZ);
    const key = chunkKey(cx, cz);
    const chunk = this.chunks.get(key);
    if (!chunk) return false;

    const localX = worldX - cx * CHUNK_X;
    const localZ = worldZ - cz * CHUNK_Z;
    if (!chunk.setBlock(localX, worldY, localZ, id)) return false;

    let editMap = this.edits.get(key);
    if (!editMap) {
      editMap = new Map();
      this.edits.set(key, editMap);
    }
    editMap.set(blockIndex(localX, worldY, localZ), id);
    this.callbacks.onChunkEdited?.(chunk, localX, worldY, localZ);
    return true;
  }

  update(worldX: number, worldZ: number): void {
    const cx = worldToChunkCoord(worldX);
    const cz = worldToChunkCoord(worldZ);

    if (cx !== this.centerCx || cz !== this.centerCz) {
      this.centerCx = cx;
      this.centerCz = cz;
      this.rebuildQueue();
      this.unloadFarChunks();
    }

    this.pumpGeneration();
  }

  getStats(): WorldStats {
    let edits = 0;
    for (const map of this.edits.values()) edits += map.size;

    return {
      loadedChunks: this.chunks.size,
      inFlight: this.inFlight.size,
      queued: this.genQueue.length,
      edits,
      centerCx: this.centerCx,
      centerCz: this.centerCz,
    };
  }

  exportEdits(): Record<string, Array<[number, number]>> {
    const result: Record<string, Array<[number, number]>> = {};
    for (const [key, map] of this.edits) {
      result[key] = [...map.entries()];
    }
    return result;
  }

  importEdits(data: Record<string, Array<[number, number]>>): void {
    this.edits.clear();
    for (const [key, entries] of Object.entries(data)) {
      const map = new Map<number, number>();
      for (const entry of entries) {
        if (!Array.isArray(entry) || entry.length !== 2) continue;
        const [index, id] = entry;
        if (!Number.isInteger(index) || index < 0 || index >= CHUNK_VOLUME) continue;
        if (!Number.isInteger(id) || id < 0 || id > 255) continue;
        map.set(index, id);
      }
      if (map.size > 0) this.edits.set(key, map);
    }

    for (const [key, map] of this.edits) {
      const chunk = this.chunks.get(key);
      if (!chunk) continue;
      for (const [index, id] of map) chunk.data[index] = id;
    }
  }

  private rebuildQueue(): void {
    for (const key of this.genQueue) this.queued.delete(key);
    this.genQueue = [];

    const cx = this.centerCx;
    const cz = this.centerCz;
    const candidates: Array<{ key: string; distance: number }> = [];

    for (let dz = -GENERATE_DISTANCE; dz <= GENERATE_DISTANCE; dz += 1) {
      for (let dx = -GENERATE_DISTANCE; dx <= GENERATE_DISTANCE; dx += 1) {
        const chunkX = cx + dx;
        const chunkZ = cz + dz;
        const key = chunkKey(chunkX, chunkZ);
        if (this.chunks.has(key) || this.inFlight.has(key) || this.queued.has(key)) continue;

        candidates.push({ key, distance: dx * dx + dz * dz });
        this.queued.add(key);
      }
    }

    candidates.sort((a, b) => a.distance - b.distance);
    this.genQueue = candidates.map((candidate) => candidate.key);
  }

  private pumpGeneration(): void {
    while (this.inFlight.size < MAX_GEN_IN_FLIGHT && this.genQueue.length > 0) {
      const key = this.genQueue.shift();
      if (!key) return;
      this.queued.delete(key);

      if (this.chunks.has(key) || this.inFlight.has(key)) continue;
      const [cx, cz] = parseChunkKey(key);
      if (!this.withinRadius(cx, cz, UNLOAD_DISTANCE)) continue;

      this.inFlight.add(key);
      void this.pool
        .run({ type: 'gen', seed: this.seed, cx, cz })
        .then((response) => this.handleGenerated(response))
        .catch((error: unknown) => {
          console.error('区块生成失败', error);
          this.inFlight.delete(key);
          this.pumpGeneration();
        });
    }
  }

  private handleGenerated(response: WorkerResponse): void {
    const key = chunkKey(response.cx, response.cz);
    this.inFlight.delete(key);

    if (response.type !== 'gen') return;
    if (this.chunks.has(key) || !this.withinRadius(response.cx, response.cz, UNLOAD_DISTANCE)) {
      this.pumpGeneration();
      return;
    }

    const chunk = new Chunk(response.cx, response.cz, new Uint8Array(response.data));
    const editMap = this.edits.get(key);
    if (editMap) {
      for (const [index, id] of editMap) chunk.data[index] = id;
    }

    this.chunks.set(key, chunk);
    this.callbacks.onChunkLoaded?.(chunk);
    this.pumpGeneration();
  }

  private unloadFarChunks(): void {
    for (const [key, chunk] of this.chunks) {
      if (this.withinRadius(chunk.cx, chunk.cz, UNLOAD_DISTANCE)) continue;
      this.chunks.delete(key);
      this.callbacks.onChunkUnloaded?.(chunk);
    }
  }

  private withinRadius(cx: number, cz: number, radius: number): boolean {
    return (
      Math.abs(cx - this.centerCx) <= radius && Math.abs(cz - this.centerCz) <= radius
    );
  }
}
