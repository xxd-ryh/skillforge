# code-reviewer

> 对代码变更进行安全性、性能、可读性三维审查，输出分级发现清单

SkillForge **官方模板之一**（代码审查品类）。MCP Server 形态，纯启发式规则实现，零外部 API 依赖，`npm install && node server.js` 即可运行。

## 能力

| 维度 | 覆盖的规则 |
| --- | --- |
| 安全 | eval / new Function / 命令拼接 / 硬编码密钥 / SQL 拼接 / 明文 HTTP / XSS |
| 性能 | 循环内 await / JSON 深拷贝 / forEach + async / DOM 查询缓存 |
| 可读性 | var / 空 catch / 残留 console.log / 超长函数（>50 行）/ 魔法数字 |

输出格式：`错误（必须修）/ 警告（建议修）/ 提示（酌情处理）` 分级清单，附行号定位。

## 快速开始

```bash
npm install
node server.js
```

## 接入客户端

通用 stdio 配置示例：

```json
{
  "mcpServers": {
    "code-reviewer": {
      "command": "node",
      "args": ["/absolute/path/to/code-reviewer/server.js"]
    }
  }
}
```

也可以把整个目录放进 `.claude/skills/` 或 `.cursor/skills/`。

## 定制

规则库在 `server.js` 顶部 `RULES` 数组中，每条 = `{ 维度, 级别, 正则, 说明 }`——加一条你的团队规范只需一行。欢迎 PR 贡献规则。

---
由 [SkillForge](https://github.com/xxd-ryh/skillforge) 生成于 2026-12-09
