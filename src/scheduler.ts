import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

function getNextMidnight(): Date {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight;
}

function getMsUntilMidnight(): number {
  const now = new Date();
  const midnight = getNextMidnight();
  return midnight.getTime() - now.getTime();
}

async function runSync() {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] 🕛 开始每日同步任务...`);

  try {
    const { stdout, stderr } = await execAsync('npm run sync', {
      cwd: process.cwd(),
      env: { ...process.env }
    });

    if (stdout) console.log(stdout);
    if (stderr) console.error(stderr);

    console.log(`[${timestamp}] ✅ 同步任务完成`);
  } catch (error: any) {
    console.error(`[${timestamp}] ❌ 同步任务失败:`, error.message);
  }
}

async function main() {
  console.log('⏰ Git Commit 每日同步调度器已启动');
  console.log(`   当前时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`   下次执行: ${getNextMidnight().toLocaleString('zh-CN')}`);

  while (true) {
    const msUntilMidnight = getMsUntilMidnight();
    console.log(`\n⏳ 等待 ${Math.round(msUntilMidnight / 1000 / 60)} 分钟直到午夜...`);

    await new Promise(resolve => setTimeout(resolve, msUntilMidnight));

    await runSync();

    console.log(`\n⏰ 下次执行: ${getNextMidnight().toLocaleString('zh-CN')}`);
  }
}

main().catch(console.error);