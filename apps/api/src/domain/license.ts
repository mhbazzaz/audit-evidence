import { createPublicKey, verify } from 'crypto';

export type EntitlementPayload = {
  installationId: string;
  features: string[];
  validUntil: string;
};

export function verifyEntitlement(payload: EntitlementPayload, signature: string, publicPem: string) {
  const body = Buffer.from(JSON.stringify(payload));
  try {
    return verify(null, body, createPublicKey(publicPem), Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}

export function entitlementActive(validUntil: Date, now = new Date(), graceDays = 14) {
  const grace = new Date(validUntil.getTime() + graceDays * 24 * 60 * 60 * 1000);
  if (now <= validUntil) return 'ACTIVE';
  if (now <= grace) return 'GRACE';
  return 'EXPIRED';
}
