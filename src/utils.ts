export interface Commit {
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

export interface ParsedFile {
  path: string;
  status: string;
}

export function buildCommitText(commit: Commit, branches: string[]): string {
  const filesStr = commit.files?.map((f) =>
    `${f.path} (${f.status})`
  ).join('\n') || '无文件变更';

  const title = commit.message.split('\n')[0];

  return `Commit: ${commit.hash}
作者: ${commit.author_name}
日期: ${commit.date}
分支: ${branches.join(', ')}
标题: ${title}
变更文件:
${filesStr}`;
}

export function parseFiles(commit: Commit | { files?: null | Array<{ path: string; status: string }> }): ParsedFile[] {
  if (!commit.files) {
    return [];
  }
  return commit.files.map((f) => ({
    path: f.path,
    status: f.status
  }));
}
