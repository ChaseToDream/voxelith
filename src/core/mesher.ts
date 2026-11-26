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
const OPAQUE = new Uint8Array(256);
for (const [id, def] of BLOCKS) {
  DEFS[id] = def;
  OPAQUE[id] = def.opaque ? 1 : 0;
}

function tileFor(def: BlockDef, face: FaceDef): TileName {
  if (face.tile === 'top') return def.top;
  if (face.tile === 'bottom') return def.bottom;
  return def.side;
}

/** 纯函数：邻接体 → 可见面几何数组（可在 Worker 中运行）。 */
export function buildChunkMesh(volume: Uint8Array): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let y = 0; y < CHUNK_Y; y += 1) {
    for (let z = 0; z < CHUNK_Z; z += 1) {
      for (let x = 0; x < CHUNK_X; x += 1) {
        const voxel = volume[paddedIndex(x + 1, y, z + 1)];
        if (voxel === 0) continue;

        const def = DEFS[voxel];
        if (!def || !def.opaque) continue;

        for (const face of FACES) {
          if (face.ny === -1 && y === 0) continue;

          let neighbor: number;
          if (face.ny === 1 && y === CHUNK_Y - 1) {
            neighbor = 0;
          } else {
            neighbor = volume[paddedIndex(x + 1 + face.nx, y + face.ny, z + 1 + face.nz)];
          }
          if (OPAQUE[neighbor] === 1) continue;

          const rect = atlasTileRect(TILE_INDEX[tileFor(def, face)]);
          const vertexStart = positions.length / 3;

          for (let i = 0; i < 4; i += 1) {
            const corner = face.corners[i];
            const uv = face.uvs[i];

            positions.push(x + corner[0], y + corner[1], z + corner[2]);
            normals.push(face.nx, face.ny, face.nz);
            uvs.push(
              rect.u0 + uv[0] * (rect.u1 - rect.u0),
              rect.v0 + uv[1] * (rect.v1 - rect.v0),
            );
          }

          indices.push(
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
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
  };
}
