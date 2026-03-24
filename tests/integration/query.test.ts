// Mock dependencies
jest.mock('@xenova/transformers', () => ({
  env: {},
  AutoTokenizer: {
    from_pretrained: jest.fn().mockResolvedValue(
      Object.assign(
        jest.fn().mockResolvedValue({
          input_ids: { data: new BigInt64Array([101n, 2023n, 102n]) },
          attention_mask: { data: new BigInt64Array([1n, 1n, 1n]) }
        }),
        { pad_token_id: 0n, vocab_size: 250002 }
      )
    )
  }
}));

jest.mock('onnxruntime-node', () => ({
  InferenceSession: {
    create: jest.fn().mockResolvedValue({
      run: jest.fn().mockResolvedValue({
        output0: { data: new Float32Array(new Array(1024).fill(0.1)) },
        output1: { data: new Float32Array([0.5, 0.3, 0.2]) }
      })
    })
  },
  Tensor: jest.fn().mockImplementation((type, data, dims) => ({ type, data, dims }))
}));

jest.mock('@qdrant/js-client-rest');

import { QdrantClient } from '@qdrant/js-client-rest';
import { search, createApp } from '../../src/query';
import request from 'supertest';
import express from 'express';

const QdrantClientMock = QdrantClient as jest.MockedClass<typeof QdrantClient>;

describe('Query', () => {
  let mockQdrant: any;

  const mockResults = [
    {
      id: 'abc123',
      score: 0.95,
      payload: {
        message: '修复登录bug',
        author: '张三',
        date: '2024-01-15',
        branches: ['main', 'feature/login']
      }
    },
    {
      id: 'def456',
      score: 0.85,
      payload: {
        message: '添加登录页面',
        author: '李四',
        date: '2024-01-10',
        branches: ['main']
      }
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();

    mockQdrant = {
      query: jest.fn().mockResolvedValue({ points: mockResults })
    };
    QdrantClientMock.mockImplementation(() => mockQdrant);
  });

  describe('search function', () => {
    it('should return search results', async () => {
      const results = await search('登录模块', 10, mockQdrant);

      expect(results).toHaveLength(2);
      expect(results[0].payload.message).toBe('修复登录bug');
    });

    it('should use dense vector for search', async () => {
      await search('登录模块', 10, mockQdrant);

      expect(mockQdrant.query).toHaveBeenCalledWith(
        'git_commits_v2',
        expect.objectContaining({
          using: 'dense',
          with_payload: true
        })
      );
    });

    it('should respect limit parameter', async () => {
      await search('登录模块', 5, mockQdrant);

      expect(mockQdrant.query).toHaveBeenCalledWith(
        'git_commits_v2',
        expect.objectContaining({ limit: 5 })
      );
    });

    it('should default to limit of 10', async () => {
      await search('登录模块', undefined, mockQdrant);

      expect(mockQdrant.query).toHaveBeenCalledWith(
        'git_commits_v2',
        expect.objectContaining({ limit: 10 })
      );
    });

    it('should handle empty results', async () => {
      mockQdrant.query.mockResolvedValue({ points: [] });

      const results = await search('不存在的内容', 10, mockQdrant);

      expect(results).toEqual([]);
    });

    it('should handle Qdrant errors', async () => {
      mockQdrant.query.mockRejectedValue(new Error('Qdrant error'));

      await expect(search('测试', 10, mockQdrant)).rejects.toThrow('Qdrant error');
    });
  });

  describe('Web API', () => {
    let app: express.Application;

    beforeEach(() => {
      app = createApp(mockQdrant);
    });

    it('GET /search?q=xxx should return results', async () => {
      const response = await request(app)
        .get('/search?q=' + encodeURIComponent('登录'))
        .expect(200);

      expect(response.body).toBeInstanceOf(Array);
      expect(response.body).toHaveLength(2);
      expect(response.body[0]).toHaveProperty('hash');
      expect(response.body[0]).toHaveProperty('message');
      expect(response.body[0]).toHaveProperty('author');
      expect(response.body[0]).toHaveProperty('date');
      expect(response.body[0]).toHaveProperty('branches');
    });

    it('should return 400 when no query provided', async () => {
      await request(app)
        .get('/search')
        .expect(400)
        .expect((res) => {
          expect(res.body.error).toBeDefined();
        });
    });

    it('should handle special characters in query', async () => {
      await request(app)
        .get('/search?q=' + encodeURIComponent('登录!@#$%'))
        .expect(200);
    });

    it('should handle long queries', async () => {
      const longQuery = 'a'.repeat(1000);
      await request(app)
        .get(`/search?q=${longQuery}`)
        .expect(200);
    });

    it('should handle unicode queries', async () => {
      await request(app)
        .get('/search?q=' + encodeURIComponent('🎉 庆祝 🚀'))
        .expect(200);
    });
  });

  describe('search result format', () => {
    it('should format results correctly', async () => {
      const results = await search('登录', 10, mockQdrant);

      const first = results[0];
      expect(first).toHaveProperty('id');
      expect(first).toHaveProperty('score');
      expect(first).toHaveProperty('payload');
      expect(first.payload).toHaveProperty('message');
      expect(first.payload).toHaveProperty('author');
      expect(first.payload).toHaveProperty('date');
      expect(first.payload).toHaveProperty('branches');
    });

    it('should have score between 0 and 1', async () => {
      const results = await search('登录', 10, mockQdrant);

      results.forEach((result: any) => {
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(1);
      });
    });
  });
});
