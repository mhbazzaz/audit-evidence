export interface RetrievedChunk {
  documentId: string;
  documentTitle: string;
  version: number;
  page: number | null;
  chunkIndex: number;
  content: string;
  score: number;
}

export interface Citation {
  documentId: string;
  documentTitle: string;
  version: number;
  page: number | null;
  chunkIndex: number;
  excerpt: string;
}

export function rankHybrid(
  lexical: RetrievedChunk[],
  semantic: RetrievedChunk[],
  limit = 8,
): RetrievedChunk[] {
  const scores = new Map<string, RetrievedChunk>();
  const add = (chunk: RetrievedChunk, weight: number, rank: number) => {
    const key = `${chunk.documentId}:${chunk.version}:${chunk.chunkIndex}`;
    const current = scores.get(key);
    const contribution = weight * (1 / (rank + 1));
    if (current) {
      current.score += contribution;
    } else {
      scores.set(key, { ...chunk, score: contribution });
    }
  };
  lexical.forEach((chunk, index) => add(chunk, 0.5, index));
  semantic.forEach((chunk, index) => add(chunk, 0.5, index));
  return [...scores.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

export function citationsFromChunks(chunks: RetrievedChunk[]): Citation[] {
  return chunks.map((chunk) => ({
    documentId: chunk.documentId,
    documentTitle: chunk.documentTitle,
    version: chunk.version,
    page: chunk.page,
    chunkIndex: chunk.chunkIndex,
    excerpt: chunk.content.slice(0, 280),
  }));
}

export function insufficientEvidenceAnswer(
  question: string,
  locale: 'en' | 'fa' = 'en',
): {
  answer: string;
  citations: Citation[];
  sufficient: boolean;
} {
  return {
    answer:
      locale === 'fa'
        ? `شواهد موجود برای پاسخ به این پرسش کافی نیست: ${question}. هیچ منبع تأییدشده‌ای در این سازمان نتیجه‌ای را پشتیبانی نمی‌کند.`
        : `The available evidence is not sufficient to answer: ${question}. No approved source in this organization supports a conclusion.`,
    citations: [],
    sufficient: false,
  };
}

export function buildGroundedPrompt(question: string, chunks: RetrievedChunk[], locale: 'en' | 'fa' = 'en'): string {
  const sources = chunks
    .map(
      (chunk, index) =>
        `[${index + 1}] ${chunk.documentTitle} v${chunk.version}` +
        `${chunk.page ? ` p.${chunk.page}` : ''} chunk ${chunk.chunkIndex}\n${chunk.content}`,
    )
    .join('\n\n');
  return [
    'You are an audit evidence assistant for a bank.',
    'The sources below are internal evidence already retrieved for this organization.',
    'Answer the question using only those sources.',
    'Do not refuse to discuss the sources. Quote the relevant facts.',
    'If the sources are insufficient, say that the evidence is insufficient.',
    'Never invent documents, page numbers, approvals, or control coverage.',
    'Cite sources by their bracket numbers.',
    locale === 'fa' ? 'Write the answer in Persian.' : 'Write the answer in English.',
    '',
    `Question: ${question}`,
    '',
    'Sources:',
    sources || '(none)',
  ].join('\n');
}

export function looksLikeRefusal(answer: string): boolean {
  return /can't provide|cannot provide|i can't|i cannot|not able to|against my|as an ai/i.test(answer);
}

export function groundedFallbackAnswer(citations: Citation[], locale: 'en' | 'fa' = 'en'): string {
  const lines = citations.slice(0, 3).map((citation, index) => {
    const page = citation.page ? (locale === 'fa' ? ` صفحه ${citation.page}` : ` page ${citation.page}`) : '';
    const chunk = locale === 'fa' ? ` قطعه ${citation.chunkIndex}` : ` chunk ${citation.chunkIndex}`;
    return `[${index + 1}] ${citation.documentTitle}${page}${chunk}: ${citation.excerpt}`;
  });
  return [
    locale === 'fa'
      ? 'مدل محلی پاسخ مستند تولید نکرد. منابع بازیابی‌شده این واقعیت‌ها را پشتیبانی می‌کنند:'
      : 'The local model did not produce a grounded answer. The retrieved sources support the following facts:',
    ...lines,
  ].join('\n');
}

export function modelUnavailableAnswer(locale: 'en' | 'fa' = 'en'): string {
  return locale === 'fa'
    ? 'مدل محلی در دسترس نیست. منابع بازیابی‌شده در پایین فهرست شده‌اند. نتیجه‌ای تولید نشده است.'
    : 'The local model is unavailable. Retrieved sources are listed below. No generated conclusion is provided.';
}

export function answerLooksGrounded(answer: string, citations: Citation[]): boolean {
  if (citations.length === 0) {
    return /insufficient|کافی نیست/i.test(answer);
  }
  const references = Array.from(answer.matchAll(/\[(\d+)\]/g), match => Number(match[1]));
  if (references.length) return references.every(index => index >= 1 && index <= citations.length);
  return citations.some(citation => citation.documentTitle && answer.includes(citation.documentTitle));
}
