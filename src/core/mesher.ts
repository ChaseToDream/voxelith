import { atlasTileRect } from './atlasLayout';
import { BLOCKS } from './blocks';
import type { BlockDef } from './blocks';
import { CHUNK_X, CHUNK_Y, CHUNK_Z } from './constants';
import { paddedIndex } from './paddedVolume';
import { TILE_INDEX } from './tiles';
import type { TileName } from './tiles';

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export interface ChunkMeshData {
  opaque: MeshData;
  transparent: MeshData;
}

type FaceTile = 'top' | 'bottom' | 'side';

interface FaceDef {
  nx: number;
  ny: number;
  nz: number;
  corners: readonly (readonly [number, number, number])[];
  uvs: readonly (readonly [number, number])[];
  tile: FaceTile;
}

/**
 * 顶点顺序保证从外侧看为逆时针。
 */
const FACES: readonly FaceDef[] = [
  {
    nx: 1,
    ny: 0,
    nz: 0,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    tile: 'side',
  },
  {
    nx: -1,
    ny: 0,
    nz: 0,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    tile: 'side',
  },
  {
    nx: 0,
    ny: 1,
    nz: 0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    tile: 'top',
  },
  {
    nx: 0,
    ny: -1,
    nz: 0,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    tile: 'bottom',
  },
  {
    nx: 0,
    ny: 0,
    nz: 1,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    tile: 'side',
  },
  {
    nx: 0,
    ny: 0,
    nz: -1,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    tile: 'side',
  },
];

const DEFS: Array<BlockDef | null> = new Array(256).fill(null);
for (const [id, def] of BLOCKS) {
  DEFS[id] = def;
}

function tileFor(def: BlockDef, face: FaceDef): TileName {
  if (face.tile === 'top') return def.top;
  if (face.tile === 'bottom') return def.bottom;
  return def.side;
}

interface MeshArrays {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

function createMeshArrays(): MeshArrays {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function finalizeMesh(arrays: MeshArrays): MeshData {
  return {
    positions: new Float32Array(arrays.positions),
    normals: new Float32Array(arrays.normals),
    uvs: new Float32Array(arrays.uvs),
    indices: new Uint32Array(arrays.indices),
  };
}

/** 纯函数：邻接体 → 不透明/透明两组可见面几何（可在 Worker 中运行）。 */
export function buildChunkMesh(volume: Uint8Array): ChunkMeshData {
  const opaque = createMeshArrays();
  const transparent = createMeshArrays();

  for (let y = 0; y < CHUNK_Y; y += 1) {
    for (let z = 0; z < CHUNK_Z; z += 1) {
      for (let x = 0; x < CHUNK_X; x += 1) {
        const voxel = volume[paddedIndex(x + 1, y, z + 1)];
        if (voxel === 0) continue;

        const def = DEFS[voxel];
        if (!def) continue;

        const target = def.opaque ? opaque : transparent;

        for (const face of FACES) {
          if (face.ny === -1 && y === 0) continue;

          let neighbor: number;
          if (face.ny === 1 && y === CHUNK_Y - 1) {
            neighbor = 0;
          } else {
            neighbor = volume[paddedIndex(x + 1 + face.nx, y + face.ny, z + 1 + face.nz)];
          }

          if (neighbor !== 0) {
            const neighborDef = DEFS[neighbor];
            // 被不透明方块挡住的面永远不输出。
            if (neighborDef?.opaque) continue;
            // 同种透明方块之间的内部面剔除；不同透明方块之间保留。
            if (!def.opaque && neighbor === voxel) continue;
          }

          const rect = atlasTileRect(TILE_INDEX[tileFor(def, face)]);
          const vertexStart = target.positions.length / 3;

          for (let i = 0; i < 4; i += 1) {
            const corner = face.corners[i];
            const uv = face.uvs[i];

            target.positions.push(x + corner[0], y + corner[1], z + corner[2]);
            target.normals.push(face.nx, face.ny, face.nz);
            target.uvs.push(
              rect.u0 + uv[0] * (rect.u1 - rect.u0),
              rect.v0 + uv[1] * (rect.v1 - rect.v0),
            );
          }

          target.indices.push(
            vertexStart,
            vertexStart + 1,
            vertexStart + 2,
            vertexStart,
            vertexStart + 2,
            vertexStart + 3,
          );
        }
      }
    }
  }

  return {
    opaque: finalizeMesh(opaque),
    transparent: finalizeMesh(transparent),
  };
}
