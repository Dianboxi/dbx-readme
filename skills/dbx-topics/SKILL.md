---
name: dbx-topics
description: >-
  设置或更新 GitHub 仓库的 description（简介）与 topics（话题标签）：description 默认中文优先，
  一句话说清"是什么 + 给谁 + 有什么不同"；先把现状与差异算成一份计划，经用户确认后再写入。
  适用于"给仓库加话题标签"、"改一下 GitHub 上的简介"、"简介太英文/改成中文"、"topics 太少了帮我补几个"、
  "把过时的标签删掉"、"repo description / GitHub topics / GitHub 简介 / 仓库标签"这类请求。
  Use when a user asks to set, add, remove, or tidy a GitHub repository's description or topics,
  especially when the description should read Chinese-first.
  Not for README files or banner images (use dbx-readme), and not for multi-surface presentation
  work (use dbx-presentation). Not for auditing docs or folder structure (use dbx-audit).
license: MIT
compatibility: Requires Node.js 22 or later and an authenticated GitHub CLI (gh) on PATH. Reads and writes public repository metadata, so the gh account needs admin on the target repository.
metadata:
  author: Dianboxi 电波系
  version: "0.4.0"
  repository: https://github.com/Dianboxi/dbx-readme
---

# dbx-topics：仓库简介与话题标签

用 `dbx topics` 把「当前元数据 → 目标元数据」算成计划，用户确认后才写入。默认只读。

## 1. 先确认操作范围

- 目标仓库：默认取 `--cwd` 所在 git 仓库；跨仓库操作时显式 `--repo <owner/name>`，不要靠猜。
- 写入授权：`get` / `plan` 可以直接跑；`apply` 会**改写公开仓库的元数据**，必须先拿到用户对具体计划的明确同意。
- 用户只描述了意图（"标签太少了"）而没有给定内容时，先 `get` 出现状，给出建议再问，不要直接 `apply`。

## 2. 检查能力

```bash
dbx topics --help
```

命令缺失说明用的是旧版本（`< 0.3.0`）。此时如实说明，请用户升级（`npx --yes dbx-readme@0.4.0 topics --help`），
**不要自己编造参数，也不要绕过工具直接用 `gh repo edit`** —— 那等于替用户扩大了授权范围。

## 3. 读现状

```bash
dbx topics get --cwd /absolute/path/to/repo          # 人类可读
dbx topics get --cwd /absolute/path/to/repo --json    # 结构化
```

## 4. 写中文优先的 description

`description` 默认中文优先，用一句话说清「是什么 + 给谁 + 有什么不同」。不要写成关键词堆、英文口号或"一个非常强大的项目"。完整公式、好坏示例与长度建议见 [description standard](<references/description-standard.md>)。

- 主要读者是中文用户时，整句用中文；项目名、命令名、专有名词保留原文。
- 需要兼顾国际读者时，用「中文主句 + 一句简短英文」的结构，英文只做补充。
- 建议 20–80 字，最多 350 字符，单行、无 Markdown、无 emoji 前缀。
- 事实必须与 README 第一段一致；改完 README 定位后回来复核。
- 用户只给了模糊方向时，先给 2–3 个候选并说明推荐理由，选定后再写入配置。

## 5. 写配置

在目标仓库根目录创建 `presentation.config.json`（只放元数据，不放横幅配置）：

```json
{
  "schemaVersion": 1,
  "description": "dbx-readme — 用 JSON 配置生成 README 双主题横幅的 CLI 与 Agent 技能。",
  "topics": ["readme", "banner-generator", "ascii-art", "cli", "agent-skills"]
}
```

语义（写在文件里就生效，别靠记忆）：

- `topics` **缺省** = 保留现状，只应用 `remove` 里点名的标签；**缺省不等于清空**。
- `topics` **显式给出（含 `[]`）** = 权威集合，会覆盖 GitHub 上的整个标签集。
- `remove` = 想删掉的标签，与 `topics` 不得重叠。
- `description` 缺省 = 不改简介。空字符串、超过 350 字符、多行都会报错。
- 标签规则：小写字母/数字/连字符（`^[a-z0-9]+(?:-[a-z0-9]+)*$`）、单个 ≤50 字符、总数 ≤20。GitHub 侧也是 ≤20 个，超出会失败。

## 6. 算计划，给用户看

```bash
dbx topics plan --cwd /absolute/path/to/repo --json
```

把 `add` / `remove` / `unchanged` 和简介的前后对照讲清楚（尤其是"会删掉哪些标签"），再问一次是否执行。description 部分要同时展示：当前值、候选值、推荐理由，以及它是否满足中文优先与长度限制。

## 7. 写入

用户明确同意后：

```bash
dbx topics apply --cwd /absolute/path/to/repo --yes
```

`--yes` 只是确认标记，不代表你已经获得授权——授权来自用户在对话里的明确答复。
执行顺序是简介 → 删标签 → 加标签；任一步失败就停下，把失败的那一步和 gh 的报错原文交给用户，不要重试狂刷。

## 8. 交付说明

告诉用户：改了什么（简介前后、增删的标签）、description 是否已按中文优先规范调整、没改什么（`topics` 缺省时未删除任何标签）、以及本次只动了远端元数据、没有提交任何本地文件（`presentation.config.json` 是否要提交进仓库，让用户决定）。如果用户只选了候选但还没授权写入，明确说远程尚未改变。
