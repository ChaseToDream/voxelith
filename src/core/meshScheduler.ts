import { chunkKey, parseChunkKey, worldToChunkCoord } from './chunk';
import { RENDER_DISTANCE } from './constants';
import { buildPaddedVolume } from './paddedVolume';
import type { ChunkMeshData, MeshData } from './mesher';
import type { WorkerPool } from './workerPool';
import type { MeshBuffers, WorkerResponse } from './workerProtocol';
import type { World } from './world';

const MAX_MESH_IN_FLIGHT = 4;
const MAX_MESH_FAILURES = 3;

export interface MeshSchedulerCallbacks {
  onMeshReady: (cx: number, cz: number, mesh: ChunkMeshData) => void;
  onMeshRemoved: (cx: number, cz: number) => void;
}

export interface MeshSchedulerStats {
  dirty: number;
  inFlight: number;
  meshed: number;
}

function toMeshData(buffers: MeshBuffers): MeshData {
  return {
    positions: new Float32Array(buffers.positions),
    normals: new Float32Array(buffers.normals),
    uvs: new Float32Array(buffers.uvs),
    colors: new Float32Array(buffers.colors),
    indices: new Uint32Array(buffers.indices),
  };
}

/**
 * 脏区块队列：按距离排序、限制并发、编辑期间丢弃过期结果。
 * 主线程只做邻接体拷贝，网格化在 Worker 内完成。
 */
export class MeshScheduler {
  private readonly dirty = new Set<string>();
  private readonly inFlight = new Set<string>();
  private readonly rendered = new Set<string>();
  private readonly versions = new Map<string, number>();
  private readonly inFlightVersions = new Map<string, number>();
  private readonly failures = new Map<string, number>();

  private centerCx = Number.NaN;
  private centerCz = Number.NaN;

  constructor(
    private readonly world: World,
    private readonly pool: WorkerPool,
    private readonly callbacks: MeshSchedulerCallbacks,
  ) {}

  markChunkAndNeighbors(cx: number, cz: number): void {
    this.markDirty(cx, cz);
    this.markDirty(cx - 1, cz);
    this.markDirty(cx + 1, cz);
    this.markDirty(cx, cz - 1);
    this.markDirty(cx, cz + 1);
    // AO 会读取对角区块的角块，边界编辑需要同时刷新 4 个对角区块。
    this.markDirty(cx - 1, cz - 1);
    this.markDirty(cx + 1, cz - 1);
    this.markDirty(cx - 1, cz + 1);
    this.markDirty(cx + 1, cz + 1);
  }

  markDirty(cx: number, cz: number): void {
    if (!this.withinRange(cx, cz)) return;
    const key = chunkKey(cx, cz);
    this.dirty.add(key);
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
  }

  forget(cx: number, cz: number): void {
    const key = chunkKey(cx, cz);
    this.dirty.delete(key);
    this.rendered.delete(key);
    this.failures.delete(key);
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
  }

  isMeshed(cx: number, cz: number): boolean {
    return this.rendered.has(chunkKey(cx, cz));
  }

  update(worldX: number, worldZ: number): void {
    const cx = worldToChunkCoord(worldX);
    const cz = worldToChunkCoord(worldZ);

    if (cx !== this.centerCx || cz !== this.centerCz) {
      this.centerCx = cx;
      this.centerCz = cz;

      for (const key of [...this.rendered]) {
        const [chunkX, chunkZ] = parseChunkKey(key);
        if (this.withinRange(chunkX, chunkZ)) continue;
        this.rendered.delete(key);
        this.callbacks.onMeshRemoved(chunkX, chunkZ);
      }

      for (const key of [...this.dirty]) {
        const [chunkX, chunkZ] = parseChunkKey(key);
        if (!this.withinRange(chunkX, chunkZ)) this.dirty.delete(key);
      }

      for (const chunk of this.world.getChunks()) {
        const key = chunkKey(chunk.cx, chunk.cz);
        if (!this.withinRange(chunk.cx, chunk.cz)) continue;
        if (this.rendered.has(key) || this.inFlight.has(key)) continue;
        this.dirty.add(key);
        this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
      }
    }

    this.pump();
  }

  getStats(): MeshSchedulerStats {
    return {
      dirty: this.dirty.size,
      inFlight: this.inFlight.size,
      meshed: this.rendered.size,
    };
  }

  private pump(): void {
    if (!Number.isFinite(this.centerCx)) return;

    while (this.inFlight.size < MAX_MESH_IN_FLIGHT) {
      let bestKey: string | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const key of this.dirty) {
        if (this.inFlight.has(key)) continue;
        const [cx, cz] = parseChunkKey(key);

        if (!this.withinRange(cx, cz)) {
          this.dirty.delete(key);
          continue;
        }
        if (!this.neighborsReady(cx, cz)) continue;

        const distance =
          (cx - this.centerCx) * (cx - this.centerCx) +
          (cz - this.centerCz) * (cz - this.centerCz);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestKey = key;
        }
      }

      if (!bestKey) return;

      this.dirty.delete(bestKey);
      const [cx, cz] = parseChunkKey(bestKey);
      const chunk = this.world.getChunk(cx, cz);
      if (!chunk) continue;

      const volume = buildPaddedVolume(chunk, {
        west: this.world.getChunk(cx - 1, cz),
        east: this.world.getChunk(cx + 1, cz),
        north: this.world.getChunk(cx, cz - 1),
        south: this.world.getChunk(cx, cz + 1),
        northWest: this.world.getChunk(cx - 1, cz - 1),
        northEast: this.world.getChunk(cx + 1, cz - 1),
        southWest: this.world.getChunk(cx - 1, cz + 1),
        southEast: this.world.getChunk(cx + 1, cz + 1),
      });
      const buffer = volume.buffer as ArrayBuffer;

      this.inFlight.add(bestKey);
      this.inFlightVersions.set(bestKey, this.versions.get(bestKey) ?? 0);

      void this.pool
        .run({ type: 'mesh', cx, cz, volume: buffer }, [buffer])
        .then((response) => this.handleMesh(response))
        .catch((error: unknown) => this.handleFailure(bestKey, error));
    }
  }

  private handleMesh(response: WorkerResponse): void {
    if (response.type !== 'mesh') return;

    const key = chunkKey(response.cx, response.cz);
    const version = this.versions.get(key) ?? 0;
    const jobVersion = this.inFlightVersions.get(key) ?? -1;
    this.inFlight.delete(key);
    this.inFlightVersions.delete(key);

    if (!this.world.getChunk(response.cx, response.cz) || !this.withinRange(response.cx, response.cz)) {
      this.rendered.delete(key);
      this.pump();
      return;
    }

    // 任务执行期间发生了编辑或重新加载，丢弃过期结果。
    if (version !== jobVersion) {
      this.pump();
      return;
    }

    this.failures.delete(key);
    this.rendered.add(key);
    this.callbacks.onMeshReady(response.cx, response.cz, {
      opaque: toMeshData(response.opaque),
      transparent: toMeshData(response.transparent),
    });
    this.pump();
  }

  private handleFailure(key: string, error: unknown): void {
    this.inFlight.delete(key);
    this.inFlightVersions.delete(key);

    const [cx, cz] = parseChunkKey(key);
    if (!this.world.getChunk(cx, cz) || !this.withinRange(cx, cz)) {
      this.pump();
      return;
    }

    const failures = (this.failures.get(key) ?? 0) + 1;
    this.failures.set(key, failures);
    if (failures <= MAX_MESH_FAILURES) {
      this.dirty.add(key);
      this.pump();
      return;
    }

    console.error(`区块网格化失败（已重试 ${MAX_MESH_FAILURES} 次）`, key, error);
    this.pump();
  }

  private neighborsReady(cx: number, cz: number): boolean {
    return (
      this.world.getChunk(cx - 1, cz) !== undefined &&
      this.world.getChunk(cx + 1, cz) !== undefined &&
      this.world.getChunk(cx, cz - 1) !== undefined &&
      this.world.getChunk(cx, cz + 1) !== undefined &&
      this.world.getChunk(cx - 1, cz - 1) !== undefined &&
      this.world.getChunk(cx + 1, cz - 1) !== undefined &&
      this.world.getChunk(cx - 1, cz + 1) !== undefined &&
      this.world.getChunk(cx + 1, cz + 1) !== undefined
    );
  }

  private withinRange(cx: number, cz: number): boolean {
    return (
      Math.abs(cx - this.centerCx) <= RENDER_DISTANCE &&
      Math.abs(cz - this.centerCz) <= RENDER_DISTANCE
    );
  }
}
