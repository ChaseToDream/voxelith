import * as THREE from 'three';
import { chunkKey } from '../core/chunk';
import { CHUNK_X } from '../core/constants';
import type { MeshData } from '../core/mesher';

/** 每区块一个合批 Mesh；空网格不加入场景。 */
export class ChunkRenderer {
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly material: THREE.MeshLambertMaterial;

  constructor(
    private readonly scene: THREE.Scene,
    texture: THREE.Texture,
  ) {
    this.material = new THREE.MeshLambertMaterial({ map: texture });
  }

  setChunk(cx: number, cz: number, mesh: MeshData): void {
    const key = chunkKey(cx, cz);
    const existing = this.meshes.get(key);

    if (mesh.indices.length === 0) {
      if (existing) this.removeChunk(cx, cz);
      return;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(mesh.uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geometry.computeBoundingSphere();

    if (existing) {
      existing.geometry.dispose();
      existing.geometry = geometry;
      return;
    }

    const chunkMesh = new THREE.Mesh(geometry, this.material);
    chunkMesh.position.set(cx * CHUNK_X, 0, cz * CHUNK_X);
    chunkMesh.frustumCulled = true;
    this.scene.add(chunkMesh);
    this.meshes.set(key, chunkMesh);
  }

  removeChunk(cx: number, cz: number): void {
    const key = chunkKey(cx, cz);
    const mesh = this.meshes.get(key);
    if (!mesh) return;

    this.scene.remove(mesh);
    mesh.geometry.dispose();
    this.meshes.delete(key);
  }

  getMeshCount(): number {
    return this.meshes.size;
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes.clear();
    this.material.dispose();
  }
}
