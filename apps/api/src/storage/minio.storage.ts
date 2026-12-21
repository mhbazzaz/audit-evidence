import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'minio';
import { StorageProvider } from './storage.provider';

@Injectable()
export class MinioStorage implements StorageProvider {
  private readonly logger = new Logger(MinioStorage.name);
  private readonly bucket = process.env.MINIO_BUCKET ?? 'evidence';
  private readonly client = new Client({
    endPoint: process.env.MINIO_ENDPOINT ?? 'localhost',
    port: Number(process.env.MINIO_PORT ?? 9000),
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY ?? 'aem-minio',
    secretKey: process.env.MINIO_SECRET_KEY ?? 'change-me-minio',
  });

  async ensureBucket() {
    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket);
    }
  }

  async put(key: string, body: Buffer, mimeType: string) {
    await this.ensureBucket();
    await this.client.putObject(this.bucket, key, body, body.length, { 'Content-Type': mimeType });
  }

  async remove(key: string) {
    await this.client.removeObject(this.bucket, key);
  }

  async get(key: string) {
    const stream = await this.client.getObject(this.bucket, key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async ping() {
    try {
      await this.client.listBuckets();
      return true;
    } catch (error) {
      this.logger.warn(`MinIO ping failed: ${String(error)}`);
      return false;
    }
  }

  async capabilities() {
    try {
      await this.client.getObjectLockConfig(this.bucket);
      return { provider: 'minio', worm: false, versioning: false };
    } catch {
      return { provider: 'minio', worm: false, versioning: false };
    }
  }
}
