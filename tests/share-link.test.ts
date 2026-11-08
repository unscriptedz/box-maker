import { describe, expect, it } from 'vitest';
import { readShareHash, shareUrl, SHARE_PREFIX } from '../src/studio/share-link';
import { boxFiles } from '../src/generators/box/file';
import { DEFAULT_BOX } from '../src/generators/box/parameters';

const at = { origin: 'https://example.test', pathname: '/boxes/', search: '?box' };
describe('design links', () => {
  it('round-trips a design file through the URL hash', () => {
    const contents = boxFiles.encode({ name: 'Desk ✓', parameters: DEFAULT_BOX });
    const url = shareUrl(at, contents);
    expect(url.startsWith(`https://example.test/boxes/?box${SHARE_PREFIX}`)).toBe(true);
    expect(new URL(url).hash.slice(SHARE_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(boxFiles.decode(readShareHash(new URL(url).hash)!)).toEqual({ name: 'Desk ✓', parameters: DEFAULT_BOX });
  });
  it('ignores hashes that are not design links or cannot be read', () => {
    expect(readShareHash('')).toBeNull();
    expect(readShareHash('#top')).toBeNull();
    expect(readShareHash(`${SHARE_PREFIX}%%%`)).toBeNull();
    expect(readShareHash(`${SHARE_PREFIX}${'A'.repeat(90_000)}`)).toBeNull();
  });
});
