import { StorageProvider } from './storage.provider';

export class MemoryStorage implements StorageProvider {
  private readonly files = new Map<string, Buffer>();

  async ensureBucket() {}

  async put(key: string, body: Buffer) {
    this.files.set(key, body);
  }

  async get(key: string) {
    const file = this.files.get(key);
    if (!file) throw new Error('File not found');
    return file;
  }

  async ping() {
    return true;
  }
}
