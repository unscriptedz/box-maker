import createManifold from 'manifold-3d';

export type ManifoldModule = Awaited<ReturnType<typeof createManifold>>;

export async function initManifold(options?: {
  wasmBinary?: Uint8Array;
  locateFile?: (path: string) => string;
}): Promise<ManifoldModule> {
  // Upstream declarations only expose locateFile; Emscripten also supports
  // wasmBinary, which allows deterministic file-based initialization in tests.
  const module = await createManifold({
    ...options,
    locateFile: () => options?.locateFile?.('manifold.wasm') ?? 'manifold.wasm',
  });
  module.setup();
  return module;
}
