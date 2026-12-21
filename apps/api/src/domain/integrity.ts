import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';

export function sha256(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex');
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, sortValue(item)]));
  }
  return value;
}

export function canonicalManifest(manifest: unknown) {
  return JSON.stringify(sortValue(manifest));
}

function keyPaths() {
  const root = process.env.SIGNING_KEY_DIR ?? join(process.cwd(), '../../data/signing');
  return {
    root,
    privatePath: process.env.SIGNING_PRIVATE_KEY_PATH ?? join(root, 'ed25519-private.pem'),
    publicPath: process.env.SIGNING_PUBLIC_KEY_PATH ?? join(root, 'ed25519-public.pem'),
  };
}

export function loadSigningKeys() {
  const paths = keyPaths();
  if (existsSync(paths.privatePath) && existsSync(paths.publicPath)) {
    return {
      privateKey: createPrivateKey(readFileSync(paths.privatePath)),
      publicKey: createPublicKey(readFileSync(paths.publicPath)),
      publicPem: readFileSync(paths.publicPath, 'utf8'),
    };
  }
  if (process.env.SIGNING_REQUIRED === 'true') return null;
  mkdirSync(dirname(paths.privatePath), { recursive: true });
  const pair = generateKeyPairSync('ed25519');
  writeFileSync(paths.privatePath, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  writeFileSync(paths.publicPath, pair.publicKey.export({ type: 'spki', format: 'pem' }));
  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    publicPem: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  };
}

export function signDigest(digest: string) {
  const keys = loadSigningKeys();
  if (!keys) return null;
  return sign(null, Buffer.from(digest), keys.privateKey).toString('base64');
}

export function verifyDigest(digest: string, signature: string, publicPem?: string) {
  const keys = publicPem ? { publicKey: createPublicKey(publicPem) } : loadSigningKeys();
  if (!keys) return 'unverifiable' as const;
  try {
    return verify(null, Buffer.from(digest), keys.publicKey, Buffer.from(signature, 'base64')) ? 'verified' : 'invalid';
  } catch {
    return 'invalid' as const;
  }
}

export function verifyExportPackage(input: { manifest: unknown; digest: string; signature?: string | null; publicPem?: string; bytesDigest?: string }) {
  const computed = sha256(canonicalManifest(input.manifest));
  if (computed !== input.digest) return { state: 'invalid' as const, reason: 'Manifest digest does not match' };
  if (input.bytesDigest && input.bytesDigest !== (input.manifest as { contentDigest?: string }).contentDigest) {
    return { state: 'invalid' as const, reason: 'Exported bytes do not match the signed digest' };
  }
  if (!input.signature) return { state: 'unverifiable' as const, reason: 'Signature is missing' };
  const signatureState = verifyDigest(input.digest, input.signature, input.publicPem);
  return { state: signatureState, reason: signatureState === 'verified' ? 'Signature matches' : 'Signature check failed' };
}
