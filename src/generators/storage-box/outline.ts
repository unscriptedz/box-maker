import type { BoxParameters } from './parameters';
import type { Point2 } from '../../geometry/types';

/** All outlines are convex, CCW, centered on their specified exterior bounds. */
export function outlinePoints(parameters: BoxParameters): Point2[] {
  const { width, depth, outline, cornerRadius, polygonSides } = parameters;
  if (outline === 'rectangle' || (outline === 'rounded' && cornerRadius === 0)) {
    return [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]];
  }
  if (outline === 'polygon') {
    const points: Point2[] = Array.from({ length: polygonSides }, (_, index) => {
      const angle = Math.PI / 2 + index * 2 * Math.PI / polygonSides;
      return [Math.cos(angle), Math.sin(angle)];
    });
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return points.map(([x, y]) => [((x - minX) / (maxX - minX) - 0.5) * width, ((y - minY) / (maxY - minY) - 0.5) * depth]);
  }
  // Curved walls use a 0.025 mm maximum chord error. The exact
  // same polygon is used in validation, CAD booleans, the viewport and export.
  const r = cornerRadius;
  const segments = Math.max(8, Math.ceil(Math.PI / 2 / (2 * Math.acos(1 - Math.min(0.025 / r, 1)))));
  const centers: Point2[] = [[width / 2 - r, depth / 2 - r], [-width / 2 + r, depth / 2 - r], [-width / 2 + r, -depth / 2 + r], [width / 2 - r, -depth / 2 + r]];
  const points: Point2[] = [];
  for (let corner = 0; corner < 4; corner++) {
    for (let step = 0; step <= segments; step++) {
      const angle = (corner + step / segments) * Math.PI / 2;
      const point: Point2 = [centers[corner][0] + r * Math.cos(angle), centers[corner][1] + r * Math.sin(angle)];
      const previous = points.at(-1);
      if (!previous || Math.hypot(point[0] - previous[0], point[1] - previous[1]) > 1e-8) points.push(point);
    }
  }
  if (Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1]) <= 1e-8) points.pop();
  return points;
}
