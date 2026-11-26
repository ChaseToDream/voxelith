import * as THREE from 'three';
import type { RaycastHit } from '../core/raycast';

const BOX_SIZE = 1.004;

/** 复用同一个线框，不逐帧重建几何。 */
export class SelectionBox {
  private readonly line: THREE.LineSegments;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(BOX_SIZE, BOX_SIZE, BOX_SIZE));
    const material = new THREE.LineBasicMaterial({
      color: 0x101418,
      transparent: true,
      opacity: 0.65,
    });
    this.line = new THREE.LineSegments(geometry, material);
    this.line.visible = false;
    scene.add(this.line);
  }

  set(hit: RaycastHit | null): void {
    if (!hit) {
      this.line.visible = false;
      return;
    }

    this.line.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    this.line.visible = true;
  }

  dispose(): void {
    this.line.removeFromParent();
    this.line.geometry.dispose();
    (this.line.material as THREE.Material).dispose();
  }
}
