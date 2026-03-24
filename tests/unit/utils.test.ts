import { buildCommitText, parseFiles } from '../../src/utils';
import { mockCommit, mockCommitNoFiles, mockBranches } from '../fixtures/commits';

describe('buildCommitText', () => {
  it('should format commit with all fields', () => {
    const result = buildCommitText(mockCommit, mockBranches);

    expect(result).toContain('Commit: abc123def456');
    expect(result).toContain('作者: 张三');
    expect(result).toContain('日期: 2024-01-15T10:30:00+08:00');
    expect(result).toContain('分支: main, feature/login-fix');
    expect(result).toContain('标题: 修复登录bug');
  });

  it('should format files list correctly', () => {
    const result = buildCommitText(mockCommit, mockBranches);

    expect(result).toContain('变更文件:');
    expect(result).toContain('src/auth/login.ts (M)');
    expect(result).toContain('src/auth/types.ts (M)');
  });

  it('should show "无文件变更" when no files', () => {
    const result = buildCommitText(mockCommitNoFiles, []);

    expect(result).toContain('无文件变更');
  });

  it('should handle empty branches array', () => {
    const result = buildCommitText(mockCommit, []);

    expect(result).toContain('分支: ');
  });

  it('should take first line of message as title', () => {
    const commitWithMultiLine = {
      ...mockCommit,
      message: '第一行标题\n第二行内容\n第三行'
    };

    const result = buildCommitText(commitWithMultiLine, []);

    expect(result).toContain('标题: 第一行标题');
    expect(result).not.toContain('第二行内容');
  });

  it('should handle single branch', () => {
    const result = buildCommitText(mockCommit, ['main']);

    expect(result).toContain('分支: main');
  });

  // 新增边界测试
  it('should handle commit with single-line message', () => {
    const singleLineCommit = {
      ...mockCommit,
      message: '单行消息'
    };

    const result = buildCommitText(singleLineCommit, []);

    expect(result).toContain('标题: 单行消息');
  });

  it('should handle commit with empty message', () => {
    const emptyMessageCommit = {
      ...mockCommit,
      message: ''
    };

    const result = buildCommitText(emptyMessageCommit, []);

    expect(result).toContain('标题: ');
  });

  it('should handle special characters in file paths', () => {
    const commitWithSpecialPaths = {
      ...mockCommit,
      files: [
        { path: 'src/test-file_1.ts', status: 'M' },
        { path: 'src/文件.ts', status: 'A' }
      ]
    };

    const result = buildCommitText(commitWithSpecialPaths, []);

    expect(result).toContain('src/test-file_1.ts (M)');
    expect(result).toContain('src/文件.ts (A)');
  });
});

describe('parseFiles', () => {
  it('should parse files from commit', () => {
    const result = parseFiles(mockCommit);

    expect(result).toEqual([
      { path: 'src/auth/login.ts', status: 'M' },
      { path: 'src/auth/types.ts', status: 'M' }
    ]);
  });

  it('should return empty array when no files', () => {
    const result = parseFiles(mockCommitNoFiles);

    expect(result).toEqual([]);
  });

  it('should return empty array when files is undefined', () => {
    const result = parseFiles({});

    expect(result).toEqual([]);
  });

  it('should return empty array when files is null', () => {
    const result = parseFiles({ files: null });

    expect(result).toEqual([]);
  });

  it('should handle empty files array', () => {
    const result = parseFiles({ files: [] });

    expect(result).toEqual([]);
  });

  // 新增边界测试
  it('should not modify original file objects', () => {
    const originalFiles = [...mockCommit.files!];
    parseFiles(mockCommit);

    expect(mockCommit.files).toEqual(originalFiles);
  });

  it('should handle files with additional properties', () => {
    const commitWithExtraProps = {
      files: [
        { path: 'test.ts', status: 'M', extra: 'ignored' }
      ]
    };

    const result = parseFiles(commitWithExtraProps);

    expect(result).toEqual([{ path: 'test.ts', status: 'M' }]);
    expect(result[0]).not.toHaveProperty('extra');
  });
});
