# TDD 开发计划 - commit-search

## 测试策略

**测试框架**: Jest + ts-jest（与现有 TypeScript 项目集成）

**测试分层**:
```
├── tests/
│   ├── unit/              # 单元测试（纯函数、独立类）
│   │   ├── embedder.test.ts
│   │   ├── utils.test.ts
│   │   └── git-parser.test.ts
│   ├── integration/       # 集成测试（模块协作）
│   │   ├── ingest.test.ts
│   │   └── query.test.ts
│   └── e2e/               # 端到端测试（完整流程）
│       └── search-flow.test.ts
```

**TDD 循环**:
1. 🔴 写测试（预期失败）
2. 🟢 写最小实现让测试通过
3. 🔵 重构代码
4. 重复

---

## Phase 0: 测试基础设施 (15 分钟)

### 任务 0.1: 安装测试依赖
```bash
npm install --save-dev jest @types/jest ts-jest
```

### 任务 0.2: 配置 Jest
创建 `jest.config.js`:
- 使用 ts-jest 处理 TypeScript
- 测试目录: `tests/`
- 支持 coverage 报告

### 任务 0.3: 添加测试脚本
```json
{
  "test": "jest",
  "test:watch": "jest --watch",
  "test:coverage": "jest --coverage"
}
```

### 任务 0.4: 创建测试目录结构
```
tests/
├── unit/
├── integration/
├── e2e/
└── fixtures/          # 测试数据
    ├── commits.ts     # 模拟 commit 数据
    └── vectors.ts     # 模拟 embedding 结果
```

**验收**: `npm test` 能运行（即使暂无测试）

---

## Phase 1: Utils 模块 TDD (20 分钟)

### 测试 1.1: buildCommitText
**测试文件**: `tests/unit/utils.test.ts`

```typescript
// 🔴 先写测试（预期失败）
describe('buildCommitText', () => {
  it('should format commit with all fields', () => {
    const commit = {
      hash: 'abc123',
      author_name: '张三',
      date: '2024-01-15',
      message: '修复登录bug\n\n详细描述'
    };
    const branches = ['main', 'feature/login'];

    const result = buildCommitText(commit, branches);

    expect(result).toContain('Commit: abc123');
    expect(result).toContain('作者: 张三');
    expect(result).toContain('分支: main, feature/login');
    expect(result).toContain('标题: 修复登录bug');
  });

  it('should format files list', () => {
    const commit = {
      hash: 'def456',
      files: [
        { path: 'src/auth.ts', status: 'M' },
        { path: 'src/login.ts', status: 'A' }
      ]
    };

    const result = buildCommitText(commit, []);

    expect(result).toContain('src/auth.ts (M)');
    expect(result).toContain('src/login.ts (A)');
  });

  it('should show "无文件变更" when no files', () => {
    const commit = { hash: 'ghi789' };

    const result = buildCommitText(commit, []);

    expect(result).toContain('无文件变更');
  });
});
```

**实现**: `src/utils.ts` - 让测试通过的最小代码

### 测试 1.2: parseFiles
```typescript
describe('parseFiles', () => {
  it('should parse files from commit', () => {
    const commit = {
      files: [
        { path: 'a.ts', status: 'M' },
        { path: 'b.ts', status: 'D' }
      ]
    };

    const result = parseFiles(commit);

    expect(result).toEqual([
      { path: 'a.ts', status: 'M' },
      { path: 'b.ts', status: 'D' }
    ]);
  });

  it('should return empty array when no files', () => {
    const result = parseFiles({});
    expect(result).toEqual([]);
  });
});
```

**验收**: `npm test -- utils` 全部通过

---

## Phase 2: Embedder 模块 TDD (30 分钟)

### 设计 Mock 策略
由于 ONNX 模型加载耗时，使用 mock：

**Mock 实现**:
```typescript
// tests/mocks/embedder.mock.ts
export class MockBgeM3Embedder {
  async init() { /* noop */ }

  async embed(text: string) {
    // 返回固定向量用于测试
    return {
      dense: new Array(1024).fill(0.1),
      sparse: { indices: [1, 2, 3], values: [0.5, 0.3, 0.2] }
    };
  }
}
```

### 测试 2.1: Embedder 接口契约
```typescript
// tests/unit/embedder.test.ts
describe('BgeM3Embedder', () => {
  let embedder: BgeM3Embedder;

  beforeEach(() => {
    embedder = new BgeM3Embedder();
  });

  it('should init without error', async () => {
    await expect(embedder.init()).resolves.not.toThrow();
  });

  it('should return dense vector with 1024 dimensions', async () => {
    await embedder.init();
    const result = await embedder.embed('测试文本');

    expect(result.dense).toHaveLength(1024);
    expect(result.dense.every(v => typeof v === 'number')).toBe(true);
  });

  it('should return sparse vector with indices and values', async () => {
    await embedder.init();
    const result = await embedder.embed('测试文本');

    expect(result.sparse).toHaveProperty('indices');
    expect(result.sparse).toHaveProperty('values');
    expect(result.sparse.indices.length).toBe(result.sparse.values.length);
  });

  it('should filter special tokens from sparse', async () => {
    // 测试特殊 token 过滤逻辑
    // CLS=101, SEP=102, PAD=0, UNK=100 不应出现在结果中
  });
});
```

**实现**: `src/embedder.ts` - 先 mock，后接入真实 ONNX

---

## Phase 3: Ingest 模块 TDD (40 分钟)

### 测试 3.1: Git 数据获取
```typescript
// tests/unit/git-parser.test.ts
describe('Git log parsing', () => {
  it('should parse git log format', () => {
    const rawLog = 'abc123|张三|zhangsan@test.com|2024-01-15|修复bug|详情';

    const result = parseGitLog(rawLog);

    expect(result.hash).toBe('abc123');
    expect(result.author_name).toBe('张三');
    expect(result.message).toBe('修复bug\n详情');
  });
});
```

### 测试 3.2: Qdrant Upsert
```typescript
// tests/integration/ingest.test.ts
describe('Ingest flow', () => {
  let mockQdrant: MockQdrantClient;
  let mockEmbedder: MockBgeM3Embedder;

  beforeEach(() => {
    mockQdrant = new MockQdrantClient();
    mockEmbedder = new MockBgeM3Embedder();
  });

  it('should create collection if not exists', async () => {
    // 验证 createCollection 被调用
  });

  it('should skip existing collection', async () => {
    // 验证错误处理
  });

  it('should upsert commits with correct payload', async () => {
    const commit = createMockCommit();

    await ingestCommit(commit, mockQdrant, mockEmbedder);

    expect(mockQdrant.upsert).toHaveBeenCalledWith(
      'git_commits_v2',
      expect.objectContaining({
        points: expect.arrayContaining([
          expect.objectContaining({
            id: commit.hash,
            payload: expect.objectContaining({
              author: commit.author_name,
              message: commit.message
            })
          })
        ])
      })
    );
  });

  it('should handle branches information', async () => {
    // 验证 branches 被正确获取和存储
  });
});
```

**实现**: `src/ingest.ts` - 逐步让集成测试通过

---

## Phase 4: Query 模块 TDD (30 分钟)

### 测试 4.1: Search 函数
```typescript
// tests/integration/query.test.ts
describe('Search', () => {
  let mockQdrant: MockQdrantClient;
  let mockEmbedder: MockBgeM3Embedder;

  beforeEach(() => {
    mockQdrant = new MockQdrantClient();
    mockEmbedder = new MockBgeM3Embedder();

    // 预设搜索结果
    mockQdrant.setMockResults([
      { id: 'abc123', score: 0.95, payload: { message: '修复登录' } },
      { id: 'def456', score: 0.85, payload: { message: '添加登录' } }
    ]);
  });

  it('should return search results', async () => {
    const results = await search('登录模块', 10, mockQdrant, mockEmbedder);

    expect(results).toHaveLength(2);
    expect(results[0].payload.message).toBe('修复登录');
  });

  it('should use dense vector for query', async () => {
    await search('测试', 10, mockQdrant, mockEmbedder);

    expect(mockQdrant.query).toHaveBeenCalledWith(
      'git_commits_v2',
      expect.objectContaining({ using: 'dense' })
    );
  });
});
```

### 测试 4.2: Web API
```typescript
// tests/integration/api.test.ts
describe('Web API', () => {
  let app: Express;

  beforeEach(() => {
    app = createApp();
  });

  it('GET /search?q=xxx should return results', async () => {
    const response = await request(app)
      .get('/search?q=登录')
      .expect(200);

    expect(response.body).toBeInstanceOf(Array);
    expect(response.body[0]).toHaveProperty('hash');
    expect(response.body[0]).toHaveProperty('message');
  });

  it('should return 400 when no query', async () => {
    await request(app).get('/search').expect(400);
  });
});
```

---

## Phase 5: E2E 测试 (20 分钟)

```typescript
// tests/e2e/search-flow.test.ts
describe('Full search flow', () => {
  it('should ingest and search commits end-to-end', async () => {
    // 1. 摄取测试 commits
    // 2. 等待索引
    // 3. 执行搜索
    // 4. 验证结果相关性
  });
});
```

---

## 开发顺序

按此顺序执行 TDD:

```
1. tests/unit/utils.test.ts → src/utils.ts
2. tests/unit/embedder.test.ts → src/embedder.ts (mock 版)
3. tests/integration/ingest.test.ts → src/ingest.ts
4. tests/integration/query.test.ts → src/query.ts
5. tests/e2e/search-flow.test.ts → 集成验证
6. 接入真实 ONNX 模型 → 更新 embedder 实现
```

---

## 验收标准

- [ ] `npm test` 所有测试通过
- [ ] Coverage > 80%
- [ ] `npm test:watch` 开发模式正常工作
- [ ] 每个 commit 都有对应测试

---

## 命令速查

```bash
# 运行所有测试
npm test

# 运行特定测试文件
npm test -- utils

# 监听模式（开发用）
npm run test:watch

# 生成覆盖率报告
npm run test:coverage
```
