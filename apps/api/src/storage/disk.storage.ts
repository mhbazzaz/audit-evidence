import { mkdir, unlink, readFile, writeFile } from 'fs/promises';
import { dirname, join } from 'path';
import { StorageProvider } from './storage.provider';

export class DiskStorage implements StorageProvider {
  constructor(private readonly root = process.env.DISK_STORAGE_ROOT ?? join(process.cwd(), '../../data/objects')) {}

  async ensureBucket() {
    await mkdir(this.root, { recursive: true });
  }

  async put(key: string, body: Buffer) {
    const path = join(this.root, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }

  async remove(key: string) {
    await unlink(join(this.root, key));
  }

  async get(key: string) {
    return readFile(join(this.root, key));
  }

  async ping() {
    try {
      await this.ensureBucket();
      return true;
    } catch {
      return false;
    }
  }

  async capabilities() {
    return { provider: 'disk', worm: false, versioning: false };
  }
}
