// Mock commit data for tests
export const mockCommit = {
  hash: 'abc123def456',
  author_name: '张三',
  author_email: 'zhangsan@example.com',
  date: '2024-01-15T10:30:00+08:00',
  message: '修复登录bug\n\n详细描述：修复了用户无法登录的问题',
  files: [
    { path: 'src/auth/login.ts', status: 'M' },
    { path: 'src/auth/types.ts', status: 'M' }
  ]
};

export const mockCommitNoFiles = {
  hash: 'def789ghi012',
  author_name: '李四',
  author_email: 'lisi@example.com',
  date: '2024-01-14T15:20:00+08:00',
  message: '更新文档'
};

export const mockBranches = ['main', 'feature/login-fix'];
