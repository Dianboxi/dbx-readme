# Agent 技能架构与触发边界

本文把 [Agent Skills 规范](https://agentskills.io/specification) 中与本项目相关的约束，翻译成四个技能的具体设计与硬规则：`dbx-readme`（README 横幅、正文与多语言）、`dbx-topics`（GitHub description 与 topics）、`dbx-audit`（公开文档与目录审计）、`dbx-presentation`（多表面编排）。四个技能的正文都在 `skills/` 下；frontmatter 以各自的 `SKILL.md` 为准，本文不重复维护第二份。

## 1. 为什么需要一份分工文档

四个技能的字面请求高度重叠——「让我的仓库看起来更好」既可能是加横幅、写 README，也可能是改 description/topics、整理 docs 与目录。规范只给了一个触发面：每个技能的 `description`（启动时每个约 100 tokens 进上下文，正文只在命中后才加载）。因此：

- 触发只能靠 description 的措辞，客户端没有关键词匹配器可配置；
- description 写宽了会互相抢任务，写窄了该用时不触发；
- 一旦两个技能都声称负责「README 展示」，模型就会随机挑一个，结果不可复现。

结论：**先定边界，再写正文**；编排技能只做路由与顺序，不重复子技能的流程细节。

## 2. 规范约束 → 本项目的硬规则

| 规范要求 | 本项目规则 |
| --- | --- |
| `name` ≤64 字符、仅小写字母/数字/连字符、无首尾或连续连字符、**必须等于父目录名** | 目录一律 `skills/<name>/`，`name` 与目录逐字符相同；新增技能前先定名字 |
| `description` 1–1024 字符，说清「做什么 + 什么时候用」，含具体关键词 | 中文负责同义触发词，英文负责跨语言关键词；**必须写负向边界**（"Not for … use X instead"） |
| `license` / `compatibility` / `metadata` 可选 | 每个技能都写：`license: MIT`；`compatibility` 写运行时与网络/凭据要求；`metadata` 含 author / version / repository |
| `allowed-tools` 实验性 | 不声明：各客户端语义不一，声明错误会比不声明更危险 |
| 正文 <500 行、<5000 tokens | 每个 SKILL.md 控制在 200 行内；细节下沉到 `references/`（一层深，相对路径） |
| `scripts/` 可选 | 不放脚本：能力由 npm 包里的 CLI 提供，技能只负责调用与授权判断 |
| `assets/` 可选 | 当前不需要；示例图放在仓库 `docs/assets/` 而非技能目录，避免进 npm 包 |

## 3. 职责与触发边界

| 技能 | 一句话职责 | 典型触发 | 明确不接手 |
| --- | --- | --- | --- |
| `dbx-readme` | 生成 / 校验 README 横幅，编写中文优先的 README 正文，维护多语言版本与语言条 | 「给仓库加个横幅 / 头图」「帮我写 README」「README 太乱整理一下」「加英文版 README」「统一 README 风格」 | GitHub 元数据、docs/目录审计、发布 |
| `dbx-topics` | 盘点并改写 GitHub description 与 topics，description 默认中文优先 | 「description 太随意」「简介太英文」「补一下 topics / 标签」「让仓库能被搜到」 | 横幅图片、README 正文、docs 审计、release |
| `dbx-audit` | 只读审计 README / docs / 目录 / 临时产物，产出整理计划；仅在授权后移动、删除或重写 | 「整理项目目录」「docs 里哪些不该放公开仓库」「发布前检查仓库是否干净」「README 语言版本齐不齐」 | 生成横幅、改远端 description/topics、替用户做保密判断 |
| `dbx-presentation` | 多表面一致性编排 | 「整体收拾一下仓库门面」「开源前做一次发布准备」「README、description、topics、docs 一起对齐」 | 单表面请求（应直接走对应技能）、任何自动远程发布 |

路由规则（写进每个技能的正文，不只写在这里）：

1. **单表面 → 直接子技能**，不启动编排。编排技能的存在不是为了让简单任务绕远路。
2. **多表面 → 编排技能**：它先做只读盘点，产出 plan，再按「审计 → 本地资源 → README → 远程元数据」的顺序执行。
3. **编排不复制流程**：正文只写「调用 dbx-readme 的 SKILL.md 完成横幅/正文」，不重述 init/generate/check 参数，避免两处规则漂移。
4. **同名冲突时以更窄的技能为准**：请求里出现「横幅 / banner / SVG / 头图 / README 正文」走 `dbx-readme`；出现「description / topics / 标签 / 搜索」走 `dbx-topics`；出现「docs / 目录 / 清理 / 审计」走 `dbx-audit`；两个以上才升级为编排。
5. **同一会话重复请求复用已有 plan**，不重复盘点、不重复写远程。

## 4. 目录与渐进披露预算

```text
skills/dbx-readme/
├── SKILL.md                # 横幅、正文、多语言
└── references/
    ├── configuration.md    # 横幅配置字段、ASCII 选项、路径契约
    └── readme-standard.md  # 正文结构、语言条、质量清单

skills/dbx-topics/
├── SKILL.md                # description / topics 计划与写入
└── references/
    └── description-standard.md  # 中文优先 description 公式与示例

skills/dbx-audit/
├── SKILL.md                # 审计 → 计划 → 授权执行
└── references/
    └── repository-policy.md # 目录基线、docs 准入、整理计划模板

skills/dbx-presentation/
└── SKILL.md                # 只写多表面编排与授权
```

预算纪律：新增技能先估正文 token（CJK 约 1 字 ≈ 1 token），超过 4000 就先拆分，不要等到客户端截断。

## 5. frontmatter 的唯一来源

每个技能的 `name`、`description`、`license`、`compatibility` 与 `metadata` 只写在各自的 `SKILL.md` 顶部。`test/skill-eval.test.mjs` 会校验：

- `name` 与目录名一致；
- `description` 长度在 1–1024 字符之间；
- `metadata.version` 与 `package.json` 的版本一致；
- 正文行数与文件体积在预算内；
- `references/` 链接真实存在。

不要在文档里再抄一份 frontmatter，否则版本升级时必然漂移。

## 6. CLI 契约

```text
dbx audit --cwd <repo> [--strict] [--json]        # 只读审计
dbx topics get   --cwd <repo> [--json]            # 只读：远程当前值 + 本地配置
dbx topics plan  --cwd <repo> [--json]            # 只读：输出 diff，不写入
dbx topics apply --cwd <repo> [--dry-run] [--json] # 写入；--dry-run 与 plan 等价
dbx init / generate / presets / themes             # README 横幅
```

约定与现有 CLI 一致：显式 `--cwd`；`--json` 输出机器可读结果；`--check` 语义为「有差异则非零退出且不写入」。技能正文不得臆造尚未实现的参数；命令不存在时如实说明版本过旧，请用户升级，不伪造兜底。

README 正文与多语言编辑由 agent 按 `dbx-readme` 的流程直接改文件，不另造生成命令；所有写入都要用户对具体文件的明确授权。

## 7. 编排技能的执行流

1. **discover（只读）**：目标仓库绝对路径 → `dbx audit` 报告、现有 README 与受管块、`banner.config.json`、`presentation.config.json`、远程 description/topics、未提交变更。
2. **plan**：各表面「现状 → 建议」，标注哪些是本地文件改动、哪些是远程写入、哪些需要用户提供文案；审计计划按「保留 / 移动 / 删除 / 重写」列出。
3. **confirm**：一次拿到授权范围；README 正文、文件移动/删除、远程写入分别确认，不因「整体改进」一句话就默认全选。
4. **apply**：顺序固定为审计 → 本地资源 → README 正文/受管块 → 远程元数据。前一步失败不继续下一步，避免半成品公开。
5. **verify**：`dbx audit` 复查、横幅 `--check`、README 受管块完整、远程值回读一致。
6. **report**：改了哪些表面、未做哪些、哪些等待用户输入；不把未执行项说成完成。

失败与幂等：每步独立可重试；`--check` / `plan` / `audit` 永远无副作用；部分成功后重试只补未完成项，不重跑整链。

## 8. 授权矩阵

| 动作 | 是否需要显式授权 | 默认行为 |
| --- | --- | --- |
| 审计 / 读配置 / 读远程元数据 | 否（在用户指定的仓库内） | 执行 |
| 生成本地横幅资源 | 否（在用户指定的仓库内） | 执行 |
| 编辑 README 正文或受管块 | 是 | 只给结构建议 |
| 移动 / 删除 / 重写 docs 或其他文件 | 是，逐项确认 | 只给整理计划 |
| 修改 GitHub description / topics | 是，且单独确认 | 只输出建议 |
| commit / push / tag / release / npm publish | 是，且为独立请求 | 全部不做 |
| 安装依赖或联网 bootstrap | 是 | 用已有 checkout |

## 9. 验证清单（新增或修改技能时逐条跑）

1. `npx --yes skills-ref@0.1.5 validate ./skills/<name>` → `Valid skill`（网络不可用时至少跑本仓库的技能契约测试）。
2. 目录名 = `name` 字段；无大写、无连续/首尾连字符。
3. 正文行数 <500、估算 tokens <5000；超出则拆到 `references/`（一层深）。
4. `description` ≤1024 字符，含「做什么」「什么时候用」与负向边界。
5. `references/` 只用相对路径且文件真实存在（`npm test` 中的公开文档链接检查会覆盖本地链接）。
6. `npm run check` + `npm test` 通过；改动技能文件后重新 `npm pack` 核对清单。
7. 触发评测靠真实会话观察（规范另有 evaluating-skills 方法论），单元测试无法证明触发准确率。

## 10. 落地顺序

1. `dbx-readme` 技能元数据补齐（已落地）。
2. 实现 `dbx topics` 子命令与 `presentation.config.json` 校验（已落地，`0.3.0`）。
3. 落盘 `skills/dbx-topics/`（已落地，`0.3.0`）。
4. 落盘 `skills/dbx-presentation/`（已落地，`0.3.0`）。
5. 落盘 `skills/dbx-audit/` 与 `dbx audit` 子命令（`0.4.0`）。
6. 扩展 `dbx-readme` 的正文与多语言规范、`dbx-topics` 的中文优先 description 规范（`0.4.0`）。
7. 每次落盘后跑第 9 节清单；四个技能同时存在时，重做一次路由矩阵（第 3 节）并复核 description 有无重叠。

## Related Documents

- [README](<../README.md>)：安装、CLI 与使用边界。
- [公开仓库规范](<repository-standard.md>)：README、description、docs、目录与审计的统一标准。
- [架构说明](<architecture.md>)：模块划分、信任边界与验证入口。
- [仓库展示面架构](<repository-presentation-architecture.md>)：为什么是一个仓库、多技能而不是多个仓库。
- [SKILL.md](<../skills/dbx-readme/SKILL.md>)：README 技能的完整操作说明。
