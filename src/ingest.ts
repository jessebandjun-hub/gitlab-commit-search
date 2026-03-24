import simpleGit from 'simple-git';
import { QdrantClient } from '@qdrant/js-client-rest';
import { BgeM3Embedder } from './embedder';
import { buildCommitText, parseFiles } from './utils';
import dotenv from 'dotenv';

dotenv.config();

export interface IngestOptions {
  qdrantUrl?: string;
  repo?: string;
  gitPath?: string;
}

// Git commit type from simple-git
interface GitCommit {
  hash: string;
  author_name: string;
  author_email?: string;
  date: string;
  message: string;
  files?: Array<{
    path: string;
    status: string;
  }>;
}

export async function ingestCommits(options: IngestOptions = {}): Promise<void> {
  const qdrantUrl = process.env.QDRANT_URL || 'http://localhost:7333';
  const repoName = options.repo || process.env.REPO_NAME || 'commit-search';
  const gitPath = options.gitPath || process.env.GIT_PATH || process.cwd();

  console.log('📍 Qdrant URL:', qdrantUrl);
  console.log('📂 Git 仓库路径:', gitPath);

  const git = simpleGit(gitPath);
  const embedder = new BgeM3Embedder();

  await embedder.init();

  console.log('✅ BGE-M3 int8 加载完成');

  let qdrant = new QdrantClient({ url: qdrantUrl });

  try {
    const testResult = await qdrant.getCollections();
    console.log('✅ Qdrant 连接测试成功:', JSON.stringify(testResult));
  } catch (e) {
    console.error('❌ Qdrant 连接测试失败:', e);
    throw e;
  }
  try {
    await qdrant.deleteCollection('git_commits_v2');
    console.log('✅ 删除旧 collection');
  } catch (e: any) {
    console.log('删除 collection 失败（可能不存在）:', e.message);
  }
  try {
    await qdrant.createCollection('git_commits_v2', {
      vectors: {
        dense: { size: 1024, distance: 'Cosine' }
      }
    });
    console.log('✅ 新建 Qdrant collection');
  } catch (e: any) {
    console.error('创建 collection 失败:', e.message);
    throw e;
  }

  // Get git log
  const log = await git.log({
    '--all': null,
    '--since': '1 year ago',
    '--name-status': null
  });

  let count = 0;
  const BATCH_SIZE = 50;
  let batch: any[] = [];
  let lastLogTime = Date.now();

  console.log('开始处理 commit...');
  const total = log.all.length;
  console.log(`共 ${total} 条 commit 待处理`);

  const processCommit = async (commitData: any): Promise<any> => {
    const branches: string[] = [];
    const text = buildCommitText(commitData, branches);
    const { dense } = await embedder.embed(text);
    return {
      id: parseInt(commitData.hash.substring(0, 8), 16),
      vector: {
        dense: dense
      },
      payload: {
        author: commitData.author_name,
        date: commitData.date,
        branches,
        message: commitData.message,
        files: parseFiles(commitData),
        repo: repoName,
        commitHash: commitData.hash
      }
    };
  };

  for (let i = 0; i < log.all.length; i++) {
    const commitData = log.all[i] as unknown as GitCommit;
    const point = await processCommit(commitData);
    batch.push(point);

    if (batch.length >= BATCH_SIZE) {
      try {
        const qdrantForUpsert = new QdrantClient({ url: qdrantUrl });
        await qdrantForUpsert.upsert('git_commits_v2', { points: batch });
        count += batch.length;
      } catch (e: any) {
        console.error(`Upsert 错误 (已处理 ${count}):`, e.message);
        console.error('Error details:', JSON.stringify(e, null, 2));
      }
      batch = [];
      const now = Date.now();
      if (now - lastLogTime > 5000) {
        console.log(`进度: ${i + 1}/${total} (${Math.round((i + 1) / total * 100)}%)`);
        lastLogTime = now;
      }
    }
  }

  if (batch.length > 0) {
    try {
      const qdrantForUpsert = new QdrantClient({ url: qdrantUrl });
      await qdrantForUpsert.upsert('git_commits_v2', { points: batch });
      count += batch.length;
    } catch (e: any) {
      console.error(`最后的 Upsert 错误:`, e.message);
    }
  }

  console.log(`🎉 本次 ingest 完成，共 ${count} 条 commit`);
}

// CLI entry point
if (require.main === module) {
  const args = process.argv.slice(2);
  const options: IngestOptions = {};

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--git-path' && args[i + 1]) {
      options.gitPath = args[i + 1];
      i++;
    } else if (args[i] === '--repo' && args[i + 1]) {
      options.repo = args[i + 1];
      i++;
    } else if (args[i] === '--qdrant-url' && args[i + 1]) {
      options.qdrantUrl = args[i + 1];
      i++;
    }
  }

  if (args.length === 0) {
    console.log('用法: ts-node src/ingest.ts [--git-path <路径>] [--repo <名称>] [--qdrant-url <url>]');
    console.log('示例: ts-node src/ingest.ts --git-path "C:\\Users\\zhaojunhai\\Documents\\xujun\\DMP-WebFront"');
  }

  ingestCommits(options).catch(console.error);
}
