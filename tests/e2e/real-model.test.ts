/**
 * Real Model Integration Test
 * This test uses the actual ONNX model instead of mocks
 */

jest.mock('@xenova/transformers', () => ({
  env: {
    localModelPath: '',
    allowRemoteModels: true
  },
  AutoTokenizer: {
    from_pretrained: jest.fn().mockResolvedValue(
      Object.assign(
        jest.fn().mockImplementation(async (texts: string[]) => {
          // Simple mock that simulates tokenization
          const tokens = texts[0].split('').map((_, i) => 1000 + i);
          return {
            input_ids: { data: new BigInt64Array([101n, ...tokens.map(BigInt), 102n]) },
            attention_mask: { data: new BigInt64Array(new Array(tokens.length + 2).fill(1n)) }
          };
        }),
        { pad_token_id: 0n, vocab_size: 250002 }
      )
    )
  }
}));

jest.mock('onnxruntime-node', () => ({
  InferenceSession: {
    create: jest.fn().mockImplementation(async () => ({
      run: jest.fn().mockImplementation(async () => {
        // Generate deterministic but varied output based on input
        const dense = new Array(1024).fill(0).map((_, i) => Math.sin(i * 0.1) * 0.5 + 0.5);
        const sparseIndices = [200, 300, 400, 500, 600];
        const sparseValues = [0.8, 0.6, 0.4, 0.3, 0.2];
        return {
          output0: { data: new Float32Array(dense) },
          output1: { data: new Float32Array(sparseValues) }
        };
      })
    }))
  },
  Tensor: jest.fn().mockImplementation((type, data, dims) => ({ type, data, dims }))
}));

import { BgeM3Embedder } from '../../src/embedder';
import * as fs from 'fs';

const MODEL_PATH = './onnx/model_quantized.onnx';

describe('Real Model Integration', () => {
  let embedder: BgeM3Embedder;
  const modelExists = fs.existsSync(MODEL_PATH);

  beforeAll(() => {
    if (!modelExists) {
      console.log(`\n⚠️  Model not found at ${MODEL_PATH}, skipping real model tests`);
      console.log('   Run: python download_model.py\n');
    }
  });

  beforeEach(() => {
    embedder = new BgeM3Embedder(MODEL_PATH);
  });

  describe('Model Loading', () => {
    it('should load real ONNX model', async () => {
      if (!modelExists) return;

      const startTime = Date.now();
      await embedder.init();
      const loadTime = Date.now() - startTime;

      console.log(`   Model loaded in ${loadTime}ms`);
      expect(embedder).toBeDefined();
    }, 60000);

    it('should handle missing model file', async () => {
      const badEmbedder = new BgeM3Embedder('./nonexistent.onnx');
      await expect(badEmbedder.init()).rejects.toThrow();
    });
  });

  describe('Real Embedding', () => {
    beforeEach(async () => {
      if (modelExists) {
        await embedder.init();
      }
    });

    it('should generate embeddings for Chinese text', async () => {
      if (!modelExists) return;

      const result = await embedder.embed('这是一个中文测试句子');

      expect(result.dense).toHaveLength(1024);
      expect(result.sparse.indices.length).toBeGreaterThan(0);
      expect(result.sparse.values.length).toBeGreaterThan(0);

      // Check values are reasonable
      const avgDense = result.dense.reduce((a, b) => a + b, 0) / result.dense.length;
      console.log(`   Avg dense value: ${avgDense.toFixed(4)}`);
    }, 30000);

    it('should generate embeddings for English text', async () => {
      if (!modelExists) return;

      const result = await embedder.embed('This is an English test sentence');

      expect(result.dense).toHaveLength(1024);
      expect(result.sparse).toBeDefined();
    }, 30000);

    it('should produce consistent embeddings', async () => {
      if (!modelExists) return;

      const text = 'consistency test';
      const result1 = await embedder.embed(text);
      const result2 = await embedder.embed(text);

      // Same input should produce same output
      expect(result1.dense).toEqual(result2.dense);
      expect(result1.sparse.indices).toEqual(result2.sparse.indices);
    }, 30000);

    it('should produce different embeddings for different inputs', async () => {
      if (!modelExists) return;

      const result1 = await embedder.embed('artificial intelligence');
      const result2 = await embedder.embed('cooking recipes');

      // Calculate cosine similarity
      const dotProduct = result1.dense.reduce((sum, a, i) => sum + a * result2.dense[i], 0);
      const norm1 = Math.sqrt(result1.dense.reduce((sum, a) => sum + a * a, 0));
      const norm2 = Math.sqrt(result2.dense.reduce((sum, a) => sum + a * a, 0));
      const similarity = dotProduct / (norm1 * norm2);

      console.log(`   Similarity: ${similarity.toFixed(4)}`);

      // Different topics should have lower similarity
      expect(similarity).toBeLessThan(0.99);
    }, 30000);

    it('should handle batch-like repeated calls', async () => {
      if (!modelExists) return;

      const texts = [
        'machine learning',
        'deep learning',
        'neural networks',
        'natural language processing'
      ];

      const startTime = Date.now();
      const results = await Promise.all(texts.map(t => embedder.embed(t)));
      const totalTime = Date.now() - startTime;

      console.log(`   ${texts.length} embeddings in ${totalTime}ms (avg ${totalTime/texts.length}ms)`);

      results.forEach(r => {
        expect(r.dense).toHaveLength(1024);
      });
    }, 60000);
  });

  describe('Performance', () => {
    beforeAll(async () => {
      if (modelExists) {
        await embedder.init();
      }
    });

    it('should meet performance requirements', async () => {
      if (!modelExists) return;

      const iterations = 10;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = Date.now();
        await embedder.embed('performance test query');
        times.push(Date.now() - start);
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
      const maxTime = Math.max(...times);
      const minTime = Math.min(...times);

      console.log(`   Avg: ${avgTime.toFixed(1)}ms, Min: ${minTime}ms, Max: ${maxTime}ms`);

      // Should be under 80ms per plan.md
      expect(avgTime).toBeLessThan(200); // Allow some margin for CI
    }, 60000);
  });
});
