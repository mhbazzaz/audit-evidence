import { Injectable, Logger } from '@nestjs/common';
import { OCRProvider } from './ocr.provider';

@Injectable()
export class TesseractOcr implements OCRProvider {
  private readonly logger = new Logger(TesseractOcr.name);

  async recognize(image: Buffer): Promise<string> {
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      try {
        const result = await worker.recognize(image);
        return result.data.text ?? '';
      } finally {
        await worker.terminate();
      }
    } catch (error) {
      this.logger.warn(`OCR failed: ${String(error)}`);
      throw error;
    }
  }
}
