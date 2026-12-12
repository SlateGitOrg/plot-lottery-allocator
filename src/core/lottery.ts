import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const SEED_RE = /^[0-9a-f]{64}$/;
const HASH_RE = /^[0-9a-f]{64}$/;

export function isSeed(value: string): boolean {
  return SEED_RE.test(value);
}

export function isCommitment(value: string): boolean {
  return HASH_RE.test(value);
}

/** A fresh 32-byte seed from the operating system's CSPRNG, as hex. */
export function generateSeed(): string {
  return randomBytes(32).toString('hex');
}

/** SHA-256 over the 32 raw seed bytes (not over the hex text), as hex. */
export function commit(seedHex: string): string {
  assertSeed(seedHex);
  return createHash('sha256').update(Buffer.from(seedHex, 'hex')).digest('hex');
}

/** True when `seedHex` is a well-formed seed whose commitment equals `commitment`. */
export function verifyReveal(seedHex: string, commitment: string): boolean {
  if (!isSeed(seedHex) || !isCommitment(commitment)) return false;
  const a = Buffer.from(commit(seedHex), 'hex');
  const b = Buffer.from(commitment, 'hex');
  return timingSafeEqual(a, b);
}

/**
 * Lottery number of one applicant: HMAC-SHA256 keyed with the raw seed bytes over the
 * applicant id. It is compared as lowercase hex, which orders identically to the bytes.
 */
export function lotteryNumber(seedHex: string, applicantId: string): string {
  assertSeed(seedHex);
  return createHmac('sha256', Buffer.from(seedHex, 'hex'))
    .update(applicantId, 'utf8')
    .digest('hex');
}

function assertSeed(seedHex: string): void {
  if (!isSeed(seedHex)) throw new Error('seed must be 32 bytes as 64 lowercase hex characters');
}
