import { describe, expect, it } from 'vitest';
import { nudgeNumber, snapTravel, sumDecimal } from '../src/components/ui/precision';
import { DEFAULT_ORGANISER, type OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { addDivider, dividerBounds, dividerPositions, editablePositions, editOrganiserNumber, moveDivider, removeDivider, resolveGrid } from '../src/generators/storage-organiser/layout';
import { exact, exactToNumber, over } from '../src/components/ui/precision';
import { storageOrganiserFiles } from '../src/generators/storage-organiser/persistence';
import { boxSurfaces, moveBoxSurface } from '../src/generators/box/viewport-editing';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { boxResizeBounds, type Box } from '../src/generators/box/model';
import { validateBox } from '../src/generators/box/generate';

// Mirrors the 3D gesture path on the Size step: travel snapped to 0.1 mm, clamped, then mapped back.
function drag(box: Box, id: string, travel: number) {
  const surface = boxSurfaces(box, 'size').find((entry) => entry.id === id)!;
  return moveBoxSurface(box, id, Math.min(surface.max, Math.max(surface.min, snapTravel(surface.position, travel))));
}
// Mirrors the top-down plan path: a wall moved by snapped travel from its exact centreline.
const wallDrag = (p: OrganiserParameters, axis: 'column' | 'row', index: number, travel: number) => moveDivider(p, axis, index, snapTravel(editablePositions(p, axis)[index], travel));

const preciseBox: Box = { ...DEFAULT_BOX, width: 183.456789, height: 43.7 };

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

  it('stores 3D height drags such as 43.7 + 1.1 as exactly 44.8 mm', () => {
    const raised = drag(preciseBox, 'height-front', 1.1000000000000014);
    expect(raised.height).toBe(44.8);
    expect(String(raised.height)).toBe('44.8');
  });

  it('stores plan wall drags as the exact stored position plus the step', () => {
    // The previous world-space float path produced 58.400000000000006 here.
    expect(wallDrag(arranged, 'column', 0, 0.3).layout.columnPositions).toEqual([58.4, 116.3]);
    expect(wallDrag(arranged, 'column', 1, -2.5).layout.columnPositions).toEqual([58.1, 113.8]);
  });

  it('lands exactly on a clean limit when a wall or the box is dragged past it', () => {
    const limits = dividerBounds(arranged, 'column', 0);
    expect(limits).toEqual({ min: 1.5, max: 113.9 });
    expect(drag(preciseBox, 'resize-right', 1000).width).toBe(500);
    expect(drag({ ...preciseBox, spaces: { kind: 'space' } }, 'height-back', -500).height).toBe(5);
  });

  it('stores resize drags exactly and clamps to a short, valid minimum', () => {
    const wider = drag(preciseBox, 'resize-right', 2.2);
    expect(wider.width).toBe(185.656789);
    const smallest = drag(preciseBox, 'resize-right', -1000);
    expect(smallest.width).toBe(boxResizeBounds(preciseBox, 'width').min);
    expect(String(smallest.width).split('.')[1]?.length ?? 0).toBeLessThanOrEqual(3);
    expect(validateBox(smallest)).toEqual([]);
  });

  it('keeps manually entered and exact programmatic measurements unrounded', () => {
    expect(editOrganiserNumber(arranged, 'height', 123.456789).height).toBe(123.456789);
    expect(moveBoxSurface(preciseBox, 'height-left', 73.123456789).height).toBe(73.123456789);
    expect(moveBoxSurface(preciseBox, 'resize-front', 131.987654321).depth).toBe(131.987654321);
  });
});

describe('equal-spacing positions committed by edits', () => {
  const equal: OrganiserParameters = { ...DEFAULT_ORGANISER, layout: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray' } };
  const columns = (p: OrganiserParameters) => p.layout.columnPositions;

  it('keeps the CAD formula unchanged while edits use the exact centrelines', () => {
    // Default 180 mm tray, 2.4 mm walls, 1.8 mm dividers, 3 columns.
    expect(dividerPositions(equal, 'column')).toEqual([58.099999999999994, 117.1]);
    expect(resolveGrid(equal).find(({ id }) => id === 'column-1')!.start.x).toBe(58.099999999999994);
    expect(editablePositions(equal, 'column')).toEqual([58.1, 117.1]);
    editablePositions(equal, 'column').forEach((position, i) => expect(Math.abs(position - dividerPositions(equal, 'column')[i])).toBeLessThan(1e-9));
  });

  it('commits clean positions for drags, keyboard nudges and every untouched wall', () => {
    expect(58.099999999999994 + 0.3).toBe(58.39999999999999);
    expect(columns(moveDivider(equal, 'column', 0, snapTravel(editablePositions(equal, 'column')[0], 0.3)))).toEqual([58.4, 117.1]);
    expect(columns(moveDivider(equal, 'column', 0, nudgeNumber(editablePositions(equal, 'column')[0], 1, 1, 0, 500)))).toEqual([59.1, 117.1]);
    expect(columns(wallDrag(equal, 'column', 0, 0.3))).toEqual([58.4, 117.1]);
    expect(columns(wallDrag(equal, 'column', 1, -0.3))).toEqual([58.1, 116.8]);
    expect(editablePositions(equal, 'row')).toEqual([57.6]);
    expect(wallDrag(equal, 'row', 0, 1).layout.rowPositions).toEqual([58.6]);
    // A drag that ends where it started does not commit positions (no history entry).
    expect(moveDivider(equal, 'column', 0, editablePositions(equal, 'column')[0])).toBe(equal);
  });

  it('commits clean positions when adding or removing walls from an equal layout', () => {
    expect(columns(addDivider(equal, 'column', 0))).toEqual([28.6, 58.1, 117.1]);
    expect(columns(removeDivider(equal, 'column', 0))).toEqual([117.1]);
    expect(columns(removeDivider(equal, 'column', 1))).toEqual([58.1]);
  });

  it('scales arranged walls exactly: clean when the result terminates, full precision when it repeats', () => {
    const arrangedWalls: OrganiserParameters = { ...equal, layout: { ...equal.layout, columnPositions: [58.1, 116.3] } };
    expect(116.3 * 262.8 / 175.2).toBe(174.45000000000002);
    expect(columns(editOrganiserNumber(arrangedWalls, 'length', 267.6))).toEqual([87.15, 174.45]);
    // 58.1 × 185.2 / 175.2 repeats; keep the correctly rounded value, not a shortened one.
    const repeating = columns(editOrganiserNumber(arrangedWalls, 'length', 190))![0];
    expect(repeating).toBe(exactToNumber(over(exact(58.1 * 1852), exact(1752))));
    expect(Math.abs(repeating - 58.1 * 185.2 / 175.2)).toBeLessThan(1e-12);
    expect(String(repeating).length).toBeGreaterThan(14);
  });

  it('never rounds repeating fractions or high-precision values arbitrarily', () => {
    expect(exactToNumber(over(exact(1), exact(3)))).toBe(1 / 3);
    expect(exactToNumber(over(exact(2), exact(3)))).toBe(2 / 3);
    // 100 mm inside, 1.8 mm dividers, 3 columns: 32.1333… + 0.9 repeats.
    const thirds: OrganiserParameters = { ...equal, length: 104.8 };
    const [first] = editablePositions(thirds, 'column');
    expect(Math.abs(first - (96.4 / 3 + 0.9))).toBeLessThan(1e-12);
    expect(String(first)).toMatch(/^33\.0333333333333\d*$/);
    const precise: OrganiserParameters = { ...equal, layout: { ...equal.layout, columnPositions: [58.123456789, 117.987654321] } };
    expect(editablePositions(precise, 'column')).toEqual([58.123456789, 117.987654321]);
    expect(columns(moveDivider(precise, 'column', 0, snapTravel(58.123456789, 0.3)))).toEqual([58.423456789, 117.987654321]);
    expect(columns(wallDrag(precise, 'column', 1, -1))).toEqual([58.123456789, 116.987654321]);
  });

  it('round-trips clean committed positions through editable JSON unchanged', () => {
    const edited = wallDrag(equal, 'column', 0, 0.3);
    const json = storageOrganiserFiles.encode({ name: 'Clean', parameters: edited });
    expect(json).toContain('58.4');
    expect(json).not.toMatch(/\d\.\d{12,}/);
    expect(storageOrganiserFiles.decode(json).parameters).toEqual(edited);
  });
});
