import * as THREE from 'three';
import { chunkKey } from '../core/chunk';
import { CHUNK_X } from '../core/constants';
import type { ChunkMeshData, MeshData } from '../core/mesher';

interface ChunkMeshes {
  opaque?: THREE.Mesh;
  transparent?: THREE.Mesh;
}

type MeshKind = keyof ChunkMeshes;

/**
 * 每区块最多两个合批 Mesh（opaque + transparent）。
 * 透明材质关闭深度写入并双面渲染，便于观察玻璃/水体内部。
 */
export class ChunkRenderer {
  private readonly meshes = new Map<string, ChunkMeshes>();
  private readonly opaqueMaterial: THREE.MeshLambertMaterial;
  private readonly transparentMaterial: THREE.MeshLambertMaterial;

  constructor(
    private readonly scene: THREE.Scene,
    texture: THREE.Texture,
  ) {
    this.opaqueMaterial = new THREE.MeshLambertMaterial({ map: texture, vertexColors: true });
    this.transparentMaterial = new THREE.MeshLambertMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  setChunk(cx: number, cz: number, mesh: ChunkMeshData): void {
    const key = chunkKey(cx, cz);
    let entry = this.meshes.get(key);
    if (!entry) {
      entry = {};
      this.meshes.set(key, entry);
    }

    this.setMesh(entry, 'opaque', cx, cz, mesh.opaque, this.opaqueMaterial, 0);
    this.setMesh(entry, 'transparent', cx, cz, mesh.transparent, this.transparentMaterial, 1);

    if (!entry.opaque && !entry.transparent) this.meshes.delete(key);
  }

  private setMesh(
    entry: ChunkMeshes,
    kind: MeshKind,
    cx: number,
    cz: number,
    data: MeshData,
    material: THREE.Material,
    renderOrder: number,
  ): void {
    const existing = entry[kind];

    if (data.indices.length === 0) {
      if (existing) this.removeMesh(entry, kind);
      return;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
    if (kind === 'opaque') {
      geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    }
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geometry.computeBoundingSphere();

    if (existing) {
      existing.geometry.dispose();
      existing.geometry = geometry;
      return;
    }

    const chunkMesh = new THREE.Mesh(geometry, material);
    chunkMesh.position.set(cx * CHUNK_X, 0, cz * CHUNK_X);
    chunkMesh.frustumCulled = true;
    chunkMesh.renderOrder = renderOrder;
    this.scene.add(chunkMesh);
    entry[kind] = chunkMesh;
  }

  private removeMesh(entry: ChunkMeshes, kind: MeshKind): void {
    const mesh = entry[kind];
    if (!mesh) return;

    this.scene.remove(mesh);
    mesh.geometry.dispose();
    delete entry[kind];
  }

  removeChunk(cx: number, cz: number): void {
    const key = chunkKey(cx, cz);
    const entry = this.meshes.get(key);
    if (!entry) return;

    this.removeMesh(entry, 'opaque');
    this.removeMesh(entry, 'transparent');
    this.meshes.delete(key);
  }

  getMeshCount(): number {
    const counts = this.getMeshCounts();
    return counts.opaque + counts.transparent;
  }

  getMeshCounts(): { opaque: number; transparent: number } {
    let opaque = 0;
    let transparent = 0;

    for (const entry of this.meshes.values()) {
      if (entry.opaque) opaque += 1;
      if (entry.transparent) transparent += 1;
    }

    return { opaque, transparent };
  }

  dispose(): void {
    for (const entry of this.meshes.values()) {
      this.removeMesh(entry, 'opaque');
      this.removeMesh(entry, 'transparent');
    }
    this.meshes.clear();
    this.opaqueMaterial.dispose();
    this.transparentMaterial.dispose();
  }
}
