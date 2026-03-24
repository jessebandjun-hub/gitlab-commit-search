// Mock BgeM3Embedder for testing without loading real ONNX model
import { mockEmbeddingResult } from '../fixtures/vectors';

export interface EmbeddingResult {
  dense: number[];
  sparse: {
    indices: number[];
    values: number[];
  };
}

export class MockBgeM3Embedder {
  private initialized = false;

  async init(): Promise<void> {
    this.initialized = true;
  }

  async embed(text: string): Promise<EmbeddingResult> {
    if (!this.initialized) {
      throw new Error('Embedder not initialized. Call init() first.');
    }

    // Return deterministic mock based on text length for variety
    const baseValue = (text.length % 100) / 100;
    return {
      dense: new Array(1024).fill(0).map((_, i) => (baseValue + i / 1024) % 1),
      sparse: {
        indices: [101 + text.length, 234, 567],
        values: [0.5 * baseValue, 0.3, 0.2]
      }
    };
  }
}
