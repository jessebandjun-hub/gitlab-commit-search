import { QdrantClient } from '@qdrant/js-client-rest';
import { BgeM3Embedder } from './embedder';
import dotenv from 'dotenv';
import express from 'express';
import * as path from 'path';

dotenv.config();

const DEFAULT_QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:7333';
const PORT = process.env.PORT || 3000;

export interface SearchResult {
  id: string;
  score: number;
  payload: {
    message: string;
    author: string;
    date: string;
    branches: string[];
    files?: any[];
    repo?: string;
    commitHash?: string;
  };
}

export interface SearchFilters {
  author?: string;
  branch?: string;
  repo?: string;
  dateFrom?: string;
  dateTo?: string;
}

export type SearchMode = 'semantic' | 'keyword' | 'fuzzy';

export async function search(
  queryText: string,
  limit: number = 10,
  qdrantClient?: QdrantClient,
  mode: SearchMode = 'semantic',
  filters?: SearchFilters
): Promise<SearchResult[]> {
  let queryVector: number[] | undefined;
  let mustConditions: any[] = [];
  let shouldConditions: any[] = [];

  if (mode === 'semantic' && queryText) {
    const embedder = new BgeM3Embedder();
    await embedder.init();
    const { dense } = await embedder.embed(queryText);
    queryVector = dense;
  } else if (mode === 'keyword' && queryText) {
    const keywords = queryText.toLowerCase().split(/\s+/).filter(k => k.length > 0);
    shouldConditions = keywords.map(keyword => ({
      key: 'message',
      match: { text: keyword }
    }));
  } else if (mode === 'fuzzy' && queryText) {
    const keywords = queryText.toLowerCase().split(/\s+/).filter(k => k.length > 0);
    shouldConditions = keywords.map(keyword => ({
      key: 'message',
      match: { text: keyword }
    }));
  }

  if (filters) {
    if (filters.author) {
      mustConditions.push({
        key: 'author',
        match: { text: filters.author }
      });
    }
    if (filters.repo) {
      mustConditions.push({
        key: 'repo',
        match: { text: filters.repo }
      });
    }
    if (filters.dateFrom) {
      mustConditions.push({
        key: 'date',
        range: { gte: filters.dateFrom }
      });
    }
    if (filters.dateTo) {
      mustConditions.push({
        key: 'date',
        range: { lte: filters.dateTo + 'T23:59:59' }
      });
    }
    if (filters.branch) {
      mustConditions.push({
        key: 'branches',
        match: { text: filters.branch }
      });
    }
  }

  const searchQuery: any = {};

  if (queryVector) {
    searchQuery.vector = queryVector;
    searchQuery.using = 'dense';
  } else if (shouldConditions.length > 0) {
    searchQuery.vector = Array(1024).fill(0);
    searchQuery.using = 'dense';
  }

  if (mustConditions.length > 0 || shouldConditions.length > 0) {
    searchQuery.filter = {};
    if (mustConditions.length > 0) {
      searchQuery.filter.must = mustConditions;
    }
    if (shouldConditions.length > 0) {
      searchQuery.filter.should = shouldConditions;
      searchQuery.filter.min_should_match = 1;
    }
  }

  const qdrant = new QdrantClient({ url: DEFAULT_QDRANT_URL });

  const results = await qdrant.query('git_commits_v2', {
    ...searchQuery,
    limit,
    with_payload: true
  });

  return results.points as unknown as SearchResult[];
}

export function createApp(qdrantClient?: QdrantClient): express.Application {
  const app = express();
  app.use(express.json());

  app.use(express.static(path.join(__dirname, '../../public')));

  app.get('/search', async (req, res) => {
    const q = req.query.q as string || '';
    const mode = (req.query.mode as SearchMode) || 'semantic';
    const filtersStr = req.query.filters as string;

    let filters: SearchFilters | undefined;
    if (filtersStr) {
      try {
        filters = JSON.parse(filtersStr);
      } catch (e) {
        return res.status(400).json({ error: '无效的 filters 参数' });
      }
    }

    try {
      const results = await search(q, 10, qdrantClient, mode, filters);
      res.json(results.map(p => ({
        hash: p.payload?.commitHash || p.id,
        message: p.payload.message,
        author: p.payload.author,
        date: p.payload.date,
        branches: p.payload.branches,
        repo: p.payload.repo,
        score: p.score
      })));
    } catch (error: any) {
      console.error('Search error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/filter-options', async (req, res) => {
    try {
      const qdrant = new QdrantClient({ url: DEFAULT_QDRANT_URL });

      const scroll = await qdrant.scroll('git_commits_v2', {
        limit: 1000,
        with_payload: true
      });

      const authors = new Set<string>();
      const repos = new Set<string>();
      const allBranches = new Set<string>();

      for (const point of scroll.points) {
        const payload = point.payload as any;
        if (payload?.author) authors.add(payload.author as string);
        if (payload?.repo) repos.add(payload.repo as string);
        if (payload?.branches) {
          for (const b of payload.branches as string[]) {
            allBranches.add(b);
          }
        }
      }

      res.json({
        authors: Array.from(authors).sort(),
        repos: Array.from(repos).sort(),
        branches: Array.from(allBranches).sort()
      });
    } catch (error: any) {
      console.error('获取筛选选项失败:', error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/config', (req, res) => {
    res.json({
      gitlabUrl: process.env.GITLAB_URL || '',
      gitlabProject: process.env.GITLAB_PROJECT || ''
    });
  });

  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../../public/search.html'));
  });

  return app;
}

// ==================== CLI 模式 ====================
if (require.main === module && !process.argv[2]) {
  const app = createApp();
  app.listen(Number(PORT), () => {
    console.log(`🚀 Web 查询界面已启动: http://localhost:${PORT}`);
    console.log(`   搜索页面: http://localhost:${PORT}/`);
  });
}

// ==================== CLI 搜索模式 ====================
if (require.main === module && process.argv[2]) {
  const args = process.argv.slice(2);
  let query = '';
  let mode: SearchMode = 'semantic';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--query' && args[i + 1]) {
      query = args[i + 1];
      i++;
    } else if (args[i] === '--mode' && args[i + 1]) {
      mode = args[i + 1] as SearchMode;
      i++;
    }
  }

  if (!query) {
    console.error('请提供 --query 参数');
    process.exit(1);
  }

  console.log(`🔍 查询: ${query}`);
  console.log(`📊 模式: ${mode}`);

  search(query, 10, undefined, mode).then(results => {
    console.log(`\n找到 ${results.length} 条结果:\n`);
    results.forEach((p, i) => {
      console.log(`${i + 1}. ${p.payload.message}`);
      console.log(`   作者: ${p.payload.author} | 日期: ${p.payload.date}`);
      console.log(`   分支: ${p.payload.branches?.join(', ') || '无'}`);
      console.log(`   匹配度: ${(p.score * 100).toFixed(1)}%`);
      console.log();
    });
  }).catch(console.error);
}