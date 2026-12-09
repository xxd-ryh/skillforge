#!/usr/bin/env node
/**
 * SkillForge CLI 入口
 *
 * 注意：inquirer@9 / chalk@5 为 ESM-only 包，因此本项目使用 ESM
 * （package.json 中 "type": "module"），而非 PRD 参考代码里的 require()。
 */
import { Command } from 'commander';
import chalk from 'chalk';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { init } from '../src/commands/init.js';
import { validate } from '../src/commands/validate.js';
import { search } from '../src/commands/search.js';

const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf-8')
);

const program = new Command();

program
  .name('forge')
  .description('SkillForge —— 一条命令，生成你的第一个 AI Agent Skill')
  .version(pkg.version, '-v, --version', '输出版本号')
  .helpOption('-h, --help', '输出帮助信息');

program
  .command('init <name>')
  .description('交互式生成 Skill 项目骨架（30 秒拿到可运行的 Skill）')
  .option(
    '-t, --template <template>',
    '直接指定模板类型（basic | mcp-server），跳过交互选择'
  )
  .option('-d, --description <desc>', '直接指定一句话描述，跳过交互输入')
  .action(init);

program
  .command('validate [dir]')
  .description('校验 Skill 目录：SKILL.md 字段完整性 + 格式规范 + 安全检查')
  .action(validate);

program
  .command('search [keyword]')
  .description('在 registry 中按名称/描述/触发词/标签搜索 Skill')
  .action(search);

// 未知命令兜底
program.on('command:*', ([cmd]) => {
  console.error(chalk.red(`\n✖ 未知命令: ${cmd}\n`));
  console.log(chalk.dim(`运行 ${chalk.cyan('forge --help')} 查看可用命令。\n`));
  process.exitCode = 1;
});

// 不带任何参数时，展示引导信息（在 parse 前拦截，避免 commander 以非零码退出）
if (process.argv.length <= 2) {
  console.log(chalk.cyan('\n⚒️  SkillForge v0.1.0 — 一条命令，生成你的第一个 AI Agent Skill\n'));
  console.log(`  ${chalk.cyan('forge init <skill-name>')}   ${chalk.dim('生成一个 Skill 项目')}`);
  console.log(`  ${chalk.cyan('forge init <skill-name> -t mcp-server')}   ${chalk.dim('生成 MCP Server 骨架')}`);
  console.log(`  ${chalk.cyan('forge --help')}              ${chalk.dim('查看全部命令')}\n`);
  process.exit(0);
}

program.parse(process.argv);
