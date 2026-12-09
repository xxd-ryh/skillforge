#!/usr/bin/env node
/**
 * data-cleaner — MCP Server
 * 清洗 CSV 数据：去空白、去空行、去重复行、规范化格式，输出清洗前后对比报告
 *
 * 运行: npm install && node server.js
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const SKILL_NAME = 'data-cleaner';

// ── 迷你 CSV 解析器（支持引号包裹与转义引号）────────────────
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else cell += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(cell); cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

function toCsv(rows) {
  return rows
    .map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
    .join('\n');
}

const ISO_DATE = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/;
const NUMBERISH = /^-?\d+(\.\d+)?$/;

function cleanCell(cell) {
  const original = cell;
  let c = cell.trim().replace(/\s+/g, ' ');
  if (c === '' || c === '-' || c.toLowerCase() === 'null' || c.toLowerCase() === 'n/a') c = '';
  else if (NUMBERISH.test(c.replace(/,/g, ''))) c = c.replace(/,/g, '');   // "1,234" → 1234
  else if (ISO_DATE.test(c)) c = c.replace(/\//g, '-');                     // 2026/12/9 → 2026-12-9
  return { value: c, changed: c !== original };
}

function clean(csvText) {
  const rows = parseCsv(csvText);
  if (rows.length === 0) throw new Error('输入为空或不是有效的 CSV');

  const [header, ...body] = rows;
  const stats = { rowsIn: body.length, rowsOut: 0, emptyRowsRemoved: 0, dupRowsRemoved: 0, cellsTrimmed: 0, cellsNormalized: 0 };

  // 1. 去空行 + 去空白
  let kept = [];
  for (const r of body) {
    const cleaned = r.map(cleanCell);
    const allEmpty = cleaned.every((c) => c.value === '');
    if (allEmpty) { stats.emptyRowsRemoved++; continue; }
    stats.cellsTrimmed += cleaned.filter((c) => c.changed && c.value !== '' && c.value !== '').length
      + cleaned.filter((c) => c.value !== r[cleaned.indexOf(c)]).length; // 近似统计
    stats.cellsNormalized += cleaned.filter((c) => c.changed).length;
    kept.push(cleaned.map((c) => c.value));
  }

  // 2. 去重复行（保留首次出现）
  const seen = new Set();
  const deduped = [];
  for (const r of kept) {
    const key = r.join('\u0001');
    if (seen.has(key)) { stats.dupRowsRemoved++; continue; }
    seen.add(key);
    deduped.push(r);
  }

  stats.rowsOut = deduped.length;

  const report = [
    '## 清洗报告',
    '',
    `- 输入 ${stats.rowsIn} 行 → 输出 **${stats.rowsOut} 行**（${header.length} 列）`,
    `- 移除空行：${stats.emptyRowsRemoved}`,
    `- 移除重复行：${stats.dupRowsRemoved}`,
    `- 规范化单元格：${stats.cellsNormalized}（去空白 / 千分位 / 日期格式 / null→空）`,
    '',
    '## 清洗结果（CSV）',
    '',
    '```csv',
    toCsv([header, ...deduped]),
    '```',
  ].join('\n');

  return report;
}

const server = new McpServer({ name: SKILL_NAME, version: '1.0.0' });

server.tool(
  SKILL_NAME,
  '清洗 CSV 数据：去空白、去空行、去重复行、规范化（千分位/日期/null），返回清洗报告与结果',
  {
    csv: z.string().describe('原始 CSV 文本（含表头行）'),
  },
  async ({ csv }) => ({
    content: [{ type: 'text', text: clean(csv) }],
  })
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[${SKILL_NAME}] MCP Server 已启动 (stdio)`);
