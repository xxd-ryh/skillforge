#!/usr/bin/env node
/**
 * code-reviewer — MCP Server
 * 对代码变更进行安全性、性能、可读性三维审查（纯启发式规则，无外部 API 依赖）
 *
 * 运行: npm install && node server.js
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const SKILL_NAME = 'code-reviewer';

// ── 规则库：每条 { 维度, 级别, 正则, 说明 } ──────────────────
const RULES = [
  // 安全
  { dim: '安全', level: '错误', re: /\beval\s*\(/, msg: '使用 eval 动态执行代码，存在注入风险' },
  { dim: '安全', level: '错误', re: /new\s+Function\s*\(/, msg: '通过 Function 构造器动态执行代码，等价于 eval' },
  { dim: '安全', level: '错误', re: /child_process[\s\S]{0,80}\bexec\s*\(/, msg: 'child_process.exec 拼接命令，建议改用 execFile + 参数数组' },
  { dim: '安全', level: '错误', re: /(api[_-]?key|secret|token|password)\s*[:=]\s*['"][^'"]{8,}['"]/i, msg: '疑似硬编码密钥，应移入环境变量' },
  { dim: '安全', level: '警告', re: /(SELECT|INSERT|UPDATE|DELETE)[^;]*(\+\s*|`)\s*\$\{/i, msg: '疑似 SQL 字符串拼接，存在注入风险，请改用参数化查询' },
  { dim: '安全', level: '警告', re: /http:\/\/(?!localhost|127\.0\.0\.1)/, msg: '明文 HTTP 请求（非 localhost），建议使用 HTTPS' },
  { dim: '安全', level: '警告', re: /dangerouslySetInnerHTML|innerHTML\s*=/, msg: '直接插入 HTML，存在 XSS 风险，确认内容已消毒' },
  // 性能
  { dim: '性能', level: '警告', re: /for\s*\([^)]*\)\s*\{[^}]*await\s/i, msg: '循环内 await 串行执行，可考虑 Promise.all 并发' },
  { dim: '性能', level: '警告', re: /JSON\.parse\(JSON\.stringify\(/, msg: '深拷贝用了 JSON 序列化，大对象场景建议 structuredClone' },
  { dim: '性能', level: '警告', re: /\.forEach\s*\(\s*async/i, msg: 'forEach + async 不会等待完成，语义错误且无法并发控制' },
  { dim: '性能', level: '提示', re: /document\.(querySelector|getElementById)/, msg: '检测到 DOM 查询，若在循环/高频回调中注意缓存结果' },
  // 可读性
  { dim: '可读性', level: '警告', re: /\bvar\s+\w+/, msg: '使用了 var，建议改为 const/let' },
  { dim: '可读性', level: '提示', re: /console\.log\(/, msg: '残留 console.log，提交前确认是否应移除' },
  { dim: '可读性', level: '提示', re: /catch\s*\(\s*\w*\s*\)\s*\{\s*\}/, msg: '空 catch 块吞掉异常，至少记录日志' },
];

const MAGIC_NUMBER = /(?<![\w$.])(\d{3,})(?![\w.])/g;

function review(code) {
  const lines = code.split('\n');
  const findings = [];

  for (const rule of RULES) {
    if (rule.re.test(code)) {
      const lineNo = lines.findIndex((l) => rule.re.test(l));
      findings.push(`- **[${rule.level}] ${rule.dim}**（第 ${lineNo + 1} 行附近）：${rule.msg}`);
    }
  }

  // 超长函数（按 function 关键字粗略切分统计行数）
  const fnMatches = [...code.matchAll(/function\s+\w+[^{]*\{[\s\S]*?\n\}/g)];
  for (const m of fnMatches) {
    const len = m[0].split('\n').length;
    if (len > 50) {
      const name = m[0].match(/function\s+(\w+)/)?.[1] || 'anonymous';
      findings.push(`- **[提示] 可读性**：函数 ${name} 约 ${len} 行，建议拆分`);
    }
  }

  // 魔法数字
  const magics = new Set();
  for (const m of code.matchAll(MAGIC_NUMBER)) {
    if (!/^((19|20)\d{2}|127|8080|443)$/.test(m[1])) magics.add(m[1]);
  }
  if (magics.size > 3) {
    findings.push(`- **[提示] 可读性**：发现多个魔法数字（${[...magics].slice(0, 5).join(', ')}…），建议提取为具名常量`);
  }

  if (findings.length === 0) {
    return `## 审查结果\n\n✅ 未命中已知风险规则（${RULES.length} 条启发式规则 + 超长函数 + 魔法数字检查）。\n\n注意：这是静态启发式审查，不替代人工 review 与专业工具（ESLint / CodeQL）。`;
  }

  const errors = findings.filter((f) => f.includes('[错误]')).length;
  const warns = findings.filter((f) => f.includes('[警告]')).length;
  const tips = findings.length - errors - warns;

  return [
    '## 审查结果',
    '',
    `**${errors} 个错误 · ${warns} 个警告 · ${tips} 个提示**`,
    '',
    ...findings,
    '',
    '---',
    `*code-reviewer 启发式审查 v1.0 · 规则非穷尽，请结合人工 review*`,
  ].join('\n');
}

const server = new McpServer({ name: SKILL_NAME, version: '1.0.0' });

server.tool(
  SKILL_NAME,
  '对代码变更进行安全性、性能、可读性三维审查，返回分级发现清单',
  {
    code: z.string().describe('待审查的源代码（可以是完整文件或 diff）'),
    language: z.string().optional().describe('语言标识（提示用，规则主要覆盖 JS/TS 风格代码）'),
  },
  async ({ code }) => ({
    content: [{ type: 'text', text: review(code) }],
  })
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[${SKILL_NAME}] MCP Server 已启动 (stdio)`);
