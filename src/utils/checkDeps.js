/**
 * checkDeps —— init 生成后的轻量合规自检
 *
 * 完整校验请用 forge validate（v0.2），本模块只做 SKILL.md 必填字段完整性。
 */
import path from 'node:path';
import fs from 'fs-extra';
import { parseFrontmatter, REQUIRED_SKILL_FIELDS } from './frontmatter.js';

/**
 * 校验目标目录下 SKILL.md 的合规性
 * @returns {{ pass: boolean, results: Array<{field: string, ok: boolean, value?: string}> }}
 */
export function checkDeps(targetDir) {
  const results = [];
  let skillMd;
  try {
    skillMd = fs.readFileSync(path.join(targetDir, 'SKILL.md'), 'utf-8');
  } catch {
    return { pass: false, results: [{ field: 'SKILL.md 存在', ok: false }] };
  }

  const fm = parseFrontmatter(skillMd);
  if (!fm) {
    return { pass: false, results: [{ field: 'frontmatter 格式', ok: false }] };
  }

  for (const field of REQUIRED_SKILL_FIELDS) {
    const value = fm.fields[field];
    results.push({ field, ok: value !== undefined && value !== '', value });
  }

  return { pass: results.every((r) => r.ok), results };
}
