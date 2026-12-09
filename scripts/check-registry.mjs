#!/usr/bin/env node
/**
 * check-registry.mjs —— registry/index.json 的 CI 校验（PRD §4.4 质量筛选机制）
 *
 * 检查：JSON 合法、必填字段、name 唯一且符合规范、repo 格式、category 在白名单、
 *       updatedAt 日期格式、official 条目的 path 必须存在于仓库中。
 * 任何错误 → exit 1，GitHub Actions 上表现为 PR 检查失败。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexFile = path.join(root, 'registry', 'index.json');

const REQUIRED = ['name', 'description', 'category', 'template', 'repo', 'author', 'triggers', 'tags'];
const NAME_RE = /^[a-z][a-z0-9-]*$/;
const REPO_RE = /^[\w.-]+\/[\w.-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TEMPLATES = ['basic', 'mcp-server'];

const errors = [];
let data;

// 1. JSON 合法性
try {
  data = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
} catch (err) {
  console.error(`✖ index.json 不是合法 JSON: ${err.message}`);
  process.exit(1);
}

if (!Array.isArray(data.skills) || data.skills.length === 0) {
  console.error('✖ skills 数组缺失或为空');
  process.exit(1);
}

// 2. 分类白名单
for (const c of data.categories || []) {
  if (!/^[\w-]+$/.test(c)) errors.push(`分类名不合规: ${c}`);
}

// 3. 逐条检查
const names = new Set();
for (const s of data.skills) {
  const tag = `[${s.name || '未命名'}]`;

  for (const f of REQUIRED) {
    const v = s[f];
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) {
      errors.push(`${tag} 字段缺失: ${f}`);
    }
  }
  if (s.name && !NAME_RE.test(s.name)) errors.push(`${tag} name 不符合 lowercase-hyphen 规范`);
  if (s.name && names.has(s.name)) errors.push(`${tag} name 重复: ${s.name}`);
  if (s.name) names.add(s.name);
  if (s.repo && !REPO_RE.test(s.repo)) errors.push(`${tag} repo 格式应为 owner/name`);
  if (s.template && !TEMPLATES.includes(s.template)) errors.push(`${tag} template 必须是 ${TEMPLATES.join('|')}`);
  if (s.category && !(data.categories || []).includes(s.category)) {
    errors.push(`${tag} category "${s.category}" 不在 categories 白名单中`);
  }
  if (s.updatedAt && !DATE_RE.test(s.updatedAt)) errors.push(`${tag} updatedAt 应为 YYYY-MM-DD`);
  if (s.triggers && !Array.isArray(s.triggers)) errors.push(`${tag} triggers 必须是数组`);
  if (s.tags && !Array.isArray(s.tags)) errors.push(`${tag} tags 必须是数组`);

  // official 条目的 path 必须真实存在且有 SKILL.md
  if (s.official && s.path) {
    const skillMd = path.join(root, s.path, 'SKILL.md');
    if (!fs.existsSync(skillMd)) errors.push(`${tag} official 条目的 ${s.path}/SKILL.md 不存在`);
  }
}

if (errors.length) {
  console.error(`❌ registry 校验失败，${errors.length} 个错误:`);
  for (const e of errors) console.error(`  ✖ ${e}`);
  process.exit(1);
}

console.log(`✅ registry 校验通过: ${data.skills.length} 个 Skill 条目，全部合规`);
