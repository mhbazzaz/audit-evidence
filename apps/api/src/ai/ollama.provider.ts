import { Injectable, Logger } from '@nestjs/common';
import { AIProvider, EmbeddingProvider } from './ai.provider';

@Injectable()
export class OllamaProvider implements AIProvider, EmbeddingProvider {
  private readonly logger = new Logger(OllamaProvider.name);
  private readonly baseUrl = process.env.OLLAMA_URL ?? 'http://localhost:11434';
  private readonly chatModel = process.env.OLLAMA_CHAT_MODEL ?? 'llama3.2:3b';
  private readonly embedModel = process.env.OLLAMA_EMBED_MODEL ?? 'nomic-embed-text';

  async complete(prompt: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.chatModel, prompt, stream: false }),
    });
    if (!response.ok) {
      throw new Error(`Ollama generate failed with ${response.status}`);
    }
    const body = (await response.json()) as { response?: string };
    return body.response?.trim() ?? '';
  }

  async embed(text: string): Promise<number[]> {
    const response = await fetch(`${this.baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.embedModel, prompt: text }),
    });
    if (!response.ok) {
      throw new Error(`Ollama embeddings failed with ${response.status}`);
    }
    const body = (await response.json()) as { embedding?: number[] };
    if (!body.embedding?.length) {
      throw new Error('Ollama returned an empty embedding');
    }
    return body.embedding;
  }

  async ping() {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      return response.ok;
    } catch (error) {
      this.logger.warn(`Ollama ping failed: ${String(error)}`);
      return false;
    }
  }
}
