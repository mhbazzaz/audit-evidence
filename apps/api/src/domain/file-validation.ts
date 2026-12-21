export const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
  'text/plain': ['.txt'],
  'text/csv': ['.csv'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
};

export function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.');
  return index >= 0 ? fileName.slice(index).toLowerCase() : '';
}

export function validateUpload(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  maxBytes: number;
}): { ok: true } | { ok: false; reason: string } {
  if (!input.fileName || input.fileName.includes('..') || input.fileName.includes('/') || input.fileName.includes('\\')) {
    return { ok: false, reason: 'File name is not allowed' };
  }
  if (input.sizeBytes <= 0) {
    return { ok: false, reason: 'File is empty' };
  }
  if (input.sizeBytes > input.maxBytes) {
    return { ok: false, reason: `File exceeds the ${input.maxBytes} byte limit` };
  }
  const allowed = ALLOWED_MIME_TYPES[input.mimeType];
  if (!allowed) {
    return { ok: false, reason: 'File type is not supported' };
  }
  const ext = extensionOf(input.fileName);
  if (!allowed.includes(ext)) {
    return { ok: false, reason: 'File extension does not match the declared type' };
  }
  return { ok: true };
}

export function needsOcr(mimeType: string): boolean {
  return mimeType.startsWith('image/');
}

export function uploadLimit() {
  const size = Number(process.env.MAX_UPLOAD_BYTES ?? 26214400);
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error('Invalid MAX_UPLOAD_BYTES');
  return size;
}
