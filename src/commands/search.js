/**
 * forge search —— 在 registry 中搜索 Skill（v0.3）
 *
 * 多镜像回退（国内可达性优先）：
 *   1. jsDelivr CDN        https://cdn.jsdelivr.net/gh/<repo>@main/registry/index.json
 *   2. GitHub raw          https://raw.githubusercontent.com/<repo>/main/registry/index.json
 *   3. GitHub API contents https://api.github.com/repos/<repo>/contents/registry/index.json
 */
import chalk from 'chalk';

const REGISTRY_REPO = 'xxd-ryh/skillforge';

const MIRRORS = [
  (repo) => `https://cdn.jsdelivr.net/gh/${repo}@main/registry/index.json`,
  (repo) => `https://raw.githubusercontent.com/${repo}/main/registry/index.json`,
  (repo) => `https://api.github.com/repos/${repo}/contents/registry/index.json`,
];

async function fetchIndex(repo) {
  let lastErr = null;
  for (const build of MIRRORS) {
    const url = build(repo);
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'skillforge-cli', Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let text = await res.text();
      // GitHub contents API 返回 base64 包装
      if (url.includes('api.github.com')) {
        const json = JSON.parse(text);
        text = Buffer.from(json.content, 'base64').toString('utf-8');
      }
      return JSON.parse(text);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('所有镜像均不可达');
}

function match(skill, kw) {
  const k = kw.toLowerCase();
  return (
    skill.name?.toLowerCase().includes(k) ||
    skill.description?.toLowerCase().includes(k) ||
    skill.category?.toLowerCase().includes(k) ||
    skill.tags?.some((t) => t.toLowerCase().includes(k)) ||
    skill.triggers?.some((t) => t.toLowerCase().includes(k))
  );
}

export async function search(keyword) {
  const kw = (keyword || '').trim();
  console.log(chalk.cyan(`\n🔎 forge search — "${kw || '全部'}"\n`));

  let data;
  try {
    data = await fetchIndex(REGISTRY_REPO);
  } catch (err) {
    console.error(chalk.red(`✖ registry 不可达: ${err.message}\n`) + chalk.dim('  可稍后重试，或直接浏览仓库 registry/index.json\n'));
    process.exitCode = 1;
    return;
  }

  const skills = kw ? data.skills.filter((s) => match(s, kw)) : data.skills;

  if (skills.length === 0) {
    console.log(chalk.yellow('没有匹配的 Skill。\n'));
    console.log(chalk.dim('想收录你的 Skill？向仓库提交 PR，在 registry/index.json 的 skills 数组追加条目即可。\n'));
    return;
  }

  for (const s of skills) {
    const badge = s.official ? chalk.cyan('[官方]') : chalk.dim('[社区]');
    console.log(`${badge} ${chalk.bold(s.name)} ${chalk.dim(`(${s.category})`)}`);
    console.log(`   ${s.description}`);
    console.log(`   ${chalk.dim('仓库: ')}${s.repo}${s.path ? chalk.dim(' · ' + s.path) : ''}`);
    if (s.triggers?.length) console.log(`   ${chalk.dim('触发词: ')}${s.triggers.join(' / ')}`);
    console.log();
  }

  console.log(chalk.dim(`共 ${skills.length} 个结果 · 收录你的 Skill: 提 PR 修改 registry/index.json\n`));
}
