# Commit Search

基于 Qdrant 向量数据库的 Git Commit 语义搜索系统。

## 技术栈

- **向量模型**: BGE-M3 ONNX (int8 量化)
- **向量数据库**: Qdrant
- **Git 操作**: simple-git
- **运行环境**: Node.js

## 快速开始

### 1. 启动 Qdrant

```bash
docker-compose up -d
```

Qdrant 默认端口: `6333`，本项目配置为 `7333`

### 2. 配置环境变量

```bash
QDRANT_URL=http://localhost:7333
```

### 3. 导入 Git Commits

```bash
npm run ingest -- --git-path "C:\path\to\your\repo" --repo MyRepo
```

参数说明:
- `--git-path`: Git 仓库路径
- `--repo`: 仓库名称（用于区分不同仓库）
- `--since`: 时间范围（默认 1 年）

### 4. 搜索

```bash
npm run query
```

## 项目结构

```
├── src/
│   ├── embedder.ts   # BGE-M3 向量生成
│   ├── ingest.ts      # Git commit 导入
│   ├── query.ts       # 搜索查询
│   └── utils.ts       # 工具函数
├── onnx/
│   └── model_quantized.onnx  # BGE-M3 量化模型
├── models/bge-m3/    # Tokenizer 文件
└── docker-compose.yml
```

## 配置说明

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| QDRANT_URL | http://localhost:7333 | Qdrant 服务地址 |
| BATCH_SIZE | 50 | 批量导入大小 |
| MAX_LENGTH | 512 | 文本编码最大长度 |
| VECTOR_SIZE | 1024 | 向量维度 |

## 依赖版本

- onnxruntime-node: 1.14.0
- @xenova/transformers: 2.17.0
- @qdrant/js-client-rest: 1.12.0
