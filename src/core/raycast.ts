import { isLiquid, isSolid } from './blocks';
import { CHUNK_Y } from './constants';

export interface VoxelSource {
  getBlock(x: number, y: number, z: number): number;
}

export interface RaycastHit {
  x: number;
  y: number;
  z: number;
  blockId: number;
  nx: number;
  ny: number;
  nz: number;
  distance: number;
}

/**
 * Amanatides & Woo 体素 DDA。返回第一个实心方块与进入面的法线。
 * 不使用 Three.js Raycaster 对区块网格求交。
 */
export function raycastVoxels(
  source: VoxelSource,
  originX: number,
  originY: number,
  originZ: number,
  directionX: number,
  directionY: number,
  directionZ: number,
  maxDistance: number,
): RaycastHit | null {
  const length = Math.hypot(directionX, directionY, directionZ);
  if (length === 0) return null;

  const dx = directionX / length;
  const dy = directionY / length;
  const dz = directionZ / length;

  let x = Math.floor(originX);
  let y = Math.floor(originY);
  let z = Math.floor(originZ);

  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const stepZ = Math.sign(dz);

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Number.POSITIVE_INFINITY;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Number.POSITIVE_INFINITY;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Number.POSITIVE_INFINITY;

  let tMaxX =
    stepX > 0
      ? (x + 1 - originX) / dx
      : stepX < 0
        ? (x - originX) / dx
        : Number.POSITIVE_INFINITY;
  let tMaxY =
    stepY > 0
      ? (y + 1 - originY) / dy
      : stepY < 0
        ? (y - originY) / dy
        : Number.POSITIVE_INFINITY;
  let tMaxZ =
    stepZ > 0
      ? (z + 1 - originZ) / dz
      : stepZ < 0
        ? (z - originZ) / dz
        : Number.POSITIVE_INFINITY;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let distance = 0;

  for (let i = 0; i < 256; i += 1) {
    if (y < 0 || y >= CHUNK_Y) return null;

    const blockId = source.getBlock(x, y, z);
    if (isSolid(blockId)) {
      return { x, y, z, blockId, nx, ny, nz, distance };
    }

    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      x += stepX;
      distance = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY <= tMaxZ) {
      y += stepY;
      distance = tMaxY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      distance = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }

    if (distance > maxDistance) return null;
  }

  return null;
}

/** 液体专用 DDA：用于玻璃瓶装水，命中第一个水/液体方块。 */
export function raycastLiquids(
  source: VoxelSource,
  originX: number,
  originY: number,
  originZ: number,
  directionX: number,
  directionY: number,
  directionZ: number,
  maxDistance: number,
): RaycastHit | null {
  const length = Math.hypot(directionX, directionY, directionZ);
  if (length === 0) return null;

  const dx = directionX / length;
  const dy = directionY / length;
  const dz = directionZ / length;

  let x = Math.floor(originX);
  let y = Math.floor(originY);
  let z = Math.floor(originZ);

  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const stepZ = Math.sign(dz);

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Number.POSITIVE_INFINITY;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Number.POSITIVE_INFINITY;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Number.POSITIVE_INFINITY;

  let tMaxX =
    stepX > 0
      ? (x + 1 - originX) / dx
      : stepX < 0
        ? (x - originX) / dx
        : Number.POSITIVE_INFINITY;
  let tMaxY =
    stepY > 0
      ? (y + 1 - originY) / dy
      : stepY < 0
        ? (y - originY) / dy
        : Number.POSITIVE_INFINITY;
  let tMaxZ =
    stepZ > 0
      ? (z + 1 - originZ) / dz
      : stepZ < 0
        ? (z - originZ) / dz
        : Number.POSITIVE_INFINITY;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let distance = 0;

  for (let i = 0; i < 256; i += 1) {
    if (y < 0 || y >= CHUNK_Y) return null;

    const blockId = source.getBlock(x, y, z);
    if (isLiquid(blockId)) {
      return { x, y, z, blockId, nx, ny, nz, distance };
    }
    if (isSolid(blockId)) return null;

    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      x += stepX;
      distance = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY <= tMaxZ) {
      y += stepY;
      distance = tMaxY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      distance = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }

    if (distance > maxDistance) return null;
  }

  return null;
}
