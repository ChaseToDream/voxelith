import { Block, isSolid } from './blocks';
import { MAX_DELTA } from './constants';
import { Item } from './itemIds';
import { raycastVoxels } from './raycast';

export type MobType = 'pig' | 'zombie';

export interface Mob {
  id: number;
  type: MobType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  health: number;
  maxHealth: number;
  hurtTime: number;
  attackCooldown: number;
  wanderTimer: number;
  wanderYaw: number;
  age: number;
  burning: boolean;
  dead: boolean;
}

export interface MobWorld {
  getBlock(x: number, y: number, z: number): number;
}

export interface MobPlayer {
  x: number;
  y: number;
  z: number;
}

export interface MobHooks {
  onDrop?: (itemId: number, count: number, x: number, y: number, z: number) => void;
  onXp?: (value: number, x: number, y: number, z: number) => void;
  onAttackPlayer?: (damage: number, mob: Mob) => void;
}

export interface MobHit {
  mob: Mob;
  distance: number;
}

const GRAVITY = 26;
const MAX_FALL_SPEED = 20;
const COLLISION_EPSILON = 1e-4;

const MOB_SIZE: Readonly<Record<MobType, { width: number; height: number; speed: number; health: number }>> = {
  pig: { width: 0.7, height: 0.8, speed: 1.1, health: 10 },
  zombie: { width: 0.6, height: 1.8, speed: 2.1, health: 20 },
};

/** 猪与僵尸：重力、实体碰撞、简单游荡/追击 AI、受击与掉落。 */
export class MobSystem {
  readonly mobs: Mob[] = [];
  /** 玩家手持剑的抢夺等级，影响击杀掉落。 */
  lootingLevel = 0;
  private nextId = 1;

  setLooting(level: number): void {
    this.lootingLevel = Math.max(0, Math.min(3, Math.floor(level)));
  }

  spawn(type: MobType, x: number, y: number, z: number): Mob {
    const size = MOB_SIZE[type];
    const mob: Mob = {
      id: this.nextId,
      type,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.random() * Math.PI * 2,
      health: size.health,
      maxHealth: size.health,
      hurtTime: 0,
      attackCooldown: 0,
      wanderTimer: 0,
      wanderYaw: Math.random() * Math.PI * 2,
      age: 0,
      burning: false,
      dead: false,
    };
    this.nextId += 1;
    this.mobs.push(mob);
    return mob;
  }

  clear(): void {
    this.mobs.length = 0;
  }

  update(dt: number, world: MobWorld, player: MobPlayer, daylight: number): void {
    if (!(dt > 0)) return;
    const step = Math.min(dt, MAX_DELTA);

    for (let index = this.mobs.length - 1; index >= 0; index -= 1) {
      const mob = this.mobs[index];
      mob.age += step;
      mob.hurtTime = Math.max(0, mob.hurtTime - step);
      mob.attackCooldown = Math.max(0, mob.attackCooldown - step);

      if (mob.type === 'zombie') {
        this.updateZombie(mob, step, world, player, daylight);
      } else {
        this.updatePig(mob, step, world);
      }

      const far = Math.hypot(mob.x - player.x, mob.z - player.z) > 64;
      if (mob.dead || mob.y < -8 || far) {
        this.mobs.splice(index, 1);
      }
    }
  }

  private updatePig(mob: Mob, step: number, world: MobWorld): void {
    mob.wanderTimer -= step;
    if (mob.wanderTimer <= 0) {
      mob.wanderTimer = 1.5 + Math.random() * 3.5;
      mob.wanderYaw = Math.random() * Math.PI * 2;
    }

    const speed = MOB_SIZE.pig.speed;
    mob.vx = Math.sin(mob.wanderYaw) * speed;
    mob.vz = Math.cos(mob.wanderYaw) * speed;
    mob.yaw = mob.wanderYaw;
    this.physics(mob, step, world);
  }

  private updateZombie(
    mob: Mob,
    step: number,
    world: MobWorld,
    player: MobPlayer,
    daylight: number,
  ): void {
    const dx = player.x - mob.x;
    const dz = player.z - mob.z;
    const distance = Math.hypot(dx, dz);

    if (daylight > 0.62) {
      mob.burning = true;
      mob.health -= 1.5 * step;
      if (mob.health <= 0) {
        this.kill(mob);
        return;
      }
    } else {
      mob.burning = false;
    }

    if (distance < 24 && distance > 0.01) {
      mob.yaw = Math.atan2(dx, dz);
      const speed = MOB_SIZE.zombie.speed;
      mob.vx = (dx / distance) * speed;
      mob.vz = (dz / distance) * speed;
    } else {
      mob.wanderTimer -= step;
      if (mob.wanderTimer <= 0) {
        mob.wanderTimer = 2 + Math.random() * 4;
        mob.wanderYaw = Math.random() * Math.PI * 2;
      }
      mob.vx = Math.sin(mob.wanderYaw) * 0.6;
      mob.vz = Math.cos(mob.wanderYaw) * 0.6;
      mob.yaw = mob.wanderYaw;
    }

    if (distance < 1.6 && mob.attackCooldown <= 0) {
      const eyeY = mob.y + 1.6;
      const targetY = player.y + 0.9;
      const sight = raycastVoxels(
        world,
        mob.x,
        eyeY,
        mob.z,
        player.x - mob.x,
        targetY - eyeY,
        player.z - mob.z,
        2,
      );
      if (!sight || sight.distance > distance - 0.35) {
        mob.attackCooldown = 1.1;
        this.hooks.onAttackPlayer?.(3, mob);
      }
    }

    this.physics(mob, step, world);
  }

  private physics(mob: Mob, step: number, world: MobWorld): void {
    mob.vy -= GRAVITY * step;
    if (mob.vy < -MAX_FALL_SPEED) mob.vy = -MAX_FALL_SPEED;

    const size = MOB_SIZE[mob.type];
    const beforeX = mob.x;
    const beforeZ = mob.z;
    const beforeY = mob.y;
    let blockedX = false;
    let blockedZ = false;

    mob.x += mob.vx * step;
    if (this.collides(world, mob)) {
      mob.x = beforeX;
      blockedX = true;
    }

    mob.z += mob.vz * step;
    if (this.collides(world, mob)) {
      mob.z = beforeZ;
      blockedZ = true;
    }

    mob.y += mob.vy * step;
    if (this.collides(world, mob)) {
      mob.y = beforeY;
      mob.vy = 0;
    }

    const grounded = this.collidesBox(
      world,
      mob.x,
      mob.y - 0.06,
      mob.z,
      size.width,
      size.height,
    );
    if (grounded && (blockedX || blockedZ) && mob.vy === 0) {
      // 被 1 格台阶挡住时尝试跳跃
      mob.vy = 6.2;
    }
  }

  private collides(world: MobWorld, mob: Mob): boolean {
    const size = MOB_SIZE[mob.type];
    return this.collidesBox(world, mob.x, mob.y, mob.z, size.width, size.height);
  }

  private collidesBox(
    world: MobWorld,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
  ): boolean {
    const half = width / 2;
    const minX = Math.floor(x - half + COLLISION_EPSILON);
    const maxX = Math.floor(x + half - COLLISION_EPSILON);
    const minY = Math.floor(y + COLLISION_EPSILON);
    const maxY = Math.floor(y + height - COLLISION_EPSILON);
    const minZ = Math.floor(z - half + COLLISION_EPSILON);
    const maxZ = Math.floor(z + half - COLLISION_EPSILON);

    for (let blockY = minY; blockY <= maxY; blockY += 1) {
      for (let blockZ = minZ; blockZ <= maxZ; blockZ += 1) {
        for (let blockX = minX; blockX <= maxX; blockX += 1) {
          if (isSolid(world.getBlock(blockX, blockY, blockZ))) return true;
        }
      }
    }
    return false;
  }

  /** 昼夜刷怪：白天猪，夜晚僵尸；尽量生成在玩家 10–24 格外的地面。 */
  trySpawn(world: MobWorld, player: MobPlayer, daylight: number): void {
    const pigs = this.mobs.filter((mob) => mob.type === 'pig').length;
    const zombies = this.mobs.filter((mob) => mob.type === 'zombie').length;
    const wantZombie = daylight < 0.35 && zombies < 8;
    const wantPig = daylight > 0.62 && pigs < 6;
    if (!wantZombie && !wantPig) return;
    if (this.mobs.length >= 14) return;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 10 + Math.random() * 14;
      const x = Math.floor(player.x + Math.sin(angle) * distance);
      const z = Math.floor(player.z + Math.cos(angle) * distance);

      let groundY = -1;
      for (let y = 63; y > 1; y -= 1) {
        if (!isSolid(world.getBlock(x, y, z))) continue;
        if (isSolid(world.getBlock(x, y + 1, z))) continue;
        groundY = y;
        break;
      }
      if (groundY < 0) continue;

      const groundBlock = world.getBlock(x, groundY, z);
      const type: MobType = wantZombie ? 'zombie' : 'pig';
      if (type === 'pig' && groundBlock !== Block.GRASS) continue;
      if (type === 'zombie' && groundBlock === Block.WATER) continue;

      const mob = this.spawn(type, x + 0.5, groundY + 1, z + 0.5);
      if (this.collides(world, mob)) {
        this.mobs.pop();
        continue;
      }
      return;
    }
  }

  /** 射线与所有生物 AABB 求交，返回最近命中。 */
  raycast(
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    maxDistance: number,
  ): MobHit | null {
    const length = Math.hypot(dirX, dirY, dirZ);
    if (length === 0) return null;
    const dx = dirX / length;
    const dy = dirY / length;
    const dz = dirZ / length;

    let best: MobHit | null = null;
    for (const mob of this.mobs) {
      if (mob.dead) continue;
      const size = MOB_SIZE[mob.type];
      const half = size.width / 2;
      const distance = rayAabb(
        originX,
        originY,
        originZ,
        dx,
        dy,
        dz,
        mob.x - half,
        mob.y,
        mob.z - half,
        mob.x + half,
        mob.y + size.height,
        mob.z + half,
      );
      if (distance === null || distance > maxDistance) continue;
      if (!best || distance < best.distance) best = { mob, distance };
    }
    return best;
  }

  /** 对生物造成伤害；返回是否击杀。距离过近的连续攻击会被无敌帧忽略。 */
  damage(
    mob: Mob,
    amount: number,
    knockbackX: number,
    knockbackZ: number,
    knockbackStrength = 5.5,
  ): boolean {
    if (mob.dead || !(amount > 0)) return false;
    if (mob.hurtTime > 0) return false;

    mob.health -= amount;
    mob.hurtTime = 0.35;
    const length = Math.hypot(knockbackX, knockbackZ) || 1;
    mob.vx += (knockbackX / length) * knockbackStrength;
    mob.vz += (knockbackZ / length) * knockbackStrength;
    if (mob.health <= 0) {
      this.kill(mob);
      return true;
    }
    return false;
  }

  private kill(mob: Mob): void {
    if (mob.dead) return;
    mob.dead = true;
    mob.health = 0;
    const lootingBonus =
      this.lootingLevel > 0
        ? Math.floor(Math.random() * (this.lootingLevel + 1))
        : 0;
    if (mob.type === 'pig') {
      this.hooks.onDrop?.(
        Item.RAW_PORKCHOP,
        1 + Math.floor(Math.random() * 2) + lootingBonus,
        mob.x,
        mob.y + 0.5,
        mob.z,
      );
      this.hooks.onXp?.(1 + Math.floor(Math.random() * 3), mob.x, mob.y + 0.5, mob.z);
    } else {
      if (Math.random() < 0.75) {
        this.hooks.onDrop?.(
          Item.ROTTEN_FLESH,
          1 + Math.floor(Math.random() * 2) + lootingBonus,
          mob.x,
          mob.y + 0.5,
          mob.z,
        );
      }
      this.hooks.onXp?.(5, mob.x, mob.y + 0.5, mob.z);
    }
  }

  private readonly hooks: MobHooks;

  constructor(hooks: MobHooks = {}) {
    this.hooks = hooks;
  }
}

function rayAabb(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number | null {
  let tMin = 0;
  let tMax = Number.POSITIVE_INFINITY;

  const axes: ReadonlyArray<readonly [number, number, number, number]> = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];

  for (const [origin, dir, min, max] of axes) {
    if (Math.abs(dir) < 1e-8) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const inv = 1 / dir;
    let t1 = (min - origin) * inv;
    let t2 = (max - origin) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin;
}
