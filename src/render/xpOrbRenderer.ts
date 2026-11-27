import * as THREE from 'three';
import { MAX_XP_ORBS } from '../core/xpOrbs';
import type { XpOrb } from '../core/xpOrbs';

/** 经验球使用单个 InstancedMesh，避免每个球一个 draw call。 */
export class XpOrbRenderer {
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.OctahedronGeometry(0.13, 0);
    const material = new THREE.MeshBasicMaterial({ color: 0xa8ff4a });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_XP_ORBS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  sync(orbs: readonly XpOrb[]): void {
    const count = Math.min(orbs.length, MAX_XP_ORBS);
    for (let index = 0; index < count; index += 1) {
      const orb = orbs[index];
      this.dummy.position.set(
        orb.x,
        orb.y + 0.12 + Math.sin(orb.age * 4 + orb.phase) * 0.05,
        orb.z,
      );
      this.dummy.rotation.set(0, orb.age * 2 + orb.phase, 0);
      const scale = 0.7 + Math.min(orb.value, 12) * 0.03;
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(index, this.dummy.matrix);
    }

    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
