import { expect, test } from '@playwright/test';
import { DEFAULT_PARAMETERS } from '../src/generators/storage-box/parameters';
import { PLAIN_BOX, ready } from './box-helpers';

test('the shared CAD worker routes generator IDs and survives unsupported modules', async ({ page }) => {
  const workerStarted = page.waitForEvent('worker');
  await page.goto('/');
  const url = (await workerStarted).url();
  await ready(page);
  const results = await page.evaluate(async ({ url, requests }) => {
    const worker = new Worker(url, { type: 'module' });
    const request = (id: number, generator: string, parameters: unknown) => new Promise<{ id: number; error?: string; bounds?: { min: number[]; max: number[] }; triangleCount?: number; transferableMesh?: boolean }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Worker did not respond')), 15_000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timer);
        resolve({ id: data.id, error: data.error, bounds: data.mesh?.bounds, triangleCount: data.mesh?.triangleCount, transferableMesh: data.mesh ? data.mesh.positions instanceof Float32Array && data.mesh.indices instanceof Uint32Array : undefined });
      };
      worker.onerror = () => { clearTimeout(timer); reject(new Error('Worker failed')); };
      worker.postMessage({ id, generator, parameters });
    });
    try {
      const results = [];
      for (const [id, generator, parameters] of requests) results.push(await request(id, generator, parameters));
      return results;
    } finally { worker.terminate(); }
  }, { url, requests: [[71, '__proto__', DEFAULT_PARAMETERS], [72, 'storage-box', DEFAULT_PARAMETERS], [73, 'unregistered-generator', DEFAULT_PARAMETERS], [74, 'storage-box', DEFAULT_PARAMETERS], [75, 'box', PLAIN_BOX]] as [number, string, unknown][] });
  expect(results.map(({ id }) => id)).toEqual([71, 72, 73, 74, 75]);
  for (const index of [0, 2]) {
    expect(results[index].error).toMatch(/unsupported design generator/i);
    expect(results[index].bounds).toBeUndefined();
  }
  for (const [index, size] of [[1, [120, 90, 50]], [3, [120, 90, 50]], [4, [180, 120, 35]]] as const) {
    expect(results[index].error).toBeUndefined();
    expect(results[index].transferableMesh).toBe(true);
    expect(results[index].triangleCount).toBeGreaterThan(0);
    const measured = results[index].bounds!.max.map((value, axis) => value - results[index].bounds!.min[axis]);
    size.forEach((value, axis) => expect(measured[axis]).toBeCloseTo(value, 4));
  }
  await ready(page);
});
