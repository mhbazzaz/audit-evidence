export const AI_PROVIDER = 'AI_PROVIDER';
export const EMBEDDING_PROVIDER = 'EMBEDDING_PROVIDER';

export interface AIProvider {
  complete(prompt: string): Promise<string>;
  ping(): Promise<boolean>;
}

export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>;
  ping(): Promise<boolean>;
}
