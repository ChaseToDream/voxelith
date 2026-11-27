import { isSolid } from './blocks';
import { MAX_DELTA } from './constants';

export const MAX_XP_ORBS = 128;
export const XP_ORB_HALF_SIZE = 0.1;
export const XP_PICKUP_RADIUS = 1;
export const XP_MAGNET_RADIUS = 4;
export const XP_MAGNET_SPEED = 10;

const GRAVITY = 18;
const MAX_FALL_SPEED = 12;
const COLLISION_EPSILON = 1e-4;

export interface XpOrb {
  id: number;
  value: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  phase: number;
  magnetized: boolean;
}

export interface XpWorld {
  getBlock(x: number, y: number, z: number): number;
}

export interface XpPlayer {
  x: number;
  y: number;
  z: number;
}

/** 经验球：重力、落地、磁吸与拾取；不写入存档。 */
export class XpOrbSystem {
  readonly orbs: XpOrb[] = [];
  private nextId = 1;

  spawn(value: number, x: number, y: number, z: number): XpOrb | null {
    if (!Number.isFinite(value) || value <= 0) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;

    if (this.orbs.length >= MAX_XP_ORBS) this.orbs.shift();

    const orb: XpOrb = {
      id: this.nextId,
      value: Math.max(1, Math.floor(value)),
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 1.6,
      vy: 2,
      vz: (Math.random() - 0.5) * 1.6,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      magnetized: false,
    };
    this.nextId += 1;
    this.orbs.push(orb);
    return orb;
  }

  /** 返回本帧拾取的经验值。 */
  update(
    dt: number,
    world: XpWorld,
    player: XpPlayer,
    collect: (value: number) => void,
  ): number {
    if (!(dt > 0)) return 0;
    const step = Math.min(dt, MAX_DELTA);
    const centerY = player.y + 0.9;
    let collected = 0;

    for (let index = this.orbs.length - 1; index >= 0; index -= 1) {
      const orb = this.orbs[index];
      orb.age += step;

      const dx = player.x - orb.x;
      const dy = centerY - orb.y;
      const dz = player.z - orb.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (!orb.magnetized && distSq <= XP_MAGNET_RADIUS * XP_MAGNET_RADIUS) {
        orb.magnetized = true;
      }

      if (orb.magnetized) {
        const distance = Math.sqrt(distSq);
        if (distance <= XP_PICKUP_RADIUS) {
          collect(orb.value);
          collected += orb.value;
          this.orbs.splice(index, 1);
          continue;
        }

        const travel = XP_MAGNET_SPEED * step;
        const ratio = Math.min(1, travel / Math.max(distance, 0.0001));
        orb.x += dx * ratio;
        orb.y += dy * ratio;
        orb.z += dz * ratio;

        const remaining =
          (player.x - orb.x) ** 2 +
          (centerY - orb.y) ** 2 +
          (player.z - orb.z) ** 2;
        if (remaining <= XP_PICKUP_RADIUS * XP_PICKUP_RADIUS) {
          collect(orb.value);
          collected += orb.value;
          this.orbs.splice(index, 1);
        }
        continue;
      }

      this.move(orb, world, step);
    }

    return collected;
  }

  clear(): void {
    this.orbs.length = 0;
  }

  private move(orb: XpOrb, world: XpWorld, step: number): void {
    orb.vy -= GRAVITY * step;
    if (orb.vy < -MAX_FALL_SPEED) orb.vy = -MAX_FALL_SPEED;

    orb.x += orb.vx * step;
    if (this.collides(world, orb.x, orb.y, orb.z)) {
      orb.x -= orb.vx * step;
      orb.vx = 0;
    }

    orb.z += orb.vz * step;
    if (this.collides(world, orb.x, orb.y, orb.z)) {
      orb.z -= orb.vz * step;
      orb.vz = 0;
    }

    orb.y += orb.vy * step;
    if (this.collides(world, orb.x, orb.y, orb.z)) {
      orb.y -= orb.vy * step;
      if (orb.vy < 0) {
        orb.vy = 0;
        orb.vx *= 0.82;
        orb.vz *= 0.82;
      } else {
        orb.vy = 0;
      }
    }
  }

  private collides(world: XpWorld, x: number, y: number, z: number): boolean {
    const minX = Math.floor(x - XP_ORB_HALF_SIZE + COLLISION_EPSILON);
    const maxX = Math.floor(x + XP_ORB_HALF_SIZE - COLLISION_EPSILON);
    const minY = Math.floor(y - XP_ORB_HALF_SIZE + COLLISION_EPSILON);
    const maxY = Math.floor(y + XP_ORB_HALF_SIZE - COLLISION_EPSILON);
    const minZ = Math.floor(z - XP_ORB_HALF_SIZE + COLLISION_EPSILON);
    const maxZ = Math.floor(z + XP_ORB_HALF_SIZE - COLLISION_EPSILON);

    for (let blockY = minY; blockY <= maxY; blockY += 1) {
      for (let blockZ = minZ; blockZ <= maxZ; blockZ += 1) {
        for (let blockX = minX; blockX <= maxX; blockX += 1) {
          if (isSolid(world.getBlock(blockX, blockY, blockZ))) return true;
        }
      }
    }
    return false;
  }
}
