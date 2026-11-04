import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { initManifold } from './geometry/manifold';
import { generateGeometry, getGenerator } from './generators';
import type { GeometryRequest, GeometryResponse } from './geometry/protocol';

let modulePromise: ReturnType<typeof initManifold> | null = null;
const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<GeometryRequest>) => void) | null;
  postMessage: (message: GeometryResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = async ({ data }) => {
  try {
    // Reject unsupported IDs before initializing WASM. Never guess a generator.
    getGenerator(data.generator);
    // Attach the await handler as initialization starts, including fast failures.
    modulePromise ??= initManifold({ locateFile: () => wasmUrl });
    const module = await modulePromise;
    const mesh = generateGeometry(module, data.generator, data.parameters);
    const buffers = [mesh, ...(mesh.parts ?? []).map((part) => part.mesh)].flatMap((entry) => [entry.positions.buffer as ArrayBuffer, entry.indices.buffer as ArrayBuffer]);
    workerScope.postMessage({ id: data.id, mesh }, [...new Set(buffers)]);
  } catch (error) {
    workerScope.postMessage({ id: data.id, error: error instanceof Error ? error.message : 'The CAD engine could not generate this design.' });
  }
};
