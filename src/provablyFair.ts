/**
 * Provably-fair primitives, following Stake's published verification method
 * (stake.com/provably-fair/implementation), which BC.Game, Rainbet and most
 * "Stake-style" originals reuse:
 *
 *   bytes  = HMAC_SHA256(key = serverSeed, message = `${clientSeed}:${nonce}:${cursor}`)
 *   float  = Σ bytes[i] / 256^(i+1), i = 0..3      → [0, 1)
 *   dice   = floor(float × 10001) / 100            → 0.00 … 100.00
 *   limbo  = max(1, floor((1e8 / (float × 1e8)) × (1 − edge) × 100) / 100)
 *
 * and the commitment check is SHA-256(serverSeed) == the hash shown before play.
 * Uses Web Crypto, available in browsers on HTTPS and in Node 20+.
 */

const enc = new TextEncoder();

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hmacSha256(key: string, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(message)));
}

export async function sha256Hex(value: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value))));
}

/** The HMAC message, in Stake's `client:nonce:cursor` order. */
export function stakeMessage(clientSeed: string, nonce: number | string, cursor: number | string = 0): string {
  return `${clientSeed}:${nonce}:${cursor}`;
}

/** Σ byte[i] / 256^(i+1) over 4 bytes starting at `offset` → [0, 1). */
export function bytesToFloat(bytes: Uint8Array, offset = 0): number {
  return (
    bytes[offset] / 256 +
    bytes[offset + 1] / 256 ** 2 +
    bytes[offset + 2] / 256 ** 3 +
    bytes[offset + 3] / 256 ** 4
  );
}

export function stakeDiceResult(float: number): number {
  return Math.floor(float * 10001) / 100;
}

export function stakeLimboResult(float: number, edge = 0.01): number {
  const scaled = 1e8; // as in Stake's published Limbo code
  const raw = (scaled / (float * scaled)) * (1 - edge);
  return Math.max(1, Math.floor(raw * 100) / 100);
}

/** Full Stake-style verification for one bet. */
export async function verifyStakeBet(serverSeed: string, clientSeed: string, nonce: number, cursor = 0) {
  const [bytes, commitment] = await Promise.all([
    hmacSha256(serverSeed, stakeMessage(clientSeed, nonce, cursor)),
    sha256Hex(serverSeed),
  ]);
  const float = bytesToFloat(bytes);
  return { hmac: toHex(bytes), commitment, float, dice: stakeDiceResult(float) };
}
