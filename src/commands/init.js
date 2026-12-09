/**
 * forge init —— 交互式生成 Skill 项目骨架
 *
 * 完整流程（对应 PRD §4.1）：
 *   1. 名称规范化与合法性校验（Skill 名必须符合 lowercase-hyphen 规范）
 *   2. --template / --description 参数可直接跳过交互（便于 CI 与演示）
 *   3. 交互式选择模板类型 + 输入一句话描述
 *   4. 目标目录已存在 → 明确报错，不覆盖
 *   5. 渲染 EJS 模板并写出（去掉 .ejs 后缀）
 *   6. checkDeps 校验生成物 frontmatter 合规性
 *   7. 输出成功横幅 + 按模板定制的「下一步」指引
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import fs from 'fs-extra';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { copyTemplate } from '../utils/copyTemplate.js';
import { checkDeps } from '../utils/checkDeps.js';

const TEMPLATES = [
  { name: '基础 Skill (SKILL.md only)', value: 'basic' },
  { name: 'MCP Server (完整服务)', value: 'mcp-server' },
];

const TEMPLATE_VALUES = TEMPLATES.map((t) => t.value);

/** 从 git 全局配置探测作者名，探测不到返回 null（模板回退占位符） */
function detectAuthor() {
  try {
    const name = execSync('git config user.name', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    return name || null;
  } catch {
    return null;
  }
}

/** 将用户输入规范化为 lowercase-hyphen 名称 */
function normalizeName(raw) {
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** 打印 SkillForge 横幅 */
function printBanner() {
  console.log(chalk.cyan('\n⚒️  SkillForge init\n'));
}

export async function init(rawName, options = {}) {
  printBanner();

  try {
    // ── Step 1. 名称规范化 + 校验 ──────────────────────────────
    const name = normalizeName(rawName);

    if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) {
      console.error(
        chalk.red(`✖ 无效的 Skill 名称: "${rawName}"\n`) +
          chalk.dim(`  要求：小写字母开头，仅含小写字母 / 数字 / 连字符，如 ${chalk.cyan('my-code-reviewer')}\n`)
      );
      process.exitCode = 1;
      return;
    }
    if (name !== String(rawName).trim()) {
      console.log(chalk.yellow(`ℹ 名称已自动规范化为: ${chalk.cyan(name)}\n`));
    }

    // ── Step 2. 解析模板类型（参数优先，否则交互） ──────────────
    let template = options.template;
    if (template && !TEMPLATE_VALUES.includes(template)) {
      console.error(
        chalk.red(`✖ 未知模板: "${template}"\n`) +
          chalk.dim(`  可选值: ${TEMPLATE_VALUES.join(' | ')}\n`)
      );
      process.exitCode = 1;
      return;
    }

    // ── Step 3. 解析描述 + 交互问答 ─────────────────────────────
    let description = options.description;
    const needPrompt = !template || !description;

    if (needPrompt) {
      const questions = [];
      if (!template) {
        questions.push({
          type: 'list',
          name: 'template',
          message: '选择模板类型:',
          choices: TEMPLATES,
        });
      }
      if (!description) {
        questions.push({
          type: 'input',
          name: 'description',
          message: '一句话描述这个 Skill 做什么:',
          validate: (v) =>
            v.trim().length > 0 ? true : chalk.red('描述不能为空，至少写一句话'),
        });
      }
      const answers = await inquirer.prompt(questions);
      template = template || answers.template;
      description = (description || answers.description || '').trim();
    }

    // 非 TTY（如脚本/管道调用）下 inquirer 可能返回空描述，明确取消而非生成空壳
    if (!description) {
      console.log(chalk.yellow('\n⚠️ 未输入描述，已取消，未创建任何文件。\n'));
      return;
    }

    // ── Step 4. 目标目录检查：已存在则报错，绝不覆盖 ────────────
    const targetDir = path.resolve(process.cwd(), name);
    if (fs.existsSync(targetDir)) {
      console.error(
        chalk.red(`✖ 目录已存在，为避免覆盖已中止: ${chalk.cyan(targetDir)}\n`) +
          chalk.dim(`  换个名字，或先删除/移走该目录后重试。\n`)
      );
      process.exitCode = 1;
      return;
    }

    // ── Step 5. 渲染模板并写出 ─────────────────────────────────
    const templateDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../../templates',
      template
    );

    if (!(await fs.pathExists(templateDir))) {
      console.error(chalk.red(`✖ 内置模板缺失: ${template}\n`) + chalk.dim('  请确认 skillforge 安装完整。\n'));
      process.exitCode = 1;
      return;
    }

    await fs.ensureDir(targetDir);
    const variables = {
      skillName: name,
      description,
      date: new Date().toISOString().split('T')[0],
      author: detectAuthor() || 'your-github-username',
    };

    const files = await copyTemplate({ templateDir, targetDir, variables });

    // ── Step 6. 生成物合规校验 ─────────────────────────────────
    const check = checkDeps(targetDir);

    // ── Step 7. 成功横幅 + 下一步指引 ──────────────────────────
    console.log(chalk.green(`\n✅ ${name} 创建成功！\n`));
    console.log(chalk.bold('📁 已生成:'));
    for (const f of files) console.log(`   ${chalk.dim(name + '/')}${f}`);
    console.log();

    console.log(chalk.bold('🔍 格式校验:'));
    for (const r of check.results) {
      console.log(`   ${r.ok ? chalk.green('✔') : chalk.red('✖')} ${chalk.dim(r.field)} ${r.ok ? '' : chalk.red('缺失')}`);
    }
    if (!check.pass) {
      console.log(chalk.yellow('\n⚠️  部分字段缺失，请检查生成的 SKILL.md frontmatter。\n'));
    }

    const nextSteps =
      template === 'basic'
        ? [`cd ${name}`, `cat SKILL.md`, chalk.dim('# 生成的目录可直接放入 Claude Code 的 .claude/skills/ 或 Cursor 的 .cursor/skills/')]
        : [`cd ${name}`, 'npm install', 'node server.js'];
    console.log(chalk.bold('🚀 下一步:'));
    for (const s of nextSteps) console.log(`   ${chalk.cyan(s)}`);
    console.log();
  } catch (err) {
    if (err && (err.name === 'ExitPromptError' || /User force closed/.test(err.message || ''))) {
      console.log(chalk.yellow('\n⚠️ 已取消，未创建任何文件。\n'));
      return;
    }
    console.error(chalk.red(`\n✖ 创建失败: ${err.message}\n`));
    process.exitCode = 1;
  }
}
