import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe("Script's Boxes name", () => {
  it('names the page, the web app and the desktop app', () => {
    expect(readFileSync('index.html', 'utf8')).toContain("<title>Script's Boxes</title>");
    expect(JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))).toMatchObject({ name: "Script's Boxes", short_name: "Script's Boxes" });
    const tauri = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
    expect(tauri.productName).toBe("Script's Boxes");
    expect(tauri.app.windows[0].title).toBe("Script's Boxes");
    expect(tauri.identifier).toBe('studio.formbox.designer');
  });
  it('keeps the STL header that every fixture contains', () => {
    expect(readFileSync('src/geometry/stl.ts', 'utf8')).toContain('FORMBOX binary STL | coordinates in millimetres | Z up');
  });
  it('leaves no user-facing Formbox text in the app or docs', () => {
    for (const file of ['src/studio/DesignStudio.tsx', 'src/main.tsx', 'src/design-io.ts', 'src/studio/workspace.ts', 'README.md', 'DESIGN_FILES.md', 'ARCHITECTURE.md'])
      expect(readFileSync(file, 'utf8').replace(/formbox[.-][\w.-]*|\.formbox\.json|FORMBOX binary STL/g, ''), file).not.toMatch(/formbox/i);
  });
});
