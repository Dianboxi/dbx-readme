---
name: dbx-presentation
description: >-
  把仓库的对外呈现一次做齐：README 横幅、README 正文与多语言版本、GitHub description 与 topics，
  以及 docs 与目录结构的公开规范审计，统一成一份计划、按用户授权逐项落地。适用于"把仓库整体门面弄好"、
  "开源前做一次发布准备"、"README 和 GitHub 简介标签一起改"、"发布前检查文档和目录"这类请求。
  Use when a request spans more than one presentation surface: README banner or text, GitHub
  description/topics, or public documentation and folder structure.
  For a single surface, call dbx-readme, dbx-topics, or dbx-audit directly instead.
license: MIT
compatibility: 需要 Node.js 22 或更高版本。远端元数据写入还需要已登录且对目标仓库有管理权限的 GitHub CLI（gh）；README、横幅与审计只需要本地文件。
metadata:
  author: Dianboxi 电波系
  version: "0.4.0"
  repository: https://github.com/Dianboxi/dbx-readme
---

# dbx-presentation：仓库门面总编排

这个 skill 只做一件事：当请求同时涉及多个面时，把顺序、授权和失败边界排清楚。它不重复子流程——横幅与 README 正文去读 `dbx-readme`，简介和标签去读 `dbx-topics`，文档与目录审计去读 `dbx-audit`。

## 1. 先分清是几个面

| 用户说的是 | 面 | 该走谁 |
| --- | --- | --- |
| 加个横幅 / 换主题 / 深色浅色 | README 横幅 | `dbx-readme` |
| 写 README / 整理正文 / 加语言版本 | README 正文 | `dbx-readme` |
| 改简介 / 加标签 / topics | GitHub 元数据 | `dbx-topics` |
| 整理目录 / docs 里哪些不该公开 / 发布前查仓库 | 文档与目录审计 | `dbx-audit` |
| 两个以上，或"整体弄好" | 多面 | 本 skill |

**单一面时不要用本 skill**：直接调对应子 skill，别为了"统一"而多绕一层。

## 2. 盘点现状（只读）

按涉及的面选择命令；没有涉及的面不要跑：

```bash
# 文档、目录、README 语言条、断链与临时产物
dbx audit --cwd /absolute/path/to/repo --json

# GitHub description / topics 现状
dbx topics get --cwd /absolute/path/to/repo --json

# 横幅资源是否已就位、是否与配置一致
node /absolute/path/to/dbx-readme/bin/dbx.mjs generate --cwd /absolute/path/to/repo --config banner.config.json --check
```

README 受管块看文件里的 `<!-- readme-banner:start -->` / `<!-- readme-banner:end -->`（这对标记是稳定格式，**不要改写它们**）；语言条看 `README.md` 顶部是否只列真实存在的 `README.<lang>.md`。

## 3. 排计划，先给用户

一次性列出准备做的每一件事，并标明风险等级与授权状态：

1. **审计计划（只读）**：列出 docs / 目录 / README 的问题与「保留 / 移动 / 删除 / 重写」建议——低风险，随时可做；真正移动或删除文件属于中风险，逐项确认。
2. **本地横幅资源（配置 + 图片）**：低风险，可先做。
3. **README 正文与语言版本**：中风险，必须有明确授权；只描述结果的说法（"弄好看点"）不算授权。
4. **README 受管块插入/替换**：中风险，必须有明确授权。
5. **远端元数据（description / topics）**：高风险，会立刻改变公开仓库；必须单独确认，并说明会删掉哪些标签。

任何一项没拿到授权，就跳过它并说明原因，不要"顺手一起做"。

## 4. 落地顺序（固定）

```bash
# 4.1 审计（只读，先确定哪些内容该整理）
dbx audit --cwd /absolute/path/to/repo --json

# 4.2 本地横幅资源
node /absolute/path/to/dbx-readme/bin/dbx.mjs generate --cwd /absolute/path/to/repo --config banner.config.json

# 4.3 README 正文与受管块（仅在用户明确授权编辑 README 时）
node /absolute/path/to/dbx-readme/bin/dbx.mjs generate --cwd /absolute/path/to/repo --config banner.config.json --readme README.md

# 4.4 远端元数据（仅在用户明确授权后）
dbx topics plan --cwd /absolute/path/to/repo --json
dbx topics apply --cwd /absolute/path/to/repo --yes
```

**从本地到远端，遇错即停**：前一步失败就不要继续下一步——远端元数据改动不可回滚，不能建立在半成品之上。审计发现的文件移动/删除按 `dbx-audit` 的授权规则逐项执行，不要因为这是"总编排"就自动获得写权限。

## 5. 收尾核对

```bash
dbx audit --cwd /absolute/path/to/repo --json
node /absolute/path/to/dbx-readme/bin/dbx.mjs generate --cwd /absolute/path/to/repo --config banner.config.json --check
dbx topics get --cwd /absolute/path/to/repo --json
git -C /absolute/path/to/repo status --short
```

四项分别回答：文档与目录是否还有未处理问题、资源是否幂等、远端是否已是目标状态、本地改了哪些文件。审计的 warning 不能因为"不是 error"就当作已解决，逐条说明保留理由。

## 6. 不做的事

- 不自动提交、不自动推送、不自动发版；`git commit` / `git push` / `npm publish` 都要用户另外明说。
- 不在没有授权时编辑 README 正文、移动/删除文档，或改动 `package.json`、`src/` 等业务文件。
- 不静默删除标签：`topics` 缺省表示保留现状，删标签必须走 `remove`。
- 不把自查用的预览图、对比截图留在目标仓库里。
- 不把"整体弄好"当成一次性全选授权；每个面分别确认。
