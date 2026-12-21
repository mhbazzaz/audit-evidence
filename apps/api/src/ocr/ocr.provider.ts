export const OCR_PROVIDER = 'OCR_PROVIDER';

export interface OCRProvider {
  recognize(image: Buffer, mimeType: string): Promise<string>;
}
