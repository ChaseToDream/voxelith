export interface GenJob {
  type: 'gen';
  seed: number;
  cx: number;
  cz: number;
}

export interface MeshJob {
  type: 'mesh';
  cx: number;
  cz: number;
  /** 18×18×64 邻接体，Transferable。 */
  volume: ArrayBuffer;
}

export type WorkerJob = GenJob | MeshJob;

export type WorkerRequest = WorkerJob & { id: number };

export interface GenResponse {
  id: number;
  type: 'gen';
  cx: number;
  cz: number;
  data: ArrayBuffer;
}

export interface MeshResponse {
  id: number;
  type: 'mesh';
  cx: number;
  cz: number;
  positions: ArrayBuffer;
  normals: ArrayBuffer;
  uvs: ArrayBuffer;
  indices: ArrayBuffer;
}

export type WorkerResponse = GenResponse | MeshResponse;
