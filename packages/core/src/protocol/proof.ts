import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";

/**
 * Both sides prove they know the pairing token without sending it: HMAC-SHA256 keyed by the
 * token's 32 hex characters, over "<who>:<display nonce>:<app nonce>". `who` stops one side's
 * proof being played back as the other's.
 */
export function linkProof(token: string, who: "app" | "display", displayNonce: string, appNonce: string): string {
  return bytesToHex(hmac(sha256, utf8ToBytes(token), utf8ToBytes(`${who}:${displayNonce}:${appNonce}`)));
}

export const newNonce = (): string => bytesToHex(randomBytes(16));

/** Compares in constant time for equal lengths. */
export function sameProof(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
