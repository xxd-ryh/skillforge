#!/usr/bin/env node
/**
 * publish-api.mjs —— 通过 GitHub REST API 创建仓库并推送提交
 *
 * 背景：本机到 github.com（git 协议）被网络阻断，但 api.github.com 可达，
 * 因此用 Git Data API（blob → tree → commit → ref）完成推送。
 *
 * 用法（token 不要写进任何文件）：
 *   GH_TOKEN=github_pat_xxx node scripts/publish-api.mjs [--repo owner/name] [--private] [--dry-run]
 *
 * 推送后请到 GitHub → Settings → Developer settings 撤销该 token。
 */
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://api.github.com';

// ── 参数 ─────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const optVal = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const token = process.env.GH_TOKEN;
const dryRun = flag('--dry-run');
const repoArg = optVal('--repo');
const isPrivate = flag('--private');

if (!token && !dryRun) {
  console.error('✖ 缺少 token：请以 GH_TOKEN=xxx node scripts/publish-api.mjs 方式运行');
  process.exit(1);
}

// ── 读取 git 追踪的文件列表与提交信息 ────────────────────────
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (cmd) => execSync(`git ${cmd}`, { cwd: repoRoot, encoding: 'utf-8' }).trim();

const owner = repoArg ? repoArg.split('/')[0] : git('config user.name');
const repoName = repoArg ? repoArg.split('/')[1] : 'skillforge';
const commitMsg = git('log -1 --pretty=%B');
const files = git('ls-files').split('\n').filter(Boolean);
const headSha = git('rev-parse HEAD');

console.log(`仓库: ${owner}/${repoName}`);
console.log(`提交: ${headSha.slice(0, 10)} — ${commitMsg.split('\n')[0]}`);
console.log(`文件: ${files.length} 个`);

if (dryRun) {
  console.log('\n[dry-run] 将推送以上文件列表，未发出任何请求。');
  files.forEach((f) => console.log('  -', f));
  process.exit(0);
}

// ── GitHub API 封装 ─────────────────────────────────────────
async function api(method, urlPath, body, attempt = 1) {
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'skillforge-publish',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    // 瞬时风控/限流（403/429/5xx）：退避后重试，最多 3 次
    if ([403, 429, 500, 502, 503, 504].includes(res.status) && attempt < 3) {
      const waitMs = attempt * 2000;
      console.log(`  ⏳ ${method} ${urlPath} → ${res.status}，${waitMs / 1000}s 后重试 (${attempt + 1}/3)`);
      await new Promise((r) => setTimeout(r, waitMs));
      return api(method, urlPath, body, attempt + 1);
    }
    const err = new Error(`GitHub API ${method} ${urlPath} → ${res.status}: ${data.message || text.slice(0, 200)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const b64 = (str) => Buffer.from(str, 'utf-8').toString('base64');

try {
  // 1. 确认账号 & 创建仓库（已存在则复用）
  const me = await api('GET', '/user');
  const ownerLogin = me.login;
  console.log(`\n认证账号: ${ownerLogin}`);

  let repo;
  try {
    repo = await api('POST', '/user/repos', {
      name: repoName,
      description: '一条命令，生成你的第一个 AI Agent Skill — scaffold CLI for AI agent skills (forge init / forge validate)',
      homepage: '',
      private: isPrivate,
      has_issues: true,
      has_wiki: false,
      auto_init: false,
    });
    console.log(`✅ 仓库已创建: ${repo.html_url}`);
  } catch (err) {
    if (err.status === 422) {
      repo = await api('GET', `/repos/${ownerLogin}/${repoName}`);
      console.log(`ℹ 仓库已存在，复用: ${repo.html_url}`);
    } else {
      throw err;
    }
  }

  // 2. 上传 blob
  // 注意：Git Data API 在空仓库上返回 409，需先用 Contents API 引导出首个提交
  let parent = await api('GET', `/repos/${ownerLogin}/${repoName}/git/ref/heads/main`).catch(() => null);
  if (!parent) {
    await api('PUT', `/repos/${ownerLogin}/${repoName}/contents/README.md`, {
      message: 'chore: bootstrap repository',
      content: b64('SkillForge\n'),
    });
    parent = await api('GET', `/repos/${ownerLogin}/${repoName}/git/ref/heads/main`);
    console.log('ℹ 空仓库已用 Contents API 引导首个提交');
  }

  const treeEntries = [];
  for (const f of files) {
    const content = execSync(`git show HEAD:${f}`, { cwd: repoRoot, maxBuffer: 10 * 1024 * 1024 });
    const blob = await api('POST', `/repos/${ownerLogin}/${repoName}/git/blobs`, {
      content: content.toString('base64'),
      encoding: 'base64',
    });
    treeEntries.push({ path: f, mode: '100644', type: 'blob', sha: blob.sha });
    console.log(`  blob ✔ ${f}`);
  }

  // 3. 创建 tree → commit → ref
  const tree = await api('POST', `/repos/${ownerLogin}/${repoName}/git/trees`, { tree: treeEntries });
  const commit = await api('POST', `/repos/${ownerLogin}/${repoName}/git/commits`, {
    message: commitMsg,
    tree: tree.sha,
    parents: parent ? [parent.object.sha] : [],
  });

  if (parent) {
    await api('PATCH', `/repos/${ownerLogin}/${repoName}/git/refs/heads/main`, { sha: commit.sha, force: true });
  } else {
    await api('POST', `/repos/${ownerLogin}/${repoName}/git/refs`, { ref: 'refs/heads/main', sha: commit.sha });
  }
  console.log(`✅ main 已更新 → ${commit.sha.slice(0, 10)}`);

  // 4. 设置 topics（吃搜索流量）
  await api('PUT', `/repos/${ownerLogin}/${repoName}/topics`, {
    names: ['ai-agent', 'claude-code', 'mcp', 'skill', 'scaffold', 'developer-tools'],
  });
  console.log('✅ topics 已设置: ai-agent, claude-code, mcp, skill, scaffold, developer-tools');

  console.log(`\n🎉 完成！仓库地址: ${repo.html_url}`);
  console.log(`验证命令: npx github:${ownerLogin}/${repoName} init my-first-skill`);
} catch (err) {
  console.error(`\n✖ ${err.message}`);
  process.exit(1);
}
