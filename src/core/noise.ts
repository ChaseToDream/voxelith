import {
  MAX_TERRAIN_HEIGHT,
  MIN_TERRAIN_HEIGHT,
  NOISE_AMPLITUDE,
  NOISE_BASE_HEIGHT,
} from './constants';

/** 32 位整数哈希，跨 Worker/主线程一致。 */
export function hash2(x: number, z: number, seed: number): number {
  let h = seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function hashFloat(x: number, z: number, seed: number): number {
  return hash2(x, z, seed) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** 2D value noise，返回 0..1。 */
export function valueNoise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hashFloat(ix, iz, seed);
  const b = hashFloat(ix + 1, iz, seed);
  const c = hashFloat(ix, iz + 1, seed);
  const d = hashFloat(ix + 1, iz + 1, seed);

  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fz;
}

/** 分形噪声，返回 0..1。 */
export function fbm2(x: number, z: number, seed: number, octaves = 4): number {
  let amplitude = 0.5;
  let frequency = 1;
  let sum = 0;
  let total = 0;

  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise2(x * frequency, z * frequency, seed + i * 1013) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }

  return total > 0 ? sum / total : 0;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** 地表高度仅由世界坐标与种子决定，主线程与 Worker 均可调用。 */
export function terrainHeight(worldX: number, worldZ: number, seed: number): number {
  const noise = fbm2(worldX * 0.012, worldZ * 0.012, seed, 4);
  const height = NOISE_BASE_HEIGHT + (noise * 2 - 1) * NOISE_AMPLITUDE;
  return clamp(Math.round(height), MIN_TERRAIN_HEIGHT, MAX_TERRAIN_HEIGHT);
}

/** 用于树木等装饰的稳定伪随机，返回 0..1。 */
export function columnRandom(worldX: number, worldZ: number, seed: number, salt: number): number {
  return hashFloat(worldX, worldZ, seed ^ Math.imul(salt, 0x9e3779b1));
}

export function createSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}
