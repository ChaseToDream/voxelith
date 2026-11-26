import { Block, isBreakable, isLiquid } from '../core/blocks';
import { CHUNK_Y } from '../core/constants';
import type { RaycastHit } from '../core/raycast';
import type { World } from '../core/world';

export interface PlayerBounds {
  intersectsBlock(blockX: number, blockY: number, blockZ: number): boolean;
}

export function breakBlock(world: World, hit: RaycastHit | null): boolean {
  if (!hit) return false;
  if (!isBreakable(hit.blockId)) return false;
  return world.setBlock(hit.x, hit.y, hit.z, Block.AIR);
}

export function placeBlock(
  world: World,
  player: PlayerBounds,
  hit: RaycastHit | null,
  blockId: number,
): boolean {
  if (!hit) return false;
  if (hit.nx === 0 && hit.ny === 0 && hit.nz === 0) return false;

  const x = hit.x + hit.nx;
  const y = hit.y + hit.ny;
  const z = hit.z + hit.nz;

  if (y < 0 || y >= CHUNK_Y) return false;
  const target = world.getBlock(x, y, z);
  if (target !== Block.AIR && !isLiquid(target)) return false;
  if (player.intersectsBlock(x, y, z)) return false;

  return world.setBlock(x, y, z, blockId);
}
