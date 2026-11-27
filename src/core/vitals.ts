import { clamp } from './noise';

export const MAX_HEALTH = 20;
export const MAX_FOOD = 20;
export const MAX_ARMOR = 20;
export const MAX_SATURATION = 5;
export const MAX_AIR = 15;

/** 摔落超过该高度后，每多 1 格扣 1 点生命。 */
export const FALL_SAFE_DISTANCE = 3;

const EXHAUSTION_PER_POINT = 4;
const REGEN_INTERVAL = 4;
const STARVE_INTERVAL = 4;
const DROWN_INTERVAL = 1;
const DROWN_DAMAGE = 2;
const HURT_INVULNERABLE = 0.5;
/** 每点护甲抵消 4% 伤害，20 点上限即 80%。 */
const ARMOR_REDUCTION = 0.04;

export type DamageSource = 'fall' | 'drown' | 'starve' | 'mob' | 'generic';

export interface SerializedVitals {
  health: number;
  food: number;
  saturation: number;
  exhaustion: number;
  air: number;
}

export interface VitalsOptions {
  onDamage?: (amount: number, source: DamageSource) => void;
  onDeath?: (source: DamageSource) => void;
}

const DEFAULT_VITALS: SerializedVitals = {
  health: MAX_HEALTH,
  food: MAX_FOOD,
  saturation: MAX_SATURATION,
  exhaustion: 0,
  air: MAX_AIR,
};

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** 校验并规范化存档中的生存数值；死亡状态不写入存档，读档时恢复为满血。 */
export function sanitizeVitals(value: unknown): SerializedVitals {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_VITALS };

  const record = value as Record<string, unknown>;
  let health = clamp(readNumber(record.health, MAX_HEALTH), 0, MAX_HEALTH);
  if (health <= 0) health = MAX_HEALTH;

  return {
    health,
    food: clamp(readNumber(record.food, MAX_FOOD), 0, MAX_FOOD),
    saturation: clamp(
      readNumber(record.saturation, MAX_SATURATION),
      0,
      MAX_SATURATION,
    ),
    exhaustion: clamp(readNumber(record.exhaustion, 0), 0, EXHAUSTION_PER_POINT * 8),
    air: clamp(readNumber(record.air, MAX_AIR), 0, MAX_AIR),
  };
}

export function fallDamageFor(distance: number): number {
  if (!Number.isFinite(distance) || distance <= FALL_SAFE_DISTANCE) return 0;
  return Math.floor(distance - FALL_SAFE_DISTANCE);
}

/**
 * 生存数值：生命、饥饿、饱和度、护甲、氧气。
 * 负责自然恢复、饥饿消耗、溺水与掉血，以及护甲减伤。
 */
export class Vitals {
  health = MAX_HEALTH;
  food = MAX_FOOD;
  saturation = MAX_SATURATION;
  air = MAX_AIR;
  armor = 0;
  dead = false;

  private exhaustion = 0;
  private regenTimer = 0;
  private starveTimer = 0;
  private drownTimer = 0;
  private invulnerable = 0;
  private readonly options: VitalsOptions;

  constructor(saved?: unknown, options: VitalsOptions = {}) {
    this.options = options;
    if (saved !== undefined) this.restore(saved);
  }

  setArmor(points: number): void {
    this.armor = clamp(Number.isFinite(points) ? Math.round(points) : 0, 0, MAX_ARMOR);
  }

  /** 疾跑、行走、挖掘等行为累积消耗，满 4 点消耗 1 点饱和度或饥饿值。 */
  addExhaustion(amount: number): void {
    if (this.dead || !Number.isFinite(amount) || amount <= 0) return;
    this.exhaustion += amount;

    while (this.exhaustion >= EXHAUSTION_PER_POINT) {
      this.exhaustion -= EXHAUSTION_PER_POINT;
      if (this.saturation > 0) {
        this.saturation = Math.max(0, this.saturation - 1);
      } else if (this.food > 0) {
        this.food = Math.max(0, this.food - 1);
      }
    }
  }

  update(dt: number, headInWater: boolean): void {
    if (this.dead || !(dt > 0)) return;
    const step = Math.min(dt, 0.1);

    if (this.invulnerable > 0) {
      this.invulnerable = Math.max(0, this.invulnerable - step);
    }

    if (headInWater) {
      this.air = Math.max(0, this.air - step);
      if (this.air <= 0) {
        this.drownTimer += step;
        while (this.drownTimer >= DROWN_INTERVAL) {
          this.drownTimer -= DROWN_INTERVAL;
          this.damage(DROWN_DAMAGE, 'drown', true);
        }
      }
    } else {
      this.air = Math.min(MAX_AIR, this.air + step * 4);
      this.drownTimer = 0;
    }

    if (this.food <= 0) {
      this.regenTimer = 0;
      this.starveTimer += step;
      while (this.starveTimer >= STARVE_INTERVAL) {
        this.starveTimer -= STARVE_INTERVAL;
        this.damage(1, 'starve', true);
      }
    } else {
      this.starveTimer = 0;
      if (this.food >= 18 && this.health < MAX_HEALTH) {
        this.regenTimer += step;
        while (this.regenTimer >= REGEN_INTERVAL) {
          this.regenTimer -= REGEN_INTERVAL;
          this.heal(1);
          this.addExhaustion(2);
        }
      } else {
        this.regenTimer = 0;
      }
    }
  }

  /** 返回实际扣除的生命值；护甲减伤对溺水/饥饿等伤害无效。 */
  damage(
    amount: number,
    source: DamageSource = 'generic',
    bypassArmor = false,
  ): number {
    if (this.dead || !(amount > 0) || this.invulnerable > 0) return 0;

    const reduced = bypassArmor
      ? amount
      : amount * (1 - Math.min(MAX_ARMOR, this.armor) * ARMOR_REDUCTION);
    const actual = Math.min(this.health, Math.max(0, reduced));
    if (actual <= 0) return 0;

    this.health = Math.max(0, this.health - actual);
    this.invulnerable = HURT_INVULNERABLE;
    this.options.onDamage?.(actual, source);

    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      this.options.onDeath?.(source);
    }
    return actual;
  }

  heal(amount: number): number {
    if (this.dead || !(amount > 0)) return 0;
    const before = this.health;
    this.health = Math.min(MAX_HEALTH, this.health + amount);
    return this.health - before;
  }

  /** 食物入口：饥饿值已满时返回 false，由调用方决定是否消耗物品。 */
  eat(hunger: number, saturation: number): boolean {
    if (this.dead || this.food >= MAX_FOOD) return false;
    this.food = Math.min(MAX_FOOD, this.food + Math.max(0, hunger));
    this.saturation = Math.min(
      MAX_SATURATION,
      this.saturation + Math.max(0, saturation),
    );
    return true;
  }

  reset(): void {
    this.health = MAX_HEALTH;
    this.food = MAX_FOOD;
    this.saturation = MAX_SATURATION;
    this.air = MAX_AIR;
    this.exhaustion = 0;
    this.regenTimer = 0;
    this.starveTimer = 0;
    this.drownTimer = 0;
    this.invulnerable = 0;
    this.dead = false;
  }

  restore(value: unknown): void {
    const data = sanitizeVitals(value);
    this.health = data.health;
    this.food = data.food;
    this.saturation = data.saturation;
    this.exhaustion = data.exhaustion;
    this.air = data.air;
    this.regenTimer = 0;
    this.starveTimer = 0;
    this.drownTimer = 0;
    this.invulnerable = 0;
    this.dead = false;
  }

  serialize(): SerializedVitals {
    return {
      health: this.health,
      food: this.food,
      saturation: this.saturation,
      exhaustion: this.exhaustion,
      air: this.air,
    };
  }
}
