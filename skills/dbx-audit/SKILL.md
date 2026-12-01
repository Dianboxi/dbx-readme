---
name: dbx-audit
description: >-
  审计仓库的公开文档与目录结构：只读检查 README / docs / 目录布局 / 临时产物，识别对话语境残留、
  一次性参考图、过程稿、重复或过期文档、敏感信息与本地绝对路径，产出「保留 / 移动 / 删除 / 重写」
  整理计划；仅在用户明确授权后执行移动、删除或改写。适用于"整理项目目录"、"docs 里哪些内容不该放进
  公开仓库"、"发布前检查仓库是否干净"、"README 语言版本齐不齐"、"audit repo / clean up docs /
  tidy public repository"这类请求。
  Use when a user asks to audit or tidy a repository's public documentation, folder structure,
  README language set, or to decide what should not be published.
  Not for generating a README banner (use dbx-readme), and not for changing GitHub description or
  topics (use dbx-topics). When several presentation surfaces change together, use dbx-presentation.
license: MIT
compatibility: 需要 Node.js 22 或更高版本。审计只读本地文件，不需要网络或 GitHub 凭据；只有在用户授权后才修改被点名的文件。
metadata:
  author: Dianboxi 电波系
  version: "0.4.0"
  repository: https://github.com/Dianboxi/dbx-readme
---

# dbx-audit：公开文档与目录审计

把仓库当成一份要交给陌生人的作品：只保留面向读者、长期有效、脱离对话也能读懂的内容。先审计，再计划，最后才在授权范围内动手。

## 1. 先确认范围

- 目标仓库用绝对路径确认，默认取当前工作目录所在的 git 仓库；不要因为 skill 装在工具源码里就把工具仓库当成目标。
- 先看 `git status --short`，把用户已有的未提交改动当作背景，不要覆盖、回退或顺手整理它们。
- 审计、计划、回答都默认为只读。移动、删除、改写文件属于**写操作**，必须有用户对具体条目的明确授权；"帮我整理一下"只授权出计划，不授权删除。
- 只处理公开仓库语义。用户明确说"这是内部仓库/私有仓库"时，也仍按未来可能公开的标准提示风险，但不要替用户做保密判断。

## 2. 运行审计

```bash
dbx audit --cwd /absolute/path/to/repo --json
```

- `--json` 输出结构化报告；人类阅读时省略它。`--strict` 让 warning 也以非零退出，适合发布前检查。
- 命令不存在说明版本过旧：如实说明并给出升级命令（`npx --yes dbx-readme@0.4.0 audit --help`），不要编造参数，也不要自己写一套临时检查脚本冒充 CLI。
- 在工具源码 checkout 中运行时，优先用本地入口：`node "/absolute/path/to/dbx-readme/bin/dbx.mjs" audit --cwd ...`，按 `dbx-readme` 技能里的入口选择规则处理。
- 退出码只表示是否存在 error（`--strict` 时包含 warning），不代表问题已经修完。把报告原文当证据，不要只看通过/失败。

## 3. 读懂报告

报告按 `category` 分组：`root`（根目录杂物）、`docs`（文档内容与链接）、`assets`（图片引用）、`hygiene`（临时产物）、`readme`（多语言入口）。逐条判断，而不是机械照单全删：

| 信号 | 常见含义 | 默认处置 |
| --- | --- | --- |
| `docs-session-language` / `docs-second-person` | 文档写成了对话记录（"你说的""上一轮""如图 3"） | 重写为中性说明；只适合当时语境的删掉 |
| `docs-chat-figure` / `docs-orphan-asset` | 一次性参考图、没有被正文使用的图片 | 移出仓库或删除；有长期价值的补成自包含图注 |
| `docs-local-path` | 本机绝对路径、`file://`、个人目录 | 改成仓库相对路径或删掉 |
| `docs-broken-link` | 指向不存在文件或仓库外 | 修复链接；外部链接确认可公开访问 |
| `docs-raw-filename` | `notes` / `draft` / `chat` / `TODO` 类文件名 | 重命名或并入正式文档 |
| `root-unexpected-file` | 根目录散落的抓取文件、截图、分析稿 | 移入 `docs/`、`.dev/`（gitignore）或删除 |
| `hygiene-temporary-artifact` | 缓存、日志、临时输出 | 删除并补进 `.gitignore` |
| `readme-language-*` | 语言条缺项或死链 | 补语言条或删除不存在的语言声明 |

完整规则、目录基线和改写示例见 [repository policy](<references/repository-policy.md>)。报告里没有命中不等于内容一定适合公开，规则只能覆盖可机械识别的一部分；对 `docs/` 里读起来像"给某个人解释"的段落，要人工复核。

## 4. 判断什么不该进公开仓库

对每个可疑文件问四个问题，任一为"否"就不该按现状留在公开文档里：

1. **受众明确吗？** 是给未来的用户、贡献者、维护者看的，还是只给当前对话里的某个人看的？
2. **脱离语境能读懂吗？** 不依赖"上一轮""你刚才提到的图 2"也能独立成立吗？
3. **长期有效吗？** 半年后仍然是事实，还是只是一次性讨论、临时方案、过程稿？
4. **可以公开吗？** 不含本机路径、凭据、内部链接、个人笔记、未公开的合作信息吗？

典型处理：

- 与 agent 的讨论记录、调试过程、候选方案对比、未被采用的草稿：默认不进仓库。确有长期价值的结论，改写成面向外部读者的设计说明后再放进 `docs/`。
- 聊天里提过一两次的参考图、截图、对比图：默认只是一次性素材。需要保留时，必须让正文不依赖聊天语境地解释它为什么存在；否则删除。
- `docs/internal/` 不是安全区：公开仓库里的任何目录都会公开。内部资料放仓库外，或放已被 `.gitignore` 忽略的 `.dev/` 工作目录，并确认 `git status` 看不到。
- 临时预览、测试输出、抓取文件、构建缓存：不提交；清理后把模式补进 `.gitignore`，避免下次再出现。

## 5. 输出整理计划

在动任何文件之前，先给用户一份可审阅的计划，按优先级排序：

```text
| 文件 | 问题 | 处置 | 理由 | 优先级 |
| --- | --- | --- | --- | --- |
| docs/agent-notes.md | 对话记录、第二人称 | 重写 | 有设计结论，改写成中性说明 | 高 |
| docs/assets/screenshot-3.png | 一次性参考图、正文未引用 | 删除 | 只适合当时对话语境 | 中 |
```

- 处置只用四种：**保留**、**移动**、**删除**、**重写**。不要用"整理一下"这种无法验收的描述。
- 每一项都带证据（文件路径、行号、报告 id）和理由；理由要能说服一个不在场的人。
- 计划按批呈现：先处理低风险（临时产物、明确死链），再处理需要判断的内容（重写、合并、删除有历史价值的文档）。
- 用户只同意其中一部分时，只执行那一部分；其余保留在计划里，不擅自扩大范围。

## 6. 执行整理

只有拿到明确授权后才写文件，并遵守：

- **移动/删除逐项确认**，不要用一个通配符批量删除；删除前确认目标在仓库内且确实是计划里的文件。
- **重写保持事实不变**：只去掉对话时态、第二人称、一次性指代和本机信息；不要借机改写技术结论或删掉用户没同意删的内容。
- 改文件名或移动文档后，同步修复仓库内的相对链接；跑一次审计确认没有新增断链。
- 不自动 `git add` / `commit` / `push`，不创建远端仓库、不发 release。整理结果留在工作区，由用户决定如何提交。
- 不修改业务代码、配置文件或与本次整理无关的文档；不清理用户已有的未提交改动。

## 7. README 与 description 的交接

- README 的语言结构：`README.md` 简体中文默认；`README.en.md`、`README.ja.md` 等按需存在。语言条固定在 banner 之后、正文标题之前，只列真实存在的文件，例如语言条中写“简体中文 | English”。README 正文的写法与结构由 `dbx-readme` 技能负责。
- GitHub 仓库简介（description）中文优先，一句话说清"是什么 + 给谁 + 有什么不同"；具体写法、长度限制与写入流程由 `dbx-topics` 技能负责。
- 本技能只负责发现"语言条缺失、description 与仓库实际内容不一致"这类问题，并给出修改建议；跨多个展示面的统一编排走 `dbx-presentation`。

## 8. 收尾核对

```bash
dbx audit --cwd /absolute/path/to/repo --json
git -C /absolute/path/to/repo status --short
```

- 对比整理前后的 error / warning 数量，并说明哪些问题被修掉、哪些是保留项。
- 确认 `git status` 只包含本次授权范围内的改动；没有授权时不得出现任何文件变更。
- 报告：审计了什么、计划是什么、执行了哪些、哪些等待用户决定、哪些规则覆盖不到需要人工判断。不要把"没有 error"说成"仓库已经干净"。

## 不做的事

- 不把 `docs/internal/`、`.dev/` 当作公开仓库的保密方案；真正的内部资料放仓库外。
- 不替用户判断商业机密、版权或合规问题；发现疑似敏感内容时标记并询问，不擅自公开或删除。
- 不因为审计建议就自动整理整个仓库；一次只做用户点头的那一批。
- 不自动发布、不自动提交、不自动修改 GitHub 远端。
