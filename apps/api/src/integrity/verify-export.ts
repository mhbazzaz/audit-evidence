import { readFileSync } from 'fs';
import { verifyExportPackage } from '../domain/integrity';

const input = JSON.parse(readFileSync(process.argv[2], 'utf8')) as {
  manifest: unknown;
  digest: string;
  signature?: string;
  publicPem?: string;
  bytesDigest?: string;
};
const result = verifyExportPackage(input);
process.stdout.write(`${JSON.stringify(result)}\n`);
process.exit(result.state === 'verified' ? 0 : 1);
