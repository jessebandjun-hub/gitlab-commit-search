# commit-search 实施计划

## 目标
按 plan.md 实现基础版本，完成 Git commit 向量化搜索系统。

---

## Phase 1: 项目初始化 (预计 10 分钟)

### 1.1 创建项目结构
```
commit-search/
├── package.json
├── tsconfig.json
├── docker-compose.yml
├── .env
├── .gitignore
└── src/
    ├── embedder.ts
    ├── utils.ts
    ├── ingest.ts
    └── query.ts
```

### 1.2 创建配置文件
- [ ] package.json - 项目依赖和脚本
- [ ] tsconfig.json - TypeScript 配置
- [ ] docker-compose.yml - Qdrant 服务
- [ ] .env - 环境变量
- [ ] .gitignore - 忽略 onnx/、node_modules/、qdrant_data/

### 1.3 安装依赖
```bash
npm install
```

**产出物**: 可编译的 TypeScript 项目结构

---

## Phase 2: 核心模块开发 (预计 30 分钟)

### 2.1 Embedder 模块 (src/embedder.ts)
- [ ] 实现 BgeM3Embedder 类
- [ ] 加载 ONNX 模型
- [ ] 实现 embed() 方法（dense + sparse）
- [ ] 实现 processSparse() 过滤特殊 token

**关键验证点**:
- 模型能正常加载
- embed() 返回 {dense: number[], sparse: SparseVector}

### 2.2 工具函数 (src/utils.ts)
- [ ] buildCommitText() - 格式化 commit 信息
- [ ] parseFiles() - 解析文件变更列表

**关键验证点**:
- 文本格式包含 commit hash、author、date、branches、message、files

### 2.3 数据摄取 (src/ingest.ts)
- [ ] 连接 Qdrant
- [ ] 创建 collection（hybrid vectors）
- [ ] 扫描 git log (--all, --since='2 years ago')
- [ ] 遍历 commits，生成 embedding，upsert 到 Qdrant
- [ ] 处理分支信息（git branch --contains）

**关键验证点**:
- collection 创建成功
- commits 被正确索引
- 使用 commit hash 作为 id（支持重复运行）

### 2.4 查询模块 (src/query.ts)
- [ ] 实现 search() 函数
- [ ] CLI 模式：读取 process.argv 参数查询
- [ ] Web 模式：Express + /search 端点

**关键验证点**:
- CLI 能返回搜索结果
- Web 服务在 3000 端口运行

**产出物**: 完整的 TypeScript 源码

---

## Phase 3: 模型与依赖准备 (预计 15 分钟)

### 3.1 下载 ONNX 模型
从 https://huggingface.co/gpahal/bge-m3-onnx-int8 下载:
- [ ] model.onnx
- [ ] model.onnx_data

放置到 `./onnx/` 目录

### 3.2 启动 Qdrant
```bash
docker compose up -d
```

验证: `curl http://localhost:6333` 返回 200

**产出物**: 运行中的 Qdrant + 可用的 ONNX 模型

---

## Phase 4: 集成测试与验证 (预计 20 分钟)

### 4.1 首次数据摄取
```bash
npm run ingest
```

**预期输出**:
- 模型加载成功提示
- Collection 创建/已存在提示
- 处理进度（每 50 条显示）
- 最终完成统计

### 4.2 CLI 查询测试
```bash
npm run query "登录模块"
npm run query "修改了数据库配置"
```

**预期输出**:
- 返回相关 commits 列表
- 显示 message、author、date、branches、hash

### 4.3 Web API 测试
```bash
npm start
```

浏览器访问:
- http://localhost:3000/search?q=登录模块

**预期输出**:
- JSON 格式的搜索结果

### 4.4 增量更新测试
再次运行:
```bash
npm run ingest
```

**预期输出**:
- 显示 "collection 已存在"
- 快速完成（无新 commits 或仅处理新增）

**产出物**: 功能完整的系统

---

## Phase 5: 文档与清理 (预计 10 分钟)

- [ ] 更新 README.md（使用说明）
- [ ] 确认 .gitignore 正确配置
- [ ] 测试整体流程一遍

---

## 风险与应对

| 风险 | 可能性 | 应对措施 |
|------|--------|----------|
| ONNX 模型下载失败 | 中 | 使用 HuggingFace CLI 或 mirror |
| Qdrant 启动失败 | 低 | 检查 Docker 状态，确认端口 6333 未被占用 |
| 内存不足（<900MB） | 低 | 关闭其他应用，或使用更小模型 |
| Git 操作权限问题 | 低 | 确保在 git 仓库根目录运行 |

---

## 验收标准

- [ ] `npm run ingest` 能成功索引所有 commits
- [ ] `npm run query "xxx"` 返回相关结果
- [ ] Web API 正常响应
- [ ] 重复运行 ingest 不会重复添加数据
- [ ] 内存占用 < 900MB
- [ ] 单次查询 < 80ms

---

## 下一步（可选）

基础版本完成后，可考虑：
1. 增量优化（只处理新 commits）
2. Web UI 美化
3. 添加过滤功能（按时间、作者、路径）
4. 支持多个仓库
