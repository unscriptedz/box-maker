import { DESIGN_FILE_MAX_BYTES } from '../designs/file';

export const SHARE_PREFIX = '#design=';
/** Base64 characters needed for the largest design file. */
const MAX_PAYLOAD = Math.ceil(DESIGN_FILE_MAX_BYTES * 4 / 3);

/** A link that opens this design file: minified JSON, as UTF-8 base64url, in the hash. */
export function shareUrl(location: { origin: string; pathname: string; search: string }, fileContents: string): string {
  const bytes = new TextEncoder().encode(JSON.stringify(JSON.parse(fileContents)));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const payload = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}${location.search}${SHARE_PREFIX}${payload}`;
}

/** The design file text in a design link's hash, or null when the hash is not a readable design link. */
export function readShareHash(hash: string): string | null {
  if (!hash.startsWith(SHARE_PREFIX)) return null;
  const payload = hash.slice(SHARE_PREFIX.length);
  if (!payload || payload.length > MAX_PAYLOAD || !/^[A-Za-z0-9_-]+$/.test(payload)) return null;
  try {
    const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
  } catch { return null; }
}
