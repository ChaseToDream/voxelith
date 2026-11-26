import { atlasTileRect } from './atlasLayout';
import { BLOCKS } from './blocks';
import type { BlockDef } from './blocks';
import { CHUNK_X, CHUNK_Y, CHUNK_Z } from './constants';
import { PAD_MARGIN, PAD_X, PAD_Z, paddedIndex } from './paddedVolume';
import { TILE_INDEX } from './tiles';
import type { TileName } from './tiles';

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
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
const OPAQUE = new Uint8Array(256);
for (const [id, def] of BLOCKS) {
  DEFS[id] = def;
  OPAQUE[id] = def.opaque ? 1 : 0;
}

/** AO 等级 0..3 对应的线性亮度。 */
const AO_BRIGHTNESS = [0.55, 0.7, 0.85, 1] as const;

function tileFor(def: BlockDef, face: FaceDef): TileName {
  if (face.tile === 'top') return def.top;
  if (face.tile === 'bottom') return def.bottom;
  return def.side;
}

function sampleOpaque(volume: Uint8Array, x: number, y: number, z: number): boolean {
  // 世界底部视为实心，避免侧壁最下沿出现异常亮角。
  if (y < 0) return true;
  if (y >= CHUNK_Y) return false;
  if (x < 0 || x >= PAD_X || z < 0 || z >= PAD_Z) return true;
  return OPAQUE[volume[paddedIndex(x, y, z)]] === 1;
}

/**
 * 经典顶点 AO：采样面外侧一层的两侧与对角方块。
 * 仅用于不透明几何。
 */
function vertexAo(
  volume: Uint8Array,
  px: number,
  py: number,
  pz: number,
  face: FaceDef,
  corner: readonly [number, number, number],
): number {
  const layerX = px + face.nx;
  const layerY = py + face.ny;
  const layerZ = pz + face.nz;

  let side1: boolean;
  let side2: boolean;
  let diagonal: boolean;

  if (face.nx !== 0) {
    const dy = corner[1] === 0 ? -1 : 1;
    const dz = corner[2] === 0 ? -1 : 1;
    side1 = sampleOpaque(volume, layerX, py + dy, pz);
    side2 = sampleOpaque(volume, layerX, py, pz + dz);
    diagonal = sampleOpaque(volume, layerX, py + dy, pz + dz);
  } else if (face.ny !== 0) {
    const dx = corner[0] === 0 ? -1 : 1;
    const dz = corner[2] === 0 ? -1 : 1;
    side1 = sampleOpaque(volume, px + dx, layerY, pz);
    side2 = sampleOpaque(volume, px, layerY, pz + dz);
    diagonal = sampleOpaque(volume, px + dx, layerY, pz + dz);
  } else {
    const dx = corner[0] === 0 ? -1 : 1;
    const dy = corner[1] === 0 ? -1 : 1;
    side1 = sampleOpaque(volume, px + dx, py, layerZ);
    side2 = sampleOpaque(volume, px, py + dy, layerZ);
    diagonal = sampleOpaque(volume, px + dx, py + dy, layerZ);
  }

  const level = side1 && side2 ? 0 : 3 - (Number(side1) + Number(side2) + Number(diagonal));
  return AO_BRIGHTNESS[level];
}

interface MeshArrays {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createMeshArrays(): MeshArrays {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function finalizeMesh(arrays: MeshArrays): MeshData {
  return {
    positions: new Float32Array(arrays.positions),
    normals: new Float32Array(arrays.normals),
    uvs: new Float32Array(arrays.uvs),
    colors: new Float32Array(arrays.colors),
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
        const px = x + PAD_MARGIN;
        const pz = z + PAD_MARGIN;
        const voxel = volume[paddedIndex(px, y, pz)];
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
            neighbor = volume[paddedIndex(px + face.nx, y + face.ny, pz + face.nz)];
          }

          if (neighbor !== 0) {
            // 被不透明方块挡住的面永远不输出。
            if (OPAQUE[neighbor] === 1) continue;
            // 同种透明方块之间的内部面剔除；不同透明方块之间保留。
            if (!def.opaque && neighbor === voxel) continue;
          }

          const rect = atlasTileRect(TILE_INDEX[tileFor(def, face)]);
          const vertexStart = target.positions.length / 3;

          for (let i = 0; i < 4; i += 1) {
            const corner = face.corners[i];
            const uv = face.uvs[i];
            const brightness = def.opaque ? vertexAo(volume, px, y, pz, face, corner) : 1;

            target.positions.push(x + corner[0], y + corner[1], z + corner[2]);
            target.normals.push(face.nx, face.ny, face.nz);
            target.uvs.push(
              rect.u0 + uv[0] * (rect.u1 - rect.u0),
              rect.v0 + uv[1] * (rect.v1 - rect.v0),
            );
            target.colors.push(brightness, brightness, brightness);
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
