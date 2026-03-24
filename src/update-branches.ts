import { exec } from 'child_process';
import { promisify } from 'util';
import { QdrantClient } from '@qdrant/js-client-rest';
import dotenv from 'dotenv';

dotenv.config();

const execAsync = promisify(exec);

const qdrantUrl = process.env.QDRANT_URL || 'http://localhost:7333';
const gitPath = process.env.GIT_PATH || '/path/to/your/git/repo';

async function updateBranchInfo() {
  console.log('🔄 开始更新分支信息...');
  console.log('📂 Git 仓库:', gitPath);

  const qdrant = new QdrantClient({ url: qdrantUrl, checkCompatibility: false });

  console.log('\n🔍 获取所有分支包含的 commit...');

  const gitCmd = `git for-each-ref --format="%(refname:short)" refs/remotes/`;

  const { stdout } = await execAsync(gitCmd, { cwd: gitPath });
  const remoteBranches = stdout.split('\n').filter(b => b && b.trim());

  console.log(`📋 找到 ${remoteBranches.length} 个远程分支`);

  const branchMap = new Map<string, string[]>();

  let processed = 0;
  for (const branch of remoteBranches) {
    try {
      const logCmd = `git log --format="%H" ${branch} --since="1 year ago"`;
      const { stdout: logStdout } = await execAsync(logCmd, { cwd: gitPath });

      const hashes = logStdout.split('\n').filter(h => h.trim());

      for (const hash of hashes) {
        const existing = branchMap.get(hash) || [];
        if (!existing.includes(branch)) {
          existing.push(branch);
          branchMap.set(hash, existing);
        }
      }

      processed++;
      if (processed % 10 === 0) {
        console.log(`📝 已处理 ${processed}/${remoteBranches.length} 分支...`);
      }
    } catch (e) {
      console.error(`处理分支 ${branch} 失败:`, e);
    }
  }

  console.log(`\n📊 已映射 ${branchMap.size} 条 commit 的分支信息`);

  let updateCount = 0;
  let skipCount = 0;
  let offset: string | undefined;

  while (true) {
    const scroll = await qdrant.scroll('git_commits_v2', {
      limit: 100,
      with_payload: true,
      offset: offset
    });

    if (scroll.points.length === 0) break;

    for (const point of scroll.points) {
      const commitHash = point.payload?.commitHash as string;
      const branches = branchMap.get(commitHash);

      if (branches && branches.length > 0) {
        try {
          await qdrant.setPayload('git_commits_v2', {
            points: [point.id],
            payload: {
              branches: branches
            }
          });
          updateCount++;
        } catch (e: any) {
          console.error(`更新失败 ${point.id}:`, e.message);
        }
      } else {
        skipCount++;
      }
    }

    console.log(`📝 已更新 ${updateCount} 条, 跳过 ${skipCount} 条...`);

    offset = scroll.next_page_offset as string | undefined;
    if (!offset) break;
  }

  console.log(`\n✅ 更新完成！`);
  console.log(`   已更新: ${updateCount} 条`);
  console.log(`   跳过（无分支信息）: ${skipCount} 条`);
}

updateBranchInfo().catch(console.error);