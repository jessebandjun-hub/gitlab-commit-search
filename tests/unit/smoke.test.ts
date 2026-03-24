// Smoke test to verify Jest is working
describe('Jest Setup', () => {
  it('should run tests', () => {
    expect(true).toBe(true);
  });

  it('should handle TypeScript', () => {
    const value: number = 42;
    expect(value).toBe(42);
  });

  it('should load fixtures', () => {
    const { mockCommit } = require('../fixtures/commits');
    expect(mockCommit.hash).toBe('abc123def456');
    expect(mockCommit.author_name).toBe('张三');
  });
});
