<div align="center">

# ⚒️ SkillForge

**一条命令，生成你的第一个 AI Agent Skill。**

从 `forge init` 到可运行的 SKILL.md，只需要 30 秒。

<img src="docs/demo.gif" alt="forge init 实际运行演示" width="800">

</div>

![License](https://img.shields.io/badge/license-MIT-green)
![Node.js](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![Version](https://img.shields.io/badge/version-0.1.0-orange)

## 🎯 这是什么？

SkillForge 是一个面向 AI Agent Skill 开发者的脚手架工具。它解决一个核心问题：**想给 Claude / Cursor / Codex 写个 Skill，但不知道文件怎么组织、格式怎么写、从哪里开始。**

一行命令，自动帮你生成结构规范、开箱即用的 Skill 项目骨架。

## 🚀 Quick Start

```bash
# 创建你的第一个 Skill（无需安装，npx 直接跑）
npx skillforge init my-first-skill
```

交互式选择模板 → 填一句描述 → 完成。生成的目录可以直接拖进 Claude Code、Cursor 或任意支持 SKILL.md 的客户端。

### 📦 安装方式（三选一）

```bash
# 方式 1: npx（推荐，零安装）
npx skillforge init my-skill

# 方式 2: npm 全局安装
npm install -g skillforge
forge init my-skill

# 方式 3: 从 GitHub 直接调用
npx github:xxd-ryh/skillforge init my-skill
```

## ✨ 功能特性

| 命令 | 作用 | 状态 |
| --- | --- | --- |
| `forge init` | 交互式生成 Skill 项目 | ✅ |
| `forge validate [dir]` | 校验 SKILL.md 字段完整性 + 格式 + 安全检查 | ✅ |
| `forge test` | 本地沙箱模拟调用 | 🔜 v0.3 |
| `forge publish` | 一键发布 + 注册 registry | 🔜 v1.0 |

### 🔍 forge validate 检查项

- **结构**：SKILL.md / README.md 是否存在、frontmatter 可解析
- **字段**：必填字段（name / description / version / author / tags）、name 命名规范（lowercase-hyphen）与目录一致性、version 语义化、description 质量与触发场景、tags
- **安全**：提示注入话术（中英文）、不可见/零宽 Unicode、危险命令（`rm -rf /`、`curl | sh` 等）、JS 文件中的 `eval` / 硬编码密钥（sk- / AKIA / ghp_ / 凭据赋值）

```bash
forge validate              # 校验当前目录
forge validate ./my-skill   # 校验指定目录（有错误时退出码 1，可接入 CI）
```

## 📐 内置模板

**模板 1：基础 Skill（basic）** — 纯提示词驱动，零依赖：

```
my-skill/
├── SKILL.md          # 技能定义（含 frontmatter）
└── README.md         # 使用说明
```

**模板 2：MCP Server（mcp-server）** — 完整 Node.js MCP Server 骨架（`@modelcontextprotocol/sdk` + zod）：

```
my-skill/
├── SKILL.md          # 技能定义
├── server.js         # MCP Server 入口
├── package.json      # 依赖配置
└── README.md         # 部署说明
```

## 🧩 支持的客户端

- **Claude Code** — 放置到 `.claude/skills/` 即可使用
- **Cursor** — 放置到 `.cursor/skills/`
- **VS Code Copilot** — 通过 extension 集成
- **Codex** — CLI 原生支持

## 💡 使用示例

```bash
$ npx skillforge init code-reviewer

? 选择模板类型: (Use arrow keys)
❯ 基础 Skill (SKILL.md only)
  MCP Server (完整服务)

? 一句话描述这个 Skill 做什么: 对代码变更进行安全性、性能、可读性三维审查

✅ code-reviewer 创建成功！

📁 已生成:
   code-reviewer/
   ├── SKILL.md
   └── README.md

🚀 下一步:
   cd code-reviewer && cat SKILL.md
```

## 🤝 贡献指南

欢迎提交 PR！尤其欢迎：

- 新增官方模板（content-generation / data-analysis / workflow 等）
- 优化现有模板的 SKILL.md 结构
- 补充中文/英文双语文档
- 报告 bug 或提出 feature request

## 📄 License

MIT
