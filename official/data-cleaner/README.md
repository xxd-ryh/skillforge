# data-cleaner

> 清洗 CSV 数据：去空白、去空行、去重复行、规范化格式，输出清洗报告

SkillForge **官方模板之一**（数据分析品类）。MCP Server 形态，内置迷你 CSV 解析器（支持引号与转义），零外部依赖。

## 清洗规则（确定性变换，不篡改数值）

| 规则 | 行为 |
| --- | --- |
| 去空白 | 单元格 trim + 连续空白折叠为单空格 |
| 去空行 | 全空行移除 |
| 空值统一 | `null` / `N/A` / `-` → 空字符串 |
| 千分位 | `"1,234"` → `1234` |
| 日期 | `2026/12/9` → `2026-12-9` |
| 去重 | 完全相同的行只保留首次出现 |

输出 = Markdown 清洗报告（每步移除/规范化计数）+ 结果 CSV。

## 快速开始

```bash
npm install
node server.js
```

## 接入客户端

```json
{
  "mcpServers": {
    "data-cleaner": {
      "command": "node",
      "args": ["/absolute/path/to/data-cleaner/server.js"]
    }
  }
}
```

## 定制

清洗规则集中在 `server.js` 的 `cleanCell()` 与 `clean()`——按列去重、填充缺失值等扩展都在这里加。设计原则：**只做确定性变换**，让 LLM 碰不到原始数据，避免静默篡改。

---
由 [SkillForge](https://github.com/xxd-ryh/skillforge) 生成于 2026-12-09
