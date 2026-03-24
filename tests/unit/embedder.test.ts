// Mock @xenova/transformers before importing the embedder
jest.mock('@xenova/transformers', () => ({
  env: {},
  AutoTokenizer: {
    from_pretrained: jest.fn().mockResolvedValue(
      // Return a mock tokenizer function that has properties
      Object.assign(
        jest.fn().mockResolvedValue({
          input_ids: { data: new BigInt64Array([101n, 2023n, 102n]) },
          attention_mask: { data: new BigInt64Array([1n, 1n, 1n]) }
        }),
        {
          // Add any properties that might be accessed
          pad_token_id: 0n,
          vocab_size: 250002
        }
      )
    )
  }
}));

// Mock onnxruntime-node
jest.mock('onnxruntime-node', () => ({
  InferenceSession: {
    create: jest.fn().mockResolvedValue({
      run: jest.fn().mockResolvedValue({
        // Mock output: [dense, sparse] - matching gpahal model output format
        output0: { data: new Float32Array(new Array(1024).fill(0.1)) },
        output1: { data: new Float32Array([0.5, 0.3, 0.2]) }
      })
    })
  },
  Tensor: jest.fn().mockImplementation((type, data, dims) => ({
    type, data, dims
  }))
}));

import { BgeM3Embedder } from '../../src/embedder';

describe('BgeM3Embedder', () => {
  let embedder: BgeM3Embedder;
  const MODEL_PATH = './onnx/model.onnx';

  beforeEach(() => {
    jest.clearAllMocks();
    embedder = new BgeM3Embedder(MODEL_PATH);
  });

  describe('interface contract', () => {
    it('should create embedder instance', () => {
      expect(embedder).toBeInstanceOf(BgeM3Embedder);
    });

    it('should accept custom model path', () => {
      const customEmbedder = new BgeM3Embedder('./custom/model.onnx');
      expect(customEmbedder).toBeInstanceOf(BgeM3Embedder);
    });
  });

  describe('init', () => {
    it('should initialize without error', async () => {
      await expect(embedder.init()).resolves.not.toThrow();
    });

    it('should be idempotent', async () => {
      await embedder.init();
      await embedder.init(); // Second call should not throw
      await expect(embedder.init()).resolves.not.toThrow();
    });
  });

  describe('embed', () => {
    beforeEach(async () => {
      await embedder.init();
    });

    it('should throw error if not initialized', async () => {
      const newEmbedder = new BgeM3Embedder(MODEL_PATH);
      await expect(newEmbedder.embed('test')).rejects.toThrow('not initialized');
    });

    it('should return embedding result', async () => {
      const result = await embedder.embed('测试文本');

      expect(result).toHaveProperty('dense');
      expect(result).toHaveProperty('sparse');
    });

    it('should return dense vector with 1024 dimensions', async () => {
      const result = await embedder.embed('测试文本');

      expect(result.dense).toHaveLength(1024);
      expect(result.dense.every(v => typeof v === 'number')).toBe(true);
    });

    it('should return sparse vector with indices and values', async () => {
      const result = await embedder.embed('测试文本');

      expect(result.sparse).toHaveProperty('indices');
      expect(result.sparse).toHaveProperty('values');
      expect(Array.isArray(result.sparse.indices)).toBe(true);
      expect(Array.isArray(result.sparse.values)).toBe(true);
    });

    it('should have matching indices and values length', async () => {
      const result = await embedder.embed('测试文本');

      expect(result.sparse.indices.length).toBe(result.sparse.values.length);
    });

    it('should filter special tokens from sparse vector', async () => {
      const result = await embedder.embed('test');

      // Should not contain special token IDs: 101 (CLS), 102 (SEP), 0 (PAD), 100 (UNK)
      const specialTokens = [0, 100, 101, 102];
      specialTokens.forEach(tokenId => {
        expect(result.sparse.indices).not.toContain(tokenId);
      });
    });

    it('should have positive sparse values', async () => {
      const result = await embedder.embed('test');

      result.sparse.values.forEach(value => {
        expect(value).toBeGreaterThan(0);
      });
    });

    it('should handle empty string', async () => {
      const result = await embedder.embed('');

      expect(result.dense).toHaveLength(1024);
    });

    it('should handle long text', async () => {
      const longText = 'a'.repeat(10000);
      const result = await embedder.embed(longText);

      expect(result.dense).toHaveLength(1024);
    });

    it('should handle special characters', async () => {
      const result = await embedder.embed('特殊字符：!@#$%^&*()_+ 中文 English 123');

      expect(result.dense).toHaveLength(1024);
    });

    it('should handle unicode emojis', async () => {
      const result = await embedder.embed('🎉 庆祝 🚀 火箭');

      expect(result.dense).toHaveLength(1024);
    });
  });
});
