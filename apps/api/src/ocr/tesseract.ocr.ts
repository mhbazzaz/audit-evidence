import { Injectable, Logger } from '@nestjs/common';
import { OCRProvider } from './ocr.provider';

@Injectable()
export class TesseractOcr implements OCRProvider {
  private readonly logger = new Logger(TesseractOcr.name);

  async recognize(image: Buffer): Promise<string> {
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      const result = await worker.recognize(image);
      await worker.terminate();
      return result.data.text ?? '';
    } catch (error) {
      this.logger.warn(`OCR failed: ${String(error)}`);
      return '';
    }
  }
}
