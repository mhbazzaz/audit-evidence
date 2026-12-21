export const STORAGE_PROVIDER = 'STORAGE_PROVIDER';

export interface StorageProvider {
  ensureBucket(): Promise<void>;
  put(key: string, body: Buffer, mimeType: string): Promise<void>;
  remove(key: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  ping(): Promise<boolean>;
  capabilities(): Promise<{ provider: string; worm: boolean; versioning: boolean }>;
}
