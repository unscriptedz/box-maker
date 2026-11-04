import type { GeometryMesh } from './geometry/types';
import { encodeBinaryStl } from './geometry/stl';

export function stlFilename(name: string): string {
  let stem = name.trim().replace(/\.stl$/i, '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').replace(/[. ]+$/, '').slice(0, 100) || 'storage-box';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem)) stem = `box-${stem}`;
  return `${stem}.stl`;
}

/** Export one mesh; a part suffix names the file `<design>-<suffix>.stl`. */
export async function downloadStl(mesh: GeometryMesh, name: string, suffix?: string): Promise<boolean> {
  const bytes = encodeBinaryStl(mesh);
  const filename = suffix ? stlFilename(name).replace(/\.stl$/i, `-${suffix}.stl`) : stlFilename(name);
  if ('__TAURI_INTERNALS__' in window) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({ defaultPath: filename, filters: [{ name: 'Binary STL (millimetres)', extensions: ['stl'] }] });
    if (!path) return false;
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    await writeFile(path, new Uint8Array(bytes));
    return true;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'model/stl' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return true;
}
