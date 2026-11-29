import { sanitizeChests } from './chests';
import type { SerializedChests } from './chests';
import type { SerializedBrewingStands } from './brewing';
import { sanitizeDrops } from './drops';
import type { SerializedDrop } from './drops';
import type { SerializedFurnaces } from './furnaces';
import { Inventory, sanitizeSerializedInventory } from './inventory';
import type { SerializedInventory } from './inventory';
import { sanitizeVitals } from './vitals';
import type { SerializedVitals } from './vitals';
import type { SerializedXp } from './xp';

export interface SavedPlayer {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fly: boolean;
}

export interface SaveV2 {
  v: 2;
  seed: number;
  savedAt: number;
  player: SavedPlayer;
  /** 可选：0=午夜、0.25=日出、0.5=正午、0.75=日落。旧存档缺省为早晨。 */
  worldTime?: number;
  inventory: SerializedInventory;
  /** 地面掉落物；旧 v2 存档缺省为空。 */
  drops: SerializedDrop[];
  /** 储物箱内容，键为 `x,y,z`；旧 v2 缺省为空。 */
  chests: SerializedChests;
  /** 熔炉状态，键为 `x,y,z`；旧 v2 缺省为空。 */
  furnaces?: SerializedFurnaces;
  /** 酿造台状态，键为 `x,y,z`；旧 v2 缺省为空。 */
  brewing?: SerializedBrewingStands;
  /** 经验与等级；旧 v2 缺省为 0。 */
  xp?: SerializedXp;
  /** 生命/饥饿/氧气等生存数值；旧 v2 缺省为满状态。 */
  vitals?: SerializedVitals;
  edits: Record<string, Array<[number, number]>>;
}

/** 仅用于读取旧存档并迁移，不再写入。 */
interface SaveV1 {
  v: 1;
  seed: number;
  savedAt: number;
  player: SavedPlayer;
  hotbar: {
    index: number;
    slots: number[];
  };
  edits: Record<string, Array<[number, number]>>;
  worldTime?: number;
}

const STORAGE_KEY_V1 = 'voxelith:save:v1';
const STORAGE_KEY_V2 = 'voxelith:save:v2';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPlayer(value: unknown): value is SavedPlayer {
  if (!isRecord(value)) return false;
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) {
    if (!isFiniteNumber(value[key])) return false;
  }
  return typeof value.fly === 'boolean';
}

function isWorldTime(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value < 1;
}

function isEdits(value: unknown): value is Record<string, Array<[number, number]>> {
  return isRecord(value);
}

function isSaveV2(value: unknown): value is SaveV2 {
  if (!isRecord(value) || value.v !== 2) return false;
  if (!isFiniteNumber(value.seed)) return false;
  if (!isFiniteNumber(value.savedAt)) return false;
  if (!isPlayer(value.player)) return false;
  if (!isRecord(value.inventory)) return false;
  if (!isEdits(value.edits)) return false;
  if (value.worldTime !== undefined && !isWorldTime(value.worldTime)) return false;
  return true;
}

function isSaveV1(value: unknown): value is SaveV1 {
  if (!isRecord(value) || value.v !== 1) return false;
  if (!isFiniteNumber(value.seed)) return false;
  if (!isFiniteNumber(value.savedAt)) return false;
  if (!isPlayer(value.player)) return false;
  if (!isEdits(value.edits)) return false;
  if (value.worldTime !== undefined && !isWorldTime(value.worldTime)) return false;

  const hotbar = value.hotbar;
  if (!isRecord(hotbar)) return false;
  if (!Number.isInteger(hotbar.index)) return false;
  if (
    !Array.isArray(hotbar.slots) ||
    hotbar.slots.length !== 9 ||
    !hotbar.slots.every((slot) => Number.isInteger(slot))
  ) {
    return false;
  }

  return true;
}

function readRaw(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeRawV2(payload: SaveV2): boolean {
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(payload));
    return true;
  } catch (error) {
    console.warn('存档写入失败', error);
    return false;
  }
}

function normalizeV2(value: SaveV2): SaveV2 {
  return {
    v: 2,
    seed: value.seed,
    savedAt: value.savedAt,
    player: value.player,
    worldTime: value.worldTime,
    inventory: sanitizeSerializedInventory(value.inventory),
    drops: sanitizeDrops(value.drops),
    chests: sanitizeChests(value.chests),
    furnaces: value.furnaces ?? {},
    brewing: value.brewing ?? {},
    xp: value.xp,
    vitals: sanitizeVitals(value.vitals),
    edits: value.edits,
  };
}

/** 优先读 v2；没有则把 v1 迁移为 v2（保留世界、玩家、时间与编辑）。 */
export function loadSave(): SaveV2 | null {
  const rawV2 = readRaw(STORAGE_KEY_V2);
  if (isSaveV2(rawV2)) return normalizeV2(rawV2);

  const rawV1 = readRaw(STORAGE_KEY_V1);
  if (!isSaveV1(rawV1)) return null;

  const migrated: SaveV2 = {
    v: 2,
    seed: rawV1.seed,
    savedAt: rawV1.savedAt,
    player: rawV1.player,
    worldTime: rawV1.worldTime,
    inventory: Inventory.createLegacyStarter(rawV1.hotbar.index).serialize(),
    drops: [],
    chests: {},
    edits: rawV1.edits,
  };

  if (writeRawV2(migrated)) {
    try {
      localStorage.removeItem(STORAGE_KEY_V1);
    } catch {
      // 忽略隐私模式下的存储异常。
    }
  }

  return migrated;
}

export function writeSave(data: Omit<SaveV2, 'v' | 'savedAt'>): boolean {
  return writeRawV2({ v: 2, savedAt: Date.now(), ...data });
}

export function clearSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_V1);
    localStorage.removeItem(STORAGE_KEY_V2);
  } catch {
    // 忽略隐私模式下的存储异常。
  }
}
