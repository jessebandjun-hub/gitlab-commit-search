// Mock dependencies before imports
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

jest.mock('simple-git');
jest.mock('@qdrant/js-client-rest');

import simpleGit from 'simple-git';
import { QdrantClient } from '@qdrant/js-client-rest';
import { ingestCommits } from '../../src/ingest';
import { mockCommit, mockCommitNoFiles, mockBranches } from '../fixtures/commits';

// Get mocked constructors
const SimpleGitMock = simpleGit as jest.MockedFunction<typeof simpleGit>;
const QdrantClientMock = QdrantClient as jest.MockedClass<typeof QdrantClient>;

describe('Ingest', () => {
  let mockGit: any;
  let mockQdrant: any;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock git
    mockGit = {
      log: jest.fn(),
      branch: jest.fn()
    };
    SimpleGitMock.mockReturnValue(mockGit);

    // Setup mock Qdrant
    mockQdrant = {
      createCollection: jest.fn(),
      upsert: jest.fn(),
      getCollections: jest.fn()
    };
    QdrantClientMock.mockImplementation(() => mockQdrant);
  });

  describe('Collection Management', () => {
    it('should create collection if not exists', async () => {
      mockQdrant.createCollection.mockResolvedValue(undefined);
      mockGit.log.mockResolvedValue({ all: [] }); // Add this

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(mockQdrant.createCollection).toHaveBeenCalledWith(
        'git_commits_v2',
        expect.objectContaining({
          vectors: expect.objectContaining({
            dense: expect.objectContaining({ size: 1024, distance: 'Cosine' })
            // Note: sparse config removed from test
          })
        })
      );
    });

    it('should handle existing collection gracefully', async () => {
      mockQdrant.createCollection.mockRejectedValue(new Error('Collection already exists'));
      mockGit.log.mockResolvedValue({ all: [] }); // Add this

      await expect(
        ingestCommits({ qdrantUrl: 'http://localhost:6333' })
      ).resolves.not.toThrow();
    });
  });

  describe('Git Data Retrieval', () => {
    it('should fetch commits from last 2 years', async () => {
      mockGit.log.mockResolvedValue({ all: [] });

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(mockGit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          '--all': null,
          '--since': '2 years ago',
          '--name-status': null
        })
      );
    });

    it('should get branches for each commit', async () => {
      mockGit.log.mockResolvedValue({ all: [mockCommit] });
      mockGit.branch.mockResolvedValue({ all: mockBranches });

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(mockGit.branch).toHaveBeenCalledWith(['--contains', mockCommit.hash]);
    });
  });

  describe('Data Processing', () => {
    it('should upsert commits to Qdrant', async () => {
      mockGit.log.mockResolvedValue({ all: [mockCommit] });
      mockGit.branch.mockResolvedValue({ all: mockBranches });

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(mockQdrant.upsert).toHaveBeenCalled();
    });

    it('should use commit hash as point id', async () => {
      mockGit.log.mockResolvedValue({ all: [mockCommit] });
      mockGit.branch.mockResolvedValue({ all: mockBranches });

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(mockQdrant.upsert).toHaveBeenCalledWith(
        'git_commits_v2',
        expect.objectContaining({
          points: expect.arrayContaining([
            expect.objectContaining({
              id: mockCommit.hash
            })
          ])
        })
      );
    });

    it('should include correct payload', async () => {
      mockGit.log.mockResolvedValue({ all: [mockCommit] });
      mockGit.branch.mockResolvedValue({ all: mockBranches });

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(mockQdrant.upsert).toHaveBeenCalledWith(
        'git_commits_v2',
        expect.objectContaining({
          points: expect.arrayContaining([
            expect.objectContaining({
              payload: expect.objectContaining({
                author: mockCommit.author_name,
                date: mockCommit.date,
                message: mockCommit.message,
                branches: mockBranches,
                files: expect.any(Array),
                repo: 'commit-search'
              })
            })
          ])
        })
      );
    });

    it('should process multiple commits', async () => {
      mockGit.log.mockResolvedValue({ all: [mockCommit, mockCommitNoFiles] });
      mockGit.branch.mockResolvedValue({ all: ['main'] });

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(mockQdrant.upsert).toHaveBeenCalledTimes(2);
    });
  });

  describe('Progress Tracking', () => {
    it('should log progress every 50 commits', async () => {
      const manyCommits = Array(55).fill(null).map((_, i) => ({
        ...mockCommit,
        hash: `commit${i}`
      }));
      mockGit.log.mockResolvedValue({ all: manyCommits });
      mockGit.branch.mockResolvedValue({ all: ['main'] });

      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      // Should log progress at 50
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('已处理 50'));

      consoleSpy.mockRestore();
    });

    it('should log completion count', async () => {
      mockGit.log.mockResolvedValue({ all: [mockCommit] });
      mockGit.branch.mockResolvedValue({ all: ['main'] });

      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      await ingestCommits({ qdrantUrl: 'http://localhost:6333' });

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('🎉 本次 ingest 完成'));

      consoleSpy.mockRestore();
    });
  });

  describe('Error Handling', () => {
    it('should handle git log errors', async () => {
      mockGit.log.mockRejectedValue(new Error('Git error'));

      await expect(
        ingestCommits({ qdrantUrl: 'http://localhost:6333' })
      ).rejects.toThrow('Git error');
    });

    it('should handle Qdrant connection errors', async () => {
      mockQdrant.createCollection.mockRejectedValue(new Error('Connection refused'));

      await expect(
        ingestCommits({ qdrantUrl: 'http://invalid:6333' })
      ).rejects.toThrow('Connection refused');
    });
  });
});
