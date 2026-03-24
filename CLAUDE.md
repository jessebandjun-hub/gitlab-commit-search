# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**commit-search** is a Git commit vectorization and natural language search system. It ingests commits from all branches (last 2 years), generates dense + sparse vector embeddings using BGE-M3, and stores them in Qdrant for semantic search.

## Tech Stack

- **Runtime**: Node.js + TypeScript (ts-node for dev)
- **Vector DB**: Qdrant (via Docker)
- **Embeddings**: BGE-M3 ONNX int8 model (~600MB)
- **Git Operations**: simple-git
- **Web API**: Express

## Setup Commands

```bash
# Install dependencies
npm install

# Download ONNX model (required)
# From https://huggingface.co/gpahal/bge-m3-onnx-int8
# Download model.onnx + model.onnx_data (Git LFS) → place in ./onnx/

# Start Qdrant vector database
docker compose up -d
```

## Development Commands

```bash
# Ingest all commits from last 2 years into Qdrant
npm run ingest

# Query via CLI
npm run query "your search query"

# Start web API server
npm start
# Then: curl http://localhost:3000/search?q=your+query
```

## Architecture

### Core Components

**src/embedder.ts** - BgeM3Embedder class
- Loads ONNX model from `./onnx/model.onnx`
- Generates 1024-dim dense vectors + sparse vectors
- Tokenizer: `BAAI/bge-m3` from HuggingFace
- Filters special tokens (CLS=101, SEP=102, PAD=0, UNK=100) from sparse output

**src/ingest.ts** - Data ingestion pipeline
- Scans `git log --all --since='2 years ago'` with `--name-status`
- For each commit: gets containing branches, builds text representation, embeds, upserts to Qdrant
- Collection: `git_commits_v2` with hybrid vectors (dense + sparse)
- Upsert uses commit hash as point ID (idempotent - safe to re-run)

**src/query.ts** - Search interface
- CLI mode: `ts-node src/query.ts "search text"`
- Web mode: Express server on port 3000, endpoint `/search?q=...`
- Uses dense vector for query (sparse can be added)

**src/utils.ts** - Helpers
- `buildCommitText()`: Formats commit + branches + files into embeddable text
- `parseFiles()`: Extracts file changes from commit data

### Data Model (Qdrant Payload)

```typescript
{
  author: string,      // commit author name
  date: string,        // commit date
  branches: string[],  // branches containing this commit
  message: string,     // full commit message
  files: [{path, status}], // changed files with status
  repo: 'commit-search'
}
```

### Vector Configuration

- **Dense**: 1024 dimensions, Cosine distance
- **Sparse**: Variable dimensions (token-based)

## Common Tasks

**Run incremental ingestion** (only new commits):
```bash
npm run ingest
```

**Test query locally**:
```bash
npm run query "who modified the login module"
```

**Filter by author in query**:
Modify `src/query.ts` search function:
```typescript
filter: {
  must: [{ key: 'author', match: { value: 'author-name' } }]
}
```

## Environment

Required environment variables in `.env`:
```
QDRANT_URL=http://localhost:6333
```

## Dependencies

Key production dependencies:
- `onnxruntime-node` - ONNX model inference
- `@xenova/transformers` - Tokenizer
- `@qdrant/js-client-rest` - Vector DB client
- `simple-git` - Git operations
- `express` - Web server

## Notes

- Model loading takes time on first init; embedder reuses session across queries
- Ingestion is idempotent (uses commit hash as point ID)
- Memory usage: < 900MB total
- Query latency: < 80ms typical
