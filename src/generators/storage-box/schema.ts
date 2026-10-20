import { enumChoice, finiteNumber, plainRecord, singleLineText } from '../../designs/validation';
import { DEFAULT_PARAMETERS, type BoxParameters } from './parameters';

const numericKeys = ['width', 'depth', 'height', 'wallThickness', 'floorThickness', 'cornerRadius', 'polygonSides', 'labelSize', 'labelDepth'] as const;
const parameterKeys = [
  'outline', 'width', 'depth', 'height', 'wallThickness', 'floorThickness',
  'cornerRadius', 'polygonSides', 'label', 'labelMode', 'labelSize', 'labelDepth',
] as const;

/** Preserve the existing permissive reader for version 1 local records. */
export function parseStoredParameters(value: unknown): BoxParameters | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (!['rectangle', 'rounded', 'polygon'].includes(String(data.outline)) || !['raised', 'engraved'].includes(String(data.labelMode))) return null;
  if (typeof data.label !== 'string' || data.label.length > 64) return null;
  for (const key of numericKeys) if (typeof data[key] !== 'number' || !Number.isFinite(data[key])) return null;
  const parameters = { ...DEFAULT_PARAMETERS, outline: data.outline, labelMode: data.labelMode, label: data.label } as BoxParameters;
  for (const key of numericKeys) parameters[key] = data[key] as number;
  return parameters;
}

/** Imports require an exact safe schema; CAD limits are checked by the worker. */
export function parseFileParameters(value: unknown): BoxParameters {
  const parameters = plainRecord(value, 'design.parameters', parameterKeys);
  const polygonSides = finiteNumber(parameters.polygonSides, 'design.parameters.polygonSides');
  if (!Number.isInteger(polygonSides)) throw new Error('design.parameters.polygonSides must be an integer.');
  return {
    outline: enumChoice(parameters.outline, 'design.parameters.outline', ['rectangle', 'rounded', 'polygon']),
    width: finiteNumber(parameters.width, 'design.parameters.width'),
    depth: finiteNumber(parameters.depth, 'design.parameters.depth'),
    height: finiteNumber(parameters.height, 'design.parameters.height'),
    wallThickness: finiteNumber(parameters.wallThickness, 'design.parameters.wallThickness'),
    floorThickness: finiteNumber(parameters.floorThickness, 'design.parameters.floorThickness'),
    cornerRadius: finiteNumber(parameters.cornerRadius, 'design.parameters.cornerRadius'),
    polygonSides,
    label: singleLineText(parameters.label, 'design.parameters.label', 64, false),
    labelMode: enumChoice(parameters.labelMode, 'design.parameters.labelMode', ['raised', 'engraved']),
    labelSize: finiteNumber(parameters.labelSize, 'design.parameters.labelSize'),
    labelDepth: finiteNumber(parameters.labelDepth, 'design.parameters.labelDepth'),
  };
}
