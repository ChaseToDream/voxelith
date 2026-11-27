import { Block } from './blocks';
import { blockIndex } from './chunk';
import {
  CHUNK_VOLUME,
  CHUNK_X,
  CHUNK_Y,
  CHUNK_Z,
  SAND_LEVEL,
  WATER_LEVEL,
} from './constants';
import { hash2, terrainHeight } from './noise';

const TREE_CELL = 5;
const TREE_CHANCE = 0.35;
const TREE_CANOPY_RADIUS = 2;

interface Tree {
  worldX: number;
  worldZ: number;
  groundY: number;
  height: number;
}

/** 遍历可能影响本区块的树。结果与区块坐标无关，仅由种子和世界格决定。 */
function collectTrees(cx: number, cz: number, seed: number): Tree[] {
  const startX = cx * CHUNK_X;
  const startZ = cz * CHUNK_Z;
  const minX = startX - TREE_CANOPY_RADIUS;
  const maxX = startX + CHUNK_X - 1 + TREE_CANOPY_RADIUS;
  const minZ = startZ - TREE_CANOPY_RADIUS;
  const maxZ = startZ + CHUNK_Z - 1 + TREE_CANOPY_RADIUS;

  const cellMinX = Math.floor(minX / TREE_CELL) - 1;
  const cellMaxX = Math.floor(maxX / TREE_CELL) + 1;
  const cellMinZ = Math.floor(minZ / TREE_CELL) - 1;
  const cellMaxZ = Math.floor(maxZ / TREE_CELL) + 1;

  const trees: Tree[] = [];

  for (let cellZ = cellMinZ; cellZ <= cellMaxZ; cellZ += 1) {
    for (let cellX = cellMinX; cellX <= cellMaxX; cellX += 1) {
      if (hash2(cellX, cellZ, seed ^ 0x51ed270b) / 4294967295 >= TREE_CHANCE) continue;

      const offsetX = hash2(cellX, cellZ, seed ^ 0x1a2b3c4d) % TREE_CELL;
      const offsetZ = hash2(cellX, cellZ, seed ^ 0x5e6f7a8b) % TREE_CELL;
      const worldX = cellX * TREE_CELL + offsetX;
      const worldZ = cellZ * TREE_CELL + offsetZ;

      if (worldX < minX || worldX > maxX || worldZ < minZ || worldZ > maxZ) continue;

      const groundY = terrainHeight(worldX, worldZ, seed);
      if (groundY <= SAND_LEVEL) continue;

      const height = 4 + (hash2(worldX, worldZ, seed ^ 0x77aa33cc) % 3);
      trees.push({ worldX, worldZ, groundY, height });
    }
  }

  return trees;
}

function placeLeaf(data: Uint8Array, cx: number, cz: number, worldX: number, y: number, worldZ: number): void {
  const localX = worldX - cx * CHUNK_X;
  const localZ = worldZ - cz * CHUNK_Z;
  if (localX < 0 || localX >= CHUNK_X || localZ < 0 || localZ >= CHUNK_Z) return;
  if (y < 0 || y >= CHUNK_Y) return;

  const index = blockIndex(localX, y, localZ);
  if (data[index] === Block.AIR) data[index] = Block.LEAVES;
}

function placeLog(data: Uint8Array, cx: number, cz: number, worldX: number, y: number, worldZ: number): void {
  const localX = worldX - cx * CHUNK_X;
  const localZ = worldZ - cz * CHUNK_Z;
  if (localX < 0 || localX >= CHUNK_X || localZ < 0 || localZ >= CHUNK_Z) return;
  if (y < 0 || y >= CHUNK_Y) return;
  data[blockIndex(localX, y, localZ)] = Block.LOG;
}

function placeTree(data: Uint8Array, cx: number, cz: number, tree: Tree): void {
  const top = tree.groundY + tree.height;

  for (let y = tree.groundY + 1; y <= top; y += 1) {
    placeLog(data, cx, cz, tree.worldX, y, tree.worldZ);
  }

  for (let dy = -1; dy <= 1; dy += 1) {
    const y = top + dy;
    const radius = dy === 1 ? 1 : TREE_CANOPY_RADIUS;
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let dz = -radius; dz <= radius; dz += 1) {
        if (Math.abs(dx) === radius && Math.abs(dz) === radius) continue;
        placeLeaf(data, cx, cz, tree.worldX + dx, y, tree.worldZ + dz);
      }
    }
  }
}

/** 生成一个区块的体素数据（纯函数，可在 Worker 中运行）。 */
export function generateChunkData(cx: number, cz: number, seed: number): Uint8Array {
  const data = new Uint8Array(CHUNK_VOLUME);

  for (let localZ = 0; localZ < CHUNK_Z; localZ += 1) {
    const worldZ = cz * CHUNK_Z + localZ;
    for (let localX = 0; localX < CHUNK_X; localX += 1) {
      const worldX = cx * CHUNK_X + localX;
      const height = terrainHeight(worldX, worldZ, seed);
      const sandy = height < SAND_LEVEL;

      for (let y = 0; y <= height; y += 1) {
        let id: number;
        if (y === 0) id = Block.BEDROCK;
        else if (y === height) id = sandy ? Block.SAND : Block.GRASS;
        else if (y >= height - 2) id = sandy ? Block.SAND : Block.DIRT;
        else id = Block.STONE;

        data[blockIndex(localX, y, localZ)] = id;
      }

      if (height < WATER_LEVEL) {
        for (let y = height + 1; y <= WATER_LEVEL; y += 1) {
          data[blockIndex(localX, y, localZ)] = Block.WATER;
        }
      }
    }
  }

  generateOres(data, cx, cz, seed);

  const trees = collectTrees(cx, cz, seed);
  for (const tree of trees) {
    placeTree(data, cx, cz, tree);
  }

  return data;
}

interface OreSpec {
  blockId: number;
  attempts: number;
  minY: number;
  maxY: number;
  size: number;
}

const ORES: readonly OreSpec[] = [
  { blockId: Block.COAL_ORE, attempts: 12, minY: 6, maxY: 42, size: 8 },
  { blockId: Block.IRON_ORE, attempts: 9, minY: 4, maxY: 34, size: 6 },
  { blockId: Block.GOLD_ORE, attempts: 2, minY: 3, maxY: 22, size: 4 },
  { blockId: Block.DIAMOND_ORE, attempts: 1, minY: 2, maxY: 15, size: 4 },
  { blockId: Block.REDSTONE_ORE, attempts: 3, minY: 2, maxY: 16, size: 5 },
  { blockId: Block.LAPIS_ORE, attempts: 2, minY: 4, maxY: 24, size: 4 },
];

/** 每个区块独立生成矿脉；只在石头中替换，避免破坏地表与水体。 */
function generateOres(data: Uint8Array, cx: number, cz: number, seed: number): void {
  const random = mulberry32(hash2(cx, cz, seed ^ 0x2f6e2b1) >>> 0);

  for (const ore of ORES) {
    for (let attempt = 0; attempt < ore.attempts; attempt += 1) {
      let x = Math.floor(random() * CHUNK_X);
      let z = Math.floor(random() * CHUNK_Z);
      const span = Math.max(1, ore.maxY - ore.minY);
      let y = ore.minY + Math.floor(random() * span);
      const count = 3 + Math.floor(random() * ore.size);

      for (let step = 0; step < count; step += 1) {
        if (x >= 0 && x < CHUNK_X && z >= 0 && z < CHUNK_Z && y > 0 && y < CHUNK_Y) {
          const index = blockIndex(x, y, z);
          if (data[index] === Block.STONE) data[index] = ore.blockId;
        }

        const direction = Math.floor(random() * 6);
        if (direction === 0) x += 1;
        else if (direction === 1) x -= 1;
        else if (direction === 2) y += 1;
        else if (direction === 3) y -= 1;
        else if (direction === 4) z += 1;
        else z -= 1;
      }
    }
  }
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
