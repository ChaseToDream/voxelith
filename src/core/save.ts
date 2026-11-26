export interface SavedPlayer {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fly: boolean;
}

export interface SavedHotbar {
  index: number;
  slots: number[];
}

export interface SaveV1 {
  v: 1;
  seed: number;
  savedAt: number;
  player: SavedPlayer;
  hotbar: SavedHotbar;
  edits: Record<string, Array<[number, number]>>;
  /** 可选：0=午夜、0.25=日出、0.5=正午、0.75=日落。旧存档缺省为早晨。 */
  worldTime?: number;
}

const STORAGE_KEY = 'voxelith:save:v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isSaveV1(value: unknown): value is SaveV1 {
  if (!isRecord(value) || value.v !== 1) return false;
  if (!isFiniteNumber(value.seed)) return false;
  if (!isFiniteNumber(value.savedAt)) return false;

  const player = value.player;
  if (!isRecord(player)) return false;
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) {
    if (!isFiniteNumber(player[key])) return false;
  }
  if (typeof player.fly !== 'boolean') return false;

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

  if (!isRecord(value.edits)) return false;

  if (value.worldTime !== undefined) {
    if (!isFiniteNumber(value.worldTime)) return false;
    if (value.worldTime < 0 || value.worldTime >= 1) return false;
  }

  return true;
}

export function loadSave(): SaveV1 | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSaveV1(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeSave(data: Omit<SaveV1, 'v' | 'savedAt'>): boolean {
  try {
    const payload: SaveV1 = { v: 1, savedAt: Date.now(), ...data };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch (error) {
    console.warn('存档写入失败', error);
    return false;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 忽略隐私模式下的存储异常。
  }
}
