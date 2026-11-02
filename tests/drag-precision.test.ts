import { describe, expect, it } from 'vitest';
import { nudgeNumber, snapTravel, sumDecimal } from '../src/components/ui/precision';
import { DEFAULT_ORGANISER, type OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { dividerBounds, editOrganiserNumber, trayResizeBounds, validateOrganiser } from '../src/generators/storage-organiser/layout';
import { moveOrganiserSurface, organiserSurfaces } from '../src/generators/storage-organiser/viewport-editing';

// Mirrors the 3D gesture path: travel snapped to 0.1 mm, clamped, then mapped back.
function drag(p: OrganiserParameters, id: string, travel: number) {
  const surface = organiserSurfaces(p).find((entry) => entry.id === id)!;
  return moveOrganiserSurface(p, id, Math.min(surface.max, Math.max(surface.min, snapTravel(surface.position, travel))));
}

const arranged: OrganiserParameters = {
  ...DEFAULT_ORGANISER, length: 183.456789, height: 43.7,
  layout: { ...DEFAULT_ORGANISER.layout, rows: 2, columns: 3, heightMode: 'tray', columnPositions: [58.1, 116.3] },
};

describe('decimal-exact drag measurements', () => {
  it('adds 0.1 mm gesture steps without binary artefacts and keeps unsnapped precision', () => {
    expect(43.7 + 1.1).toBe(44.800000000000004);
    expect(snapTravel(43.7, 1.1000000000000014)).toBe(44.8);
    expect(snapTravel(183.456789, 0.29999)).toBe(183.756789);
    expect(snapTravel(123.456789, 0.04)).toBe(123.456789);
    expect(snapTravel(10, -0.3)).toBe(9.7);
    expect(sumDecimal(58.1, 1.8, 0.6)).toBe(60.5);
    expect(nudgeNumber(43.7, 0.1, 11, 0, 500)).toBe(44.8);
  });

  it('stores 3D side-height drags such as 43.7 + 1.1 as exactly 44.8 mm', () => {
    const raised = drag(arranged, 'side-front', 1.1000000000000014);
    expect(raised.sideHeights!.front).toBe(44.8);
    expect(raised.height).toBe(44.8);
    expect(String(raised.height)).toBe('44.8');
  });

  it('stores 3D divider drags as the exact stored position plus the step', () => {
    // The previous world-space float path produced 58.400000000000006 here.
    expect(drag(arranged, 'column-1', 0.3).layout.columnPositions).toEqual([58.4, 116.3]);
    expect(drag(arranged, 'column-2', -2.5).layout.columnPositions).toEqual([58.1, 113.8]);
  });

  it('lands exactly on a clean limit when a divider or side is dragged past it', () => {
    const limits = dividerBounds(arranged, 'column', 0);
    expect(limits).toEqual({ min: 1.5, max: 113.9 });
    expect(drag(arranged, 'column-1', 500).layout.columnPositions![0]).toBe(113.9);
    expect(drag(arranged, 'column-1', -500).layout.columnPositions![0]).toBe(1.5);
    const custom: OrganiserParameters = { ...arranged, floorThickness: 2.7, layout: { ...arranged.layout, heightMode: 'custom', dividerHeight: 25.3 } };
    expect(drag(custom, 'side-back', -500).sideHeights!.back).toBe(28);
  });

  it('stores resize drags exactly and clamps to a short, valid minimum', () => {
    const wider = drag(arranged, 'resize-right', 2.2);
    expect(wider.length).toBe(185.656789);
    const smallest = drag(arranged, 'resize-right', -1000);
    expect(smallest.length).toBe(trayResizeBounds(arranged, 'length').min);
    expect(String(smallest.length).split('.')[1]?.length ?? 0).toBeLessThanOrEqual(3);
    expect(validateOrganiser(smallest)).toEqual([]);
  });

  it('keeps manually entered and exact programmatic measurements unrounded', () => {
    expect(editOrganiserNumber(arranged, 'height', 123.456789).height).toBe(123.456789);
    expect(moveOrganiserSurface(arranged, 'side-left', 73.123456789).sideHeights!.left).toBe(73.123456789);
    expect(moveOrganiserSurface(arranged, 'resize-front', 131.987654321).width).toBe(131.987654321);
  });
});
