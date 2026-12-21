import { needsOcr } from '../domain/file-validation';
import { OCRProvider } from '../ocr/ocr.provider';

export async function extractText(
  buffer: Buffer,
  mimeType: string,
  ocr: OCRProvider,
): Promise<{ text: string; pageCount: number | null }> {
  if (mimeType === 'text/plain' || mimeType === 'text/csv') {
    return { text: buffer.toString('utf8'), pageCount: 1 };
  }
  if (mimeType === 'application/pdf') {
    const pdfParse = (await import('pdf-parse')).default as (data: Buffer) => Promise<{ text: string; numpages: number }>;
    const parsed = await pdfParse(buffer);
    return { text: parsed.text ?? '', pageCount: parsed.numpages ?? null };
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    return { text: result.value ?? '', pageCount: null };
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const text = workbook.SheetNames.map((name) => XLSX.utils.sheet_to_csv(workbook.Sheets[name])).join('\n');
    return { text, pageCount: workbook.SheetNames.length };
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
    const text = buffer.toString('utf8').replace(/[^ -~\n\r\t]/g, ' ');
    return { text, pageCount: null };
  }
  if (needsOcr(mimeType)) {
    const text = await ocr.recognize(buffer, mimeType);
    return { text, pageCount: 1 };
  }
  return { text: '', pageCount: null };
}

export function chunkText(text: string, size = 900, overlap = 120): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    const end = Math.min(normalized.length, start + size);
    chunks.push(normalized.slice(start, end));
    if (end === normalized.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks;
}
