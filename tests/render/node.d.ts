// Only what these tests use of Node; the rest of the project never sees it.
declare module 'node:fs' { export function readFileSync(path: string): Uint8Array<ArrayBuffer> }
