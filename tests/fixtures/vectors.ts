// Mock embedding vectors for tests
export const mockDenseVector = new Array(1024).fill(0.1).map((_, i) => (i % 100) / 100);

export const mockSparseVector = {
  indices: [101, 234, 567, 890],
  values: [0.5, 0.3, 0.2, 0.15]
};

export const mockEmbeddingResult = {
  dense: mockDenseVector,
  sparse: mockSparseVector
};
