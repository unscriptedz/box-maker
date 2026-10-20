import type { ManifoldModule } from '../geometry/manifold';
import type { GeometryMesh } from '../geometry/types';

/** The worker needs no React, storage, file dialogs, or generator-specific fields. */
export interface GeometryGenerator {
  readonly id: string;
  generate(module: ManifoldModule, parameters: unknown): GeometryMesh;
}

/** Lightweight identity/defaults can be used by the UI without loading CAD. */
export interface GeneratorDescriptor<Parameters extends object> {
  readonly id: string;
  createDefaultParameters(): Parameters;
}

export interface GeneratorDefinition<Parameters extends object> extends GeometryGenerator, GeneratorDescriptor<Parameters> {}

/** Keep typed construction inside the module; validate unknown worker inputs first. */
export function defineGenerator<Parameters extends object>(definition: {
  id: string;
  createDefaultParameters(): Parameters;
  parseParameters(value: unknown): Parameters;
  build(module: ManifoldModule, parameters: Parameters): GeometryMesh;
}): GeneratorDefinition<Parameters> {
  return {
    id: definition.id,
    createDefaultParameters: definition.createDefaultParameters,
    generate: (module, value) => definition.build(module, definition.parseParameters(value)),
  };
}
