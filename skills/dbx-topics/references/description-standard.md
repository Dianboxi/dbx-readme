# GitHub description 中文优先规范

`description` 是仓库搜索结果、仓库列表和社交分享里最先出现的一句话。它不负责讲完整个项目，只负责让目标读者在一秒内判断"这是不是我需要的东西"。

## 1. 一句话公式

```text
[项目名] — [做什么]：[给谁用 / 解决什么问题]，[关键差异]。
```

三段可以压缩，但至少要有「做什么」和「给谁/解决什么」：

- **是什么**：动词开头，具体到产物（CLI、库、技能、模板、应用）。
- **给谁 / 解决什么**：目标用户或场景，不要写"所有人"。
- **差异**：与同类相比的独特做法；没有明显差异就省略，不要硬编。

## 2. 中文优先规则

- 默认整句中文；项目名、专有名词、命令名保留原文。
- 主要读者是中文用户时，不要用英文句子占满 description。英文关键词可以出现在 topics，不靠 description 堆砌。
- 需要兼顾国际读者时，用「中文主句 + 一句简短英文」的结构，例如：

  ```text
  用 JSON 配置生成 README 双主题横幅的 CLI 与 Agent 技能。JSON-config README banners for the terminal.
  ```

  英文只做补充，不重复中文的每个字；总长度仍受 GitHub 350 字符限制。
- 不要中英混杂到读起来像机翻；不要用全大写英文口号。

## 3. 好与坏

### 好

- `dbx-readme — 用 JSON 配置生成 README 双主题横幅的 CLI 与 Agent 技能。`
- `面向独立开发者的本地优先记账应用：导入 CSV、自动分类、数据不出本机。`
- `把户型图还原成可交互装修设计网页的 Agent 技能，支持 2D/3D 与水电排布。`

### 坏

- `一个非常强大、好用、优雅、现代化的开源项目。`（没有信息）
- `README banner generator, ascii art, svg, dark mode, cli, npm, agent skill, awesome tool`（关键词堆）
- `本项目旨在为用户提供一站式全链路解决方案。`（空话）
- `dbx-readme is a tool.`（没有受众与差异）

## 4. 长度与格式

- GitHub description 上限 350 字符；本项目 CLI 会在超过 350 字符或多行时报错。
- 建议中文 20–80 字；一行能读完，搜索列表里不会被截断。
- 不加换行、不加 Markdown、不加 emoji 前缀；句末可用中文句号，也可以省略。
- 不要写版本号、价格、未发布的功能或会过期的营销词。

## 5. 与 README 的一致性

- description 的事实必须与 README 第一段一致：支持的平台、运行时、核心能力不能互相矛盾。
- description 可以比 README 更短，但不能承诺 README 没有的能力。
- 修改 README 定位后，回来检查 description 是否仍然准确；反之亦然。

## 6. 提案格式

给用户看计划时，先给 2–3 个候选，再给推荐项：

```text
当前：一个用于生成 README 横幅的工具。
候选 A：dbx-readme — 用 JSON 配置生成 README 双主题横幅的 CLI 与 Agent 技能。
候选 B：给仓库加一条会动的 ASCII 横幅：本地 CLI 生成、深浅色成对、可直接插入 README。
推荐：A（覆盖 CLI + 技能两类读者，事实与 README 一致；B 更像广告语）。
```

用户选定后再写入 `presentation.config.json` 并执行 `dbx topics plan` / `apply`。不要把候选直接写进远程。
