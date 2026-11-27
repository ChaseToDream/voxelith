import * as THREE from 'three';
import type { Mob } from '../core/mobs';

interface MobView {
  group: THREE.Group;
  materials: THREE.MeshLambertMaterial[];
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
  head: THREE.Object3D;
  type: Mob['type'];
}

const BOX = new THREE.BoxGeometry(1, 1, 1);

function part(
  material: THREE.Material,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.scale.set(width, height, depth);
  mesh.position.set(x, y, z);
  return mesh;
}

/** 用简单方块拼出猪与僵尸；每个生物复用几何体、独立材质用于受击闪红。 */
export class MobRenderer {
  private readonly views = new Map<number, MobView>();

  constructor(private readonly scene: THREE.Scene) {}

  sync(mobs: readonly Mob[]): void {
    const alive = new Set<number>();

    for (const mob of mobs) {
      alive.add(mob.id);
      let view = this.views.get(mob.id);
      if (!view) {
        view = mob.type === 'pig' ? this.createPig() : this.createZombie();
        this.views.set(mob.id, view);
        this.scene.add(view.group);
      }
      this.updateView(view, mob);
    }

    for (const [id, view] of this.views) {
      if (alive.has(id)) continue;
      this.scene.remove(view.group);
      for (const material of view.materials) material.dispose();
      this.views.delete(id);
    }
  }

  dispose(): void {
    for (const view of this.views.values()) {
      this.scene.remove(view.group);
      for (const material of view.materials) material.dispose();
    }
    this.views.clear();
  }

  private updateView(view: MobView, mob: Mob): void {
    view.group.position.set(mob.x, mob.y, mob.z);
    view.group.rotation.y = mob.yaw;

    const speed = Math.hypot(mob.vx, mob.vz);
    const swing = speed > 0.05 ? Math.sin(mob.age * 9) * 0.55 : 0;
    view.legs.forEach((leg, index) => {
      leg.rotation.x = index % 2 === 0 ? swing : -swing;
    });
    view.arms.forEach((arm, index) => {
      arm.rotation.x = mob.type === 'zombie' ? -1.1 : index % 2 === 0 ? swing : -swing;
    });

    const hurt = mob.hurtTime > 0;
    const burning = mob.burning;
    for (const material of view.materials) {
      material.emissive.setHex(hurt ? 0x7a1010 : burning ? 0x7a3a08 : 0x000000);
    }
  }

  private createPig(): MobView {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xe89a9a });
    const snoutMat = new THREE.MeshLambertMaterial({ color: 0xc97575 });
    const eyeMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    const legMat = new THREE.MeshLambertMaterial({ color: 0xd98888 });
    const materials = [bodyMat, snoutMat, eyeMat, legMat];

    group.add(part(bodyMat, 0.62, 0.5, 0.9, 0, 0.5, 0));
    const head = part(bodyMat, 0.5, 0.45, 0.45, 0, 0.58, 0.52);
    group.add(head);
    group.add(part(snoutMat, 0.22, 0.14, 0.12, 0, 0.52, 0.76));
    group.add(part(eyeMat, 0.08, 0.08, 0.04, -0.14, 0.66, 0.75));
    group.add(part(eyeMat, 0.08, 0.08, 0.04, 0.14, 0.66, 0.75));

    const legs: THREE.Object3D[] = [];
    const positions: ReadonlyArray<readonly [number, number]> = [
      [-0.2, 0.28],
      [0.2, 0.28],
      [-0.2, -0.28],
      [0.2, -0.28],
    ];
    for (const [x, z] of positions) {
      const leg = part(legMat, 0.16, 0.32, 0.16, x, 0.16, z);
      group.add(leg);
      legs.push(leg);
    }

    return { group, materials, legs, arms: [], head, type: 'pig' };
  }

  private createZombie(): MobView {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshLambertMaterial({ color: 0x5f8f4a });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0x3f5f9f });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x2f3a5f });
    const eyeMat = new THREE.MeshLambertMaterial({ color: 0x101010 });
    const materials = [skinMat, shirtMat, pantsMat, eyeMat];

    group.add(part(shirtMat, 0.5, 0.7, 0.3, 0, 1.05, 0));
    const head = part(skinMat, 0.45, 0.45, 0.45, 0, 1.65, 0);
    group.add(head);
    group.add(part(eyeMat, 0.09, 0.09, 0.04, -0.12, 1.7, 0.23));
    group.add(part(eyeMat, 0.09, 0.09, 0.04, 0.12, 1.7, 0.23));
    group.add(part(pantsMat, 0.5, 0.18, 0.3, 0, 0.65, 0));

    const arms: THREE.Object3D[] = [];
    for (const x of [-0.34, 0.34]) {
      const arm = part(skinMat, 0.16, 0.62, 0.16, x, 1.02, 0.08);
      group.add(arm);
      arms.push(arm);
    }

    const legs: THREE.Object3D[] = [];
    for (const x of [-0.14, 0.14]) {
      const leg = part(pantsMat, 0.2, 0.62, 0.2, x, 0.31, 0);
      group.add(leg);
      legs.push(leg);
    }

    return { group, materials, legs, arms, head, type: 'zombie' };
  }
}
