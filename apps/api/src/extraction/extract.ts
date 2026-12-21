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
    const { default: JSZip } = await import('jszip');
    const { DOMParser } = await import('@xmldom/xmldom');
    const archive = await JSZip.loadAsync(buffer);
    const slides = archive.file(/^ppt\/slides\/slide\d+\.xml$/);
    if (!slides.length) throw new Error('No PowerPoint slides found');
    slides.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    const pages: string[] = [];
    for (const slide of slides) {
      const xml = await slide.async('string');
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const runs = doc.getElementsByTagNameNS('*', 't');
      pages.push(Array.from(runs, node => node.textContent).join(' '));
    }
    return { text: pages.join('\n'), pageCount: pages.length };
  }
  if (needsOcr(mimeType)) {
    const text = await ocr.recognize(buffer, mimeType);
    return { text, pageCount: 1 };
  }
  return { text: '', pageCount: null };
}

export function chunkText(text: string, size = 900, overlap = 120): string[] {
  if (!Number.isInteger(size) || !Number.isInteger(overlap) || overlap < 0 || size <= overlap) {
    throw new RangeError('Chunk size must exceed the non-negative overlap');
  }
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
