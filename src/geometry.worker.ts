import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { initManifold, buildBox } from './geometry/box';
import type { GeometryRequest, GeometryResponse } from './types';

let modulePromise: ReturnType<typeof initManifold> | null = null;
const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<GeometryRequest>) => void) | null;
  postMessage: (message: GeometryResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = async ({ data }) => {
  try {
    // Attach the await handler as initialization starts, including fast failures.
    modulePromise ??= initManifold({ locateFile: () => wasmUrl });
    const module = await modulePromise;
    const mesh = buildBox(module, data.parameters);
    workerScope.postMessage({ id: data.id, mesh }, [mesh.positions.buffer as ArrayBuffer, mesh.indices.buffer as ArrayBuffer]);
  } catch (error) {
    workerScope.postMessage({ id: data.id, error: error instanceof Error ? error.message : 'The CAD engine could not generate this design.' });
  }
};
