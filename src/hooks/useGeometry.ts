import { useEffect, useRef, useState } from 'react';
import type { GeometryMesh } from '../geometry/types';
import type { GeometryRequest, GeometryResponse } from '../geometry/protocol';

export function useGeometry(generator: string, parameters: unknown, revision = 0, live = false) {
  const key = JSON.stringify({ generator, parameters, revision });
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const lastSent = useRef(0);
  const [result, setResult] = useState<{ mesh: GeometryMesh | null; error: string | null; key: string }>({ mesh: null, error: null, key: '' });
  const [fatalError, setFatalError] = useState<string | null>(null);

  useEffect(() => {
    let instance: Worker;
    const fail = () => {
      setFatalError('The local CAD engine could not start. Reload the app to try again.');
      instance?.terminate();
      worker.current = null;
    };
    try {
      instance = new Worker(new URL('../geometry.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      fail();
      return;
    }
    worker.current = instance;
    instance.onerror = (event) => { event.preventDefault(); fail(); };
    instance.onmessageerror = fail;
    return () => { instance.terminate(); worker.current = null; };
  }, []);

  useEffect(() => {
    const id = ++sequence.current;
    const instance = worker.current;
    if (!instance) return;
    instance.onmessage = ({ data }: MessageEvent<GeometryResponse>) => {
      if (data.id !== sequence.current) return;
      setResult({ mesh: data.mesh ?? null, error: data.error ?? null, key });
    };
    const timer = window.setTimeout(() => {
      try {
        const { generator: requestedGenerator, parameters: requestedParameters } = JSON.parse(key);
        lastSent.current = performance.now();
        instance.postMessage({ id, generator: requestedGenerator, parameters: requestedParameters } satisfies GeometryRequest);
      }
      catch { setFatalError('The local CAD engine stopped responding. Reload the app to try again.'); }
    }, live ? Math.max(0, 80 - (performance.now() - lastSent.current)) : 180);
    return () => window.clearTimeout(timer);
  }, [key, live]);

  return { mesh: fatalError ? null : result.mesh, busy: !fatalError && result.key !== key, error: fatalError ?? (result.key === key ? result.error : null) };
}
