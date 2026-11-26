import type { WorkerJob, WorkerRequest, WorkerResponse } from './workerProtocol';

interface Pending {
  resolve: (response: WorkerResponse) => void;
  reject: (error: Error) => void;
}

interface Task {
  request: WorkerRequest;
  transfer: Transferable[];
  resolve: (response: WorkerResponse) => void;
  reject: (error: Error) => void;
}

export function recommendedWorkerCount(): number {
  const cores = navigator.hardwareConcurrency || 4;
  return Math.max(2, Math.min(4, cores - 1));
}

export class WorkerPool {
  private readonly workers: Worker[] = [];
  private readonly idle: Worker[] = [];
  private readonly active = new Map<Worker, number>();
  private readonly pending = new Map<number, Pending>();
  private readonly queue: Task[] = [];
  private nextId = 1;
  private disposed = false;

  constructor(size = recommendedWorkerCount()) {
    for (let i = 0; i < size; i += 1) {
      this.workers.push(this.spawn());
    }
  }

  private spawn(): Worker {
    const worker = new Worker(new URL('./world.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event) => {
      this.handleMessage(worker, event.data as WorkerResponse);
    };
    worker.onerror = (event) => {
      this.handleFailure(worker, new Error(event.message || 'Worker 执行失败'));
    };
    worker.onmessageerror = () => {
      this.handleFailure(worker, new Error('Worker 消息反序列化失败'));
    };

    this.idle.push(worker);
    return worker;
  }

  run(job: WorkerJob, transfer: Transferable[] = []): Promise<WorkerResponse> {
    if (this.disposed) return Promise.reject(new Error('WorkerPool 已销毁'));

    return new Promise<WorkerResponse>((resolve, reject) => {
      const request = { ...job, id: this.nextId } as WorkerRequest;
      this.nextId += 1;
      this.queue.push({ request, transfer, resolve, reject });
      this.pump();
    });
  }

  private pump(): void {
    while (this.idle.length > 0 && this.queue.length > 0) {
      const worker = this.idle.pop();
      const task = this.queue.shift();
      if (!worker || !task) return;

      this.pending.set(task.request.id, { resolve: task.resolve, reject: task.reject });
      this.active.set(worker, task.request.id);
      worker.postMessage(task.request, task.transfer);
    }
  }

  private handleMessage(worker: Worker, response: WorkerResponse): void {
    const pending = this.pending.get(response.id);
    this.pending.delete(response.id);
    this.active.delete(worker);

    if (this.disposed) return;
    this.idle.push(worker);
    pending?.resolve(response);
    this.pump();
  }

  private handleFailure(worker: Worker, error: Error): void {
    const requestId = this.active.get(worker);
    if (requestId !== undefined) {
      const pending = this.pending.get(requestId);
      this.pending.delete(requestId);
      this.active.delete(worker);
      pending?.reject(error);
    }

    const idleIndex = this.idle.indexOf(worker);
    if (idleIndex >= 0) this.idle.splice(idleIndex, 1);

    const workerIndex = this.workers.indexOf(worker);
    if (workerIndex >= 0) this.workers.splice(workerIndex, 1);
    worker.terminate();

    if (!this.disposed) {
      this.workers.push(this.spawn());
      this.pump();
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const worker of this.workers) worker.terminate();
    for (const task of this.queue) task.reject(new Error('WorkerPool 已销毁'));
    for (const pending of this.pending.values()) pending.reject(new Error('WorkerPool 已销毁'));
    this.queue.length = 0;
    this.pending.clear();
    this.active.clear();
    this.idle.length = 0;
    this.workers.length = 0;
  }
}
