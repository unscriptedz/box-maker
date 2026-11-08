import type { ManifoldModule } from '../geometry/manifold';
import { storageBoxGenerator } from './storage-box/definition';
import { storageOrganiserGenerator } from './storage-organiser/definition';
import { nameOrganiserGenerator } from './name-organiser/definition';
import { boxGenerator } from './box/definition';
import type { GeometryGenerator } from './types';

// Only implemented generators belong here. This headless registry is safe to
// import from workers and tests; React adapters live alongside each module.
export const generators: readonly GeometryGenerator[] = [storageBoxGenerator, storageOrganiserGenerator, nameOrganiserGenerator, boxGenerator];
const byId = new Map(generators.map((generator) => [generator.id, generator]));

export function getGenerator(id: unknown): GeometryGenerator {
  const generator = typeof id === 'string' ? byId.get(id) : undefined;
  if (!generator) throw new Error('Unsupported design generator. This app cannot generate that design.');
  return generator;
}

export function generateGeometry(module: ManifoldModule, generatorId: unknown, parameters: unknown) {
  return getGenerator(generatorId).generate(module, parameters);
}
