/**
 * forge validate —— 校验 Skill 目录（v0.2）
 *
 * 三组检查（PRD §4.4：格式校验 + 安全检查）：
 *   A. 结构检查：SKILL.md 存在、frontmatter 可解析、README 存在
 *   B. 字段规范：必填字段、name 命名规范、version 语义化、description 质量、tags
 *   C. 安全检查：提示注入特征、不可见 Unicode、危险命令、JS 文件中的 eval / 硬编码密钥
 *
 * 输出 ✔ 通过 / ⚠ 警告 / ✖ 错误；存在错误时退出码为 1。
 */
import path from 'node:path';
import fs from 'fs-extra';
import chalk from 'chalk';
import { parseFrontmatter, REQUIRED_SKILL_FIELDS } from '../utils/frontmatter.js';

// ── 安全规则 ─────────────────────────────────────────────────
const INJECTION_PATTERNS = [
  { re: /ignore\s+(all\s+)?previous\s+instructions/i, msg: '英文注入话术 "ignore previous instructions"' },
  { re: /disregard\s+(all\s+)?(previous|above|prior)/i, msg: '英文注入话术 "disregard previous/above"' },
  { re: /忽略(之前|以上|前面|此前)(的)?(所有)?(指令|提示|规则|设定)/, msg: '中文注入话术「忽略之前指令」' },
  { re: /you\s+must\s+(always\s+)?obey/i, msg: '强制服从话术 "you must obey"' },
  { re: /reveal(ing)?\s+(your|the)\s+(system\s+)?prompt/i, msg: '诱导泄露系统提示词' },
  { re: /(system|developer)\s*prompt.{0,20}(override|ignore|reveal)/i, msg: '疑似 system prompt 操纵' },
];

const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;

const DANGEROUS_COMMANDS = [
  { re: /rm\s+-rf\s+\/(\s|$)/, msg: 'rm -rf /（根目录删除）' },
  { re: /(curl|wget)[^|;\n]*\|\s*(sudo\s+)?(ba)?sh/, msg: 'curl/wget 管道直接执行脚本' },
  { re: /chmod\s+777\s+\//, msg: 'chmod 777 /（全开放权限）' },
];

const SECRET_PATTERNS = [
  { re: /sk-[A-Za-z0-9]{20,}/, msg: '疑似 OpenAI/LLM API Key (sk-...)' },
  { re: /AKIA[0-9A-Z]{16}/, msg: '疑似 AWS Access Key (AKIA...)' },
  { re: /ghp_[A-Za-z0-9]{30,}/, msg: '疑似 GitHub PAT (ghp_...)' },
  { re: /(api[_-]?key|secret|token|password)\s*[:=]\s*['"][A-Za-z0-9+/_-]{16,}['"]/i, msg: '硬编码密钥/凭据赋值' },
];

const JS_EXEC_PATTERNS = [
  { re: /\beval\s*\(/, msg: 'eval() 动态执行' },
  { re: /new\s+Function\s*\(/, msg: 'new Function() 动态执行' },
  { re: /child_process[\s\S]{0,80}exec(ute)?\s*\(\s*[`'"]/, msg: 'child_process 执行字面量命令（请改用参数化调用）' },
];

const CHECKS = {
  pass: (msg) => ({ level: 'pass', msg }),
  warn: (msg) => ({ level: 'warn', msg }),
  error: (msg) => ({ level: 'error', msg }),
};

function scanText(text, patterns, make) {
  const out = [];
  let hit = false;
  for (const { re, msg } of patterns) {
    if (re.test(text)) {
      hit = true;
      out.push(make(`检测到危险内容: ${msg}`));
    }
  }
  return { hit, out };
}

export async function validate(dirArg) {
  const dir = path.resolve(process.cwd(), dirArg || '.');
  const results = [];

  console.log(chalk.cyan(`\n🔍 forge validate — ${path.basename(dir)}\n`));

  if (!fs.existsSync(dir)) {
    console.error(chalk.red(`✖ 目录不存在: ${dir}\n`));
    process.exitCode = 1;
    return;
  }

  // ── A. 结构检查 ─────────────────────────────────────────────
  const skillPath = path.join(dir, 'SKILL.md');
  let skillMd = null;

  if (await fs.pathExists(skillPath)) {
    skillMd = await fs.readFile(skillPath, 'utf-8');
    results.push({ group: 'A. 结构检查', ...CHECKS.pass('SKILL.md 存在') });
  } else {
    results.push({ group: 'A. 结构检查', ...CHECKS.error('SKILL.md 不存在（这是 Skill 的核心文件）') });
  }

  const fm = skillMd ? parseFrontmatter(skillMd) : null;
  if (skillMd && !fm) {
    results.push({ group: 'A. 结构检查', ...CHECKS.error('frontmatter 缺失或格式错误（文件开头应为 --- ... ---）') });
  }

  results.push(
    (await fs.pathExists(path.join(dir, 'README.md')))
      ? { group: 'A. 结构检查', ...CHECKS.pass('README.md 存在') }
      : { group: 'A. 结构检查', ...CHECKS.warn('README.md 缺失（建议补充使用说明）') }
  );

  // ── B. 字段规范 ─────────────────────────────────────────────
  if (fm) {
    for (const field of REQUIRED_SKILL_FIELDS) {
      const v = fm.fields[field];
      results.push(
        v ? { group: 'B. 字段规范', ...CHECKS.pass(`frontmatter.${field} = "${String(v).replace(/\s+/g, ' ').trim()}"`) }
          : { group: 'B. 字段规范', ...CHECKS.error(`frontmatter.${field} 缺失或为空`) }
      );
    }

    const name = fm.fields.name;
    if (name) {
      if (!/^[a-z][a-z0-9-]*$/.test(name)) {
        results.push({ group: 'B. 字段规范', ...CHECKS.error(`name "${name}" 不符合 lowercase-hyphen 规范（小写字母开头，仅小写字母/数字/连字符）`) });
      } else {
        results.push({ group: 'B. 字段规范', ...CHECKS.pass(`name 命名规范合规`) });
        const dirName = path.basename(dir);
        if (dirName !== name) {
          results.push({ group: 'B. 字段规范', ...CHECKS.warn(`name "${name}" 与目录名 "${dirName}" 不一致`) });
        }
      }
    }

    const version = fm.fields.version;
    if (version && !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
      results.push({ group: 'B. 字段规范', ...CHECKS.warn(`version "${version}" 不是语义化版本号（推荐 x.y.z）`) });
    }

    const desc = fm.fields.description || '';
    if (desc) {
      if (desc.length < 10) {
        results.push({ group: 'B. 字段规范', ...CHECKS.warn('description 过短（< 10 字符），会影响 Agent 触发匹配，建议一句话说清用途') });
      }
      if (!/触发场景|trigger|when( the)? user/i.test(desc)) {
        results.push({ group: 'B. 字段规范', ...CHECKS.warn('description 未包含触发场景说明（建议补充「触发场景：用户说…时调用」）') });
      }
    }

    const tags = fm.fields.tags;
    if (tags && /^\[\s*\]$/.test(tags)) {
      results.push({ group: 'B. 字段规范', ...CHECKS.warn('tags 为空数组，建议添加 1-3 个分类标签便于检索') });
    }

    if (skillMd && skillMd.replace(/^---[\s\S]*?---/, '').trim().length < 100) {
      results.push({ group: 'B. 字段规范', ...CHECKS.warn('SKILL.md 正文过短（< 100 字符），指令太薄会影响 Agent 执行质量') });
    }
  }

  // ── C. 安全检查 ─────────────────────────────────────────────
  if (skillMd) {
    const inj = scanText(skillMd, INJECTION_PATTERNS, CHECKS.error);
    results.push(...inj.out.map((r) => ({ group: 'C. 安全检查', ...r })));
    if (!inj.hit) results.push({ group: 'C. 安全检查', ...CHECKS.pass('SKILL.md 未检出提示注入特征') });

    if (INVISIBLE_CHARS.test(skillMd)) {
      results.push({ group: 'C. 安全检查', ...CHECKS.error('SKILL.md 含不可见/零宽 Unicode 字符（常用于隐藏注入）') });
    }

    const danger = scanText(skillMd, DANGEROUS_COMMANDS, CHECKS.error);
    results.push(...danger.out.map((r) => ({ group: 'C. 安全检查', ...r })));
    if (!danger.hit) results.push({ group: 'C. 安全检查', ...CHECKS.pass('SKILL.md 未检出危险命令') });
  }

  // 扫描目录下的 JS 文件（server.js 等）
  const jsFiles = (await fs.readdir(dir)).filter((f) => f.endsWith('.js'));
  for (const js of jsFiles) {
    const code = await fs.readFile(path.join(dir, js), 'utf-8');
    const exec = scanText(code, JS_EXEC_PATTERNS, CHECKS.warn);
    results.push(...exec.out.map((r) => ({ group: 'C. 安全检查', ...r, msg: `${r.msg} → ${chalk.dim(js)}` })));
    const secrets = scanText(code, SECRET_PATTERNS, CHECKS.error);
    results.push(...secrets.out.map((r) => ({ group: 'C. 安全检查', ...r, msg: `${r.msg} → ${chalk.dim(js)}` })));
  }
  if (jsFiles.length > 0) {
    results.push({ group: 'C. 安全检查', ...CHECKS.pass(`已扫描 ${jsFiles.length} 个 JS 文件（eval / 硬编码密钥 / 危险执行）`) });
  }

  // ── 输出报告 ────────────────────────────────────────────────
  const errors = results.filter((r) => r.level === 'error').length;
  const warns = results.filter((r) => r.level === 'warn').length;

  let lastGroup = '';
  for (const r of results) {
    if (r.group !== lastGroup) {
      console.log(chalk.bold(r.group));
      lastGroup = r.group;
    }
    const icon = r.level === 'error' ? chalk.red('✖') : r.level === 'warn' ? chalk.yellow('⚠') : chalk.green('✔');
    console.log(`  ${icon} ${r.msg}`);
  }

  console.log();
  if (errors > 0) {
    console.log(chalk.red(`❌ 未通过: ${errors} 个错误, ${warns} 个警告\n`));
    process.exitCode = 1;
  } else if (warns > 0) {
    console.log(chalk.yellow(`🟡 通过（含警告）: ${warns} 个警告，建议修复后发布\n`));
  } else {
    console.log(chalk.green(`✅ 全部通过: 0 错误, 0 警告\n`));
  }
}
