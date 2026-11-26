import * as THREE from 'three';
import type { TileRect } from '../core/atlasLayout';
import { DROP_SIZE, MAX_DROPS } from '../core/drops';
import type { Drop } from '../core/drops';
import { ITEMS } from '../core/items';
import type { Atlas } from './atlas';

interface DropBucket {
  mesh: THREE.InstancedMesh;
  items: Drop[];
}

function remapUv(geometry: THREE.BoxGeometry, rect: TileRect): void {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const du = rect.u1 - rect.u0;
  const dv = rect.v1 - rect.v0;
  for (let index = 0; index < uv.count; index += 1) {
    uv.setXY(
      index,
      rect.u0 + uv.getX(index) * du,
      rect.v0 + uv.getY(index) * dv,
    );
  }
  uv.needsUpdate = true;
}

/**
 * 每种物品一个 InstancedMesh：共享图集纹理，几何体 UV 直接映射到对应切片。
 * 掉落物本体是 0.28 的小方块，自转并轻微浮动。
 */
export class DropRenderer {
  private readonly buckets = new Map<number, DropBucket>();
  private readonly dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene, atlas: Atlas) {
    for (const def of ITEMS.values()) {
      const geometry = new THREE.BoxGeometry(DROP_SIZE, DROP_SIZE, DROP_SIZE);
      remapUv(geometry, atlas.uv(def.tile));

      const transparent =
        def.tile === 'water' || def.tile === 'glass' || def.alphaTexture === true;
      const material = new THREE.MeshLambertMaterial({
        map: atlas.texture,
        transparent,
        depthWrite: !transparent,
        alphaTest: transparent ? 0.05 : 0,
      });

      const mesh = new THREE.InstancedMesh(geometry, material, MAX_DROPS);
      mesh.name = `drop-${def.id}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);

      this.buckets.set(def.id, { mesh, items: [] });
    }
  }

  sync(drops: readonly Drop[]): void {
    for (const bucket of this.buckets.values()) bucket.items.length = 0;

    for (const drop of drops) {
      const bucket = this.buckets.get(drop.itemId);
      if (bucket && bucket.items.length < MAX_DROPS) bucket.items.push(drop);
    }

    for (const bucket of this.buckets.values()) {
      const items = bucket.items;
      for (let index = 0; index < items.length; index += 1) {
        const drop = items[index];
        this.dummy.position.set(
          drop.x,
          drop.y + 0.08 + Math.sin(drop.age * 2.5 + drop.phase) * 0.03,
          drop.z,
        );
        const spin = drop.magnetized ? 9 : 1.6;
        this.dummy.rotation.set(0.35, drop.age * spin + drop.phase, 0.2);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        bucket.mesh.setMatrixAt(index, this.dummy.matrix);
      }

      bucket.mesh.count = items.length;
      bucket.mesh.visible = items.length > 0;
      if (items.length > 0) bucket.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
