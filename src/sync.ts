import simpleGit, { SimpleGit } from 'simple-git';
import { QdrantClient } from '@qdrant/js-client-rest';
import { BgeM3Embedder } from './embedder';
import dotenv from 'dotenv';

dotenv.config();

const qdrantUrl = process.env.QDRANT_URL || 'http://localhost:7333';
const gitPath = process.env.GIT_PATH || '/path/to/your/git/repo';
const repoName = process.env.REPO_NAME || 'YourRepoName';
const BATCH_SIZE = 50;

interface GitCommit {
  hash: string;
  message: string;
  author_name: string;
  date: string;
  files?: string[];
}

async function getLatestCommitDate(qdrant: QdrantClient): Promise<Date | null> {
  try {
    const result = await qdrant.scroll('git_commits_v2', {
      limit: 1,
      with_payload: true,
      order_by: {
        key: 'date',
        direction: 'desc'
      }
    });

    if (result.points.length > 0) {
      const payload = result.points[0].payload as any;
      if (payload?.date) {
        return new Date(payload.date);
      }
    }
  } catch (e) {
    console.log('获取最新提交时间失败:', e);
  }
  return null;
}

async function getExistingCommitHashes(qdrant: QdrantClient): Promise<Set<string>> {
  const hashes = new Set<string>();
  let offset: string | undefined;

  while (true) {
    const result = await qdrant.scroll('git_commits_v2', {
      limit: 1000,
      offset: offset,
      with_payload: true
    });

    for (const point of result.points) {
      const payload = point.payload as any;
      if (payload?.commitHash) {
        hashes.add(payload.commitHash);
      }
    }

    offset = result.next_page_offset as string | undefined;
    if (!offset) break;
  }

  return hashes;
}

function parseFiles(commitData: any): string[] {
  if (!commitData.diff) return [];
  const files: string[] = [];
  for (const d of commitData.diff) {
    if (d.file) files.push(d.file);
  }
  return files;
}

function buildCommitText(commitData: any, branches: string[]): string {
  const parts: string[] = [];

  if (commitData.message) {
    parts.push(commitData.message);
  }

  if (commitData.author_name) {
    parts.push(`by ${commitData.author_name}`);
  }

  const files = parseFiles(commitData);
  if (files.length > 0) {
    parts.push(`files: ${files.join(', ')}`);
  }

  return parts.join(' | ');
}

export async function incrementalSync() {
  console.log('🔄 开始增量同步...');
  console.log('📂 Git 仓库:', gitPath);

  const git: SimpleGit = simpleGit(gitPath);
  const qdrant = new QdrantClient({ url: qdrantUrl, checkCompatibility: false });
  const embedder = new BgeM3Embedder();

  await embedder.init();

  const existingHashes = await getExistingCommitHashes(qdrant);
  console.log(`📊 数据库已有 ${existingHashes.size} 条 commit`);

  const latestDate = await getLatestCommitDate(qdrant);
  let sinceDate = latestDate ? latestDate.toISOString() : '1 year ago';
  console.log(`📅 获取 ${sinceDate} 之后的 commit...`);

  const log = await git.log({
    '--all': null,
    '--since': sinceDate,
    '--name-status': null
  });

  console.log(`📊 待处理 ${log.all.length} 条 commit`);

  if (log.all.length === 0) {
    console.log('✅ 没有新 commit 需要同步');
    return;
  }

  const newCommits = log.all.filter(c => !existingHashes.has(c.hash));

  if (newCommits.length === 0) {
    console.log('✅ 所有 commit 已存在，无需同步');
    return;
  }

  console.log(`🆕 发现 ${newCommits.length} 条新 commit`);

  let batch: any[] = [];
  let count = 0;

  for (const commit of newCommits) {
    const branches: string[] = [];
    const text = buildCommitText(commit, branches);
    const { dense } = await embedder.embed(text);

    batch.push({
      id: parseInt(commit.hash.substring(0, 8), 16),
      vector: { dense },
      payload: {
        author: commit.author_name,
        date: commit.date,
        branches,
        message: commit.message,
        files: parseFiles(commit),
        repo: repoName,
        commitHash: commit.hash
      }
    });

    if (batch.length >= BATCH_SIZE) {
      try {
        await qdrant.upsert('git_commits_v2', { points: batch });
        count += batch.length;
        console.log(`📝 已同步 ${count}/${newCommits.length} 条...`);
      } catch (e: any) {
        console.error('Upsert 错误:', e.message);
      }
      batch = [];
    }
  }

  if (batch.length > 0) {
    try {
      await qdrant.upsert('git_commits_v2', { points: batch });
      count += batch.length;
    } catch (e: any) {
      console.error('Upsert 错误:', e.message);
    }
  }

  console.log(`\n✅ 增量同步完成！共同步 ${count} 条新 commit`);
}

if (require.main === module) {
  incrementalSync().catch(console.error);
}