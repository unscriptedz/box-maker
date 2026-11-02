import type { ManifoldModule } from '../../geometry/manifold';
import type { GeometryMesh } from '../../geometry/types';
import type { BoxParameters } from '../storage-box/parameters';
import type { OrganiserParameters } from '../storage-organiser/parameters';
import { getGenerator } from '../index';
import { ContainerConversionError, toBox, toOrganiser } from './convert';
import type { ContainerParameters, LegacyBuilderId } from './parameters';

export type BuilderSelection =
  | { builder: 'storage-box'; parameters: BoxParameters }
  | { builder: 'storage-organiser'; parameters: OrganiserParameters }
  /** Needs the composed builder planned for a later milestone. */
  | { builder: null; reasons: readonly string[] };

const candidates = {
  'storage-box': (c: ContainerParameters) => ({ builder: 'storage-box' as const, parameters: toBox(c, { geometryOnly: true }) }),
  'storage-organiser': (c: ContainerParameters) => ({ builder: 'storage-organiser' as const, parameters: toOrganiser(c, { geometryOnly: true }) }),
};

/** Try the design's original builder first so existing and ambiguous designs
 * (an empty rectangular tray fits both) keep their exact STL output, then the
 * other proven builder. Never approximate: report what neither can build. */
export function selectBuilder(c: ContainerParameters): BuilderSelection {
  const order: LegacyBuilderId[] = c.origin === 'storage-box' ? ['storage-box', 'storage-organiser'] : ['storage-organiser', 'storage-box'];
  const reasons: string[] = [];
  for (const id of order) {
    try { return candidates[id](c); }
    catch (error) {
      if (!(error instanceof ContainerConversionError)) throw error;
      reasons.push(error.message);
    }
  }
  return { builder: null, reasons };
}

/** Builds through the unchanged legacy generators, including their validation. */
export function generateContainer(module: ManifoldModule, c: ContainerParameters): GeometryMesh {
  const selection = selectBuilder(c);
  if (!selection.builder) throw new Error(`This combination is not supported yet. ${selection.reasons.join(' ')}`);
  return getGenerator(selection.builder).generate(module, selection.parameters);
}
