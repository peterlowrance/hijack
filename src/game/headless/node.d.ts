// The few pieces of Node the runner uses. Nothing else in src/ may import them.
declare module 'node:worker_threads' {
  export const isMainThread: boolean;
  export const workerData: any;
  export const parentPort: { postMessage(m: unknown): void; on(e: 'message', f: (m: any) => void): void };
  export class Worker {
    constructor(file: URL, o?: { workerData?: unknown });
    on(e: 'message' | 'error', f: (m: any) => void): void;
    postMessage(m: unknown): void;
    terminate(): Promise<number>;
  }
}
declare module 'node:os' { export function availableParallelism(): number }
declare module 'node:fs' { export function writeFileSync(path: string, text: string): void }
