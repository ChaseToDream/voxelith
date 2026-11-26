import { buildChunkMesh } from './mesher';
import type { MeshData } from './mesher';
import { generateChunkData } from './terrainGenerator';
import type { MeshBuffers, WorkerRequest, WorkerResponse } from './workerProtocol';

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

function toBuffers(mesh: MeshData): MeshBuffers {
  return {
    positions: mesh.positions.buffer as ArrayBuffer,
    normals: mesh.normals.buffer as ArrayBuffer,
    uvs: mesh.uvs.buffer as ArrayBuffer,
    colors: mesh.colors.buffer as ArrayBuffer,
    indices: mesh.indices.buffer as ArrayBuffer,
  };
}

scope.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const request = event.data;

  if (request.type === 'gen') {
    const data = generateChunkData(request.cx, request.cz, request.seed);
    const buffer = data.buffer as ArrayBuffer;
    const response: WorkerResponse = {
      id: request.id,
      type: 'gen',
      cx: request.cx,
      cz: request.cz,
      data: buffer,
    };
    scope.postMessage(response, [buffer]);
    return;
  }

  const volume = new Uint8Array(request.volume);
  const mesh = buildChunkMesh(volume);
  const opaque = toBuffers(mesh.opaque);
  const transparent = toBuffers(mesh.transparent);

  const response: WorkerResponse = {
    id: request.id,
    type: 'mesh',
    cx: request.cx,
    cz: request.cz,
    opaque,
    transparent,
  };
  scope.postMessage(response, [
    opaque.positions,
    opaque.normals,
    opaque.uvs,
    opaque.colors,
    opaque.indices,
    transparent.positions,
    transparent.normals,
    transparent.uvs,
    transparent.colors,
    transparent.indices,
  ]);
};
