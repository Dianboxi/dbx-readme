# 公开仓库规范

这份文档是本项目对"一个面向公众的仓库应该长什么样"的统一约定，也是 `dbx-audit`、`dbx-readme`、`dbx-topics` 与 `dbx-presentation` 的共同依据。目标不是把每个仓库套进同一个模板，而是保证读者打开仓库时能快速回答三个问题：这是什么、怎么用、我能不能信任它。

## 1. README

### 1.1 语言

- `README.md` 使用简体中文，作为默认入口。
- 需要其他语言时增加 `README.en.md`、`README.ja.md` 等文件；没有维护能力就不要创建。
- 语言条放在横幅之后、一级标题之前，只列真实存在的文件：

  ```markdown
  [简体中文](README.md) | [English](README.en.md) | [日本語](README.ja.md)
  ```

- 各语言版本保持相同章节顺序与相同事实；无法同步的旧翻译应删除，而不是留下过期内容。

### 1.2 结构

按项目实际情况取舍，默认顺序如下：

1. 横幅（可选，受管块）
2. 语言条（存在多语言版本时）
3. H1 标题 + 一句话定位
4. 徽章（可选，只放真实可验证的 CI / npm / license）
5. 它是什么、为什么存在
6. 主要功能（3–6 条）
7. 快速开始（安装 + 最小可运行示例）
8. 用法 / 命令表 / API 示例
9. 配置与预设（细节链接到 `docs/`）
10. 示例（可选，图片必须有自包含图注）
11. 文档入口（3–8 个核心链接）
12. 贡献与许可

详细写作规则见 [README 正文与多语言规范](<../skills/dbx-readme/references/readme-standard.md>)。

### 1.3 内容边界

README 只做入口和最短路径，不复制整篇架构文档、不记录对话过程、不张贴一次性参考图。详细设计放 `docs/`，README 链接过去。

## 2. GitHub description 与 topics

- `description` 中文优先，一句话说清「是什么 + 给谁 + 有什么不同」；建议 20–80 字，最多 350 字符。
- 需要兼顾国际读者时，用「中文主句 + 一句简短英文」的结构，英文只做补充。
- `topics` 只放真实相关、可被搜索到的标签；小写字母、数字、连字符，单个 ≤50 字符，总数 ≤20。
- description 与 topics 的写入走 `dbx topics plan` → 用户确认 → `dbx topics apply`，默认不直接改远端。
- 完整规范见 [description 中文优先规范](<../skills/dbx-topics/references/description-standard.md>)。

## 3. docs

### 3.1 什么可以进入公开 docs

一份文档只有同时满足以下条件才适合放进公开仓库：

- 有明确受众：用户、贡献者、维护者或审计者。
- 脱离聊天上下文仍然成立：读者不需要知道此前对话里出现过哪些截图或临时选项。
- 描述长期事实或可复用流程，不是一次性讨论或临时调试记录。
- 不含本机绝对路径、用户名、凭据、内部链接、未公开的合作信息。
- 图片都被正文引用，图注能独立解释图片内容。

不满足的内容不要用 `docs/internal/` 藏起来——公开仓库里的任何目录都会公开。内部资料放仓库外，或放被 `.gitignore` 忽略的 `.dev/` 工作目录。

### 3.2 组织方式

- 一个主题一个文件，文件名使用小写英文与连字符：`architecture.md`、`releasing.md`、`repository-standard.md`。
- `docs/README.md` 作为索引（如果文档较多），列出每份文档的读者与一句话说明。
- 架构决策记录放 `docs/decisions/NNNN-title.md`，标明日期、状态（提议 / 已采纳 / 已废弃）与背景。
- 不要把过程稿、方案对比、临时截图放进 `docs/`；有长期价值的结论改写成中性说明后再放入。

## 4. 目录结构

根目录只放"陌生人需要先看到的东西"：

- `README.md` 与真实的 `README.<lang>.md`
- `LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md`
- 包管理器清单与锁文件、构建与 CI 配置
- 标准目录：`src/`、`test/`、`docs/`、`scripts/`、`assets/`（或项目约定的公开资源目录）、`examples/`

不应散落在根目录的：抓取文件、分析中间产物、个人笔记、一次性截图、编辑器临时文件、日志、压缩包、调试清单。

按项目类型的推荐布局：

| 项目类型 | 推荐布局 |
| --- | --- |
| Node CLI / 库 | `src/`、`test/`、`docs/`、`examples/`（可选）、`bin/`（仅 CLI） |
| Web 应用 | `src/`、`public/`、`test/` 或 `e2e/`、`docs/` |
| Monorepo | `apps/`、`packages/`、`docs/`、`tooling/` |
| Python 包 | `src/<package>/`、`tests/`、`docs/` |
| 文档 / 规范仓库 | `docs/`、`assets/`、`README.md` |

不要为了"看起来完整"创建空目录；目录由真实内容决定。

## 5. 临时产物与 .gitignore

以下内容不应提交：

- `.DS_Store`、`Thumbs.db`
- `*.tmp`、`*.bak`、`*.orig`、`*.rej`、`*.log`
- `*.pyc`、`*.pyo`、`*.swp`、`*.swo`
- `__pycache__/`、`.pytest_cache/`、`.mypy_cache/`、`.ruff_cache/`
- `.nyc_output/`、`npm-debug.log*`
- 构建缓存、抓取文件、一次性的预览图与分析稿

清理后把对应模式补进 `.gitignore`，并用 `git status --short` 复核没有遗漏。

## 6. 审计与验收

发布前运行：

```bash
dbx audit --cwd /absolute/path/to/repo --json
dbx audit --cwd /absolute/path/to/repo --strict
```

- 第一条输出结构化报告；第二条让 warning 也以非零退出，适合 CI 或发布前门禁。
- error 应全部处理；warning 要么修复，要么在交付说明里逐条解释保留理由。
- 报告覆盖根目录杂物、docs 对话残留、本地绝对路径、断链、孤立图片、README 语言条与临时产物；不能覆盖商业机密、版权与合规判断，这些仍需人工复核。

完整规则与整理计划模板见 [公开仓库文档与目录策略](<../skills/dbx-audit/references/repository-policy.md>)。

## 7. 发布前清单

- [ ] `README.md` 能让陌生人两分钟内跑通最小示例。
- [ ] 语言条只列真实存在的文件，所有链接可解析。
- [ ] description 中文优先，事实与 README 一致；topics 真实相关。
- [ ] `docs/` 没有对话记录、一次性参考图、过程稿、本机路径与敏感信息。
- [ ] 根目录没有散落的抓取文件、调试产物与临时输出。
- [ ] `dbx audit --strict` 通过，或每条 warning 都有保留理由。
- [ ] `git status --short` 只包含本次授权范围内的改动。
- [ ] 没有自动执行 commit / push / release / npm publish。
