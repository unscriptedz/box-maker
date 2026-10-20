import { expect, test } from '@playwright/test';
import { DEFAULT_PARAMETERS } from '../src/generators/storage-box/parameters';

test('the shared CAD worker routes generator IDs and survives unsupported modules', async ({ page }) => {
  const workerStarted = page.waitForEvent('worker');
  await page.goto('/');
  const url = (await workerStarted).url();
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  const results = await page.evaluate(async ({ url, parameters }) => {
    const worker = new Worker(url, { type: 'module' });
    const request = (id: number, generator: string) => new Promise<{ id: number; error?: string; bounds?: { min: number[]; max: number[] }; triangleCount?: number; transferableMesh?: boolean }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Worker did not respond')), 15_000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timer);
        resolve({ id: data.id, error: data.error, bounds: data.mesh?.bounds, triangleCount: data.mesh?.triangleCount, transferableMesh: data.mesh ? data.mesh.positions instanceof Float32Array && data.mesh.indices instanceof Uint32Array : undefined });
      };
      worker.onerror = () => { clearTimeout(timer); reject(new Error('Worker failed')); };
      worker.postMessage({ id, generator, parameters });
    });
    try {
      return [await request(71, '__proto__'), await request(72, 'storage-box'), await request(73, 'unregistered-generator'), await request(74, 'storage-box')];
    } finally { worker.terminate(); }
  }, { url, parameters: DEFAULT_PARAMETERS });
  expect(results.map(({ id }) => id)).toEqual([71, 72, 73, 74]);
  for (const index of [0, 2]) {
    expect(results[index].error).toMatch(/unsupported design generator/i);
    expect(results[index].bounds).toBeUndefined();
  }
  for (const index of [1, 3]) {
    expect(results[index].error).toBeUndefined();
    expect(results[index].transferableMesh).toBe(true);
    expect(results[index].triangleCount).toBeGreaterThan(0);
    expect(results[index].bounds!.max.map((value, axis) => value - results[index].bounds!.min[axis])).toEqual([120, 90, 50]);
  }
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
});
