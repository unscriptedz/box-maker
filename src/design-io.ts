import { DESIGN_FILE_MAX_BYTES } from './designs/file';
import type { DesignFileCodec, EditableDesign } from './designs/types';
import { stlFilename } from './export';
import type { GeometryRequest, GeometryResponse } from './geometry/protocol';

/** File input works in browsers and WebView2 without granting filesystem reads. */
export function chooseDesignFile(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    input.setAttribute('aria-label', 'Choose a Script’s Boxes design JSON file');
    const cleanup = () => input.remove();
    input.addEventListener('cancel', () => { cleanup(); resolve(null); }, { once: true });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      cleanup();
      if (!file) { resolve(null); return; }
      if (file.size > DESIGN_FILE_MAX_BYTES) {
        reject(new Error('Design files must be 64 KiB or smaller.'));
        return;
      }
      try { resolve(await file.text()); }
      catch { reject(new Error('The design file could not be read. Your current design has been kept.')); }
    }, { once: true });
    document.body.appendChild(input);
    try { input.click(); }
    catch (error) { cleanup(); reject(error); }
  });
}

/** Validate a candidate solid without mutating the editor, its worker, or storage. */
export function validateDesignGeometry(generator: string, parameters: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    let instance: Worker;
    try { instance = new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' }); }
    catch { reject(new Error('The local CAD engine could not validate the imported design.')); return; }
    const finish = (error?: string) => {
      window.clearTimeout(timeout);
      instance.terminate();
      if (error) reject(new Error(error)); else resolve();
    };
    const timeout = window.setTimeout(() => finish('Import validation timed out. Your current design has been kept.'), 30_000);
    instance.onerror = (event) => { event.preventDefault(); finish('The local CAD engine could not validate the imported design.'); };
    instance.onmessageerror = () => finish('The imported geometry response could not be read.');
    instance.onmessage = ({ data }: MessageEvent<GeometryResponse>) => {
      if (data.id !== 1) return;
      finish(data.error ?? (data.mesh ? undefined : 'The imported design did not produce geometry.'));
    };
    try { instance.postMessage({ id: 1, generator, parameters } satisfies GeometryRequest); }
    catch { finish('The imported parameters could not be sent to the CAD engine.'); }
  });
}

export async function downloadDesignJson<Parameters>(design: EditableDesign<Parameters>, codec: DesignFileCodec<Parameters>): Promise<boolean> {
  const contents = codec.encode(design);
  const filename = stlFilename(design.name).replace(/\.stl$/i, '.formbox.json');
  if ('__TAURI_INTERNALS__' in window) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const file = await save({ defaultPath: filename, filters: [{ name: 'Editable Script’s Boxes design', extensions: ['json'] }] });
    if (!file) return false;
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    await writeFile(file, new TextEncoder().encode(contents));
    return true;
  }
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return true;
}
