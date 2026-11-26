import { buildChunkMesh } from './mesher';
import { generateChunkData } from './terrainGenerator';
import type { WorkerRequest, WorkerResponse } from './workerProtocol';

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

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
  const positions = mesh.positions.buffer as ArrayBuffer;
  const normals = mesh.normals.buffer as ArrayBuffer;
  const uvs = mesh.uvs.buffer as ArrayBuffer;
  const indices = mesh.indices.buffer as ArrayBuffer;

  const response: WorkerResponse = {
    id: request.id,
    type: 'mesh',
    cx: request.cx,
    cz: request.cz,
    positions,
    normals,
    uvs,
    indices,
  };
  scope.postMessage(response, [positions, normals, uvs, indices]);
};
