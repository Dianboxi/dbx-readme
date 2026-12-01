<!-- readme-banner:start -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner/banner.dark.still.png">
  <img alt="dbx-repo" src="assets/banner/banner.light.still.png" width="960">
</picture>
<!-- readme-banner:end -->

# dbx-repo

配置驱动的 README 横幅与仓库展示工具：多语言 README、GitHub description/topics、公开文档审计，附可移植 Agent Skills。

[![CI](https://github.com/Dianboxi/dbx-repo/actions/workflows/ci.yml/badge.svg)](https://github.com/Dianboxi/dbx-repo/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dbx-readme?label=npm)](https://www.npmjs.com/package/dbx-readme)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

[主要特性](#主要特性) · [示例](#示例) · [快速开始](#快速开始) · [用法](#用法) · [配置](#配置) · [文档入口](#文档入口) · [许可](#许可)

## 安全边界

所有能力都在本地运行，不依赖远程截图或渲染服务；配置是纯 JSON，不执行 JavaScript、不加载任意插件，也不接受远程 SVG 作为 art。

写入都有明确边界：`--readme` 只替换文档顶部的受管块，`topics apply` 需要显式 `--yes`，`audit` 与 `topics get` 始终只读。`--cwd` 限定配置、输出与文档路径，拒绝根目录外路径、符号链接逃逸以及硬链接数大于 1 的现有文件。工具不保存 GitHub 凭证，`dbx topics` 使用本机已登录的 `gh`。

## 它是什么

README 是仓库的第一入口，但横幅、正文结构、description/topics 与公开文档往往分散维护，容易彼此不一致。`dbx-repo` 把这几件事收进一个本地 CLI 和四个可移植 Agent Skill：CLI 负责把一份 JSON 配置渲染成可重复的浅 / 深横幅；四个 Skill 分别处理 README 正文与多语言、GitHub description/topics、公开文档审计，以及多个展示面的统一编排。两部分可以单独使用，也可以由 `dbx-presentation` 串起来。

所有能力在本地运行，不依赖远程截图或渲染服务；配置是纯 JSON，不执行 JavaScript、不加载任意插件，也不接受远程 SVG 作为 art。

## 主要特性

- **生成 README 横幅**：`ascii` / `halftone` / `scene` 三个 preset，`terminal` / `ocean` / `neon` / `minimal` 四套 ASCII 主题；一份配置产出浅 / 深两版资产，支持 SVG、PNG、APNG、GIF。
- **整理 README 正文与多语言**：`dbx-readme` skill 按公开规范维护章节顺序、语言条、标题层级与链接，支持 `README.<lang>.md`。
- **盘点并写入仓库元数据**：`dbx topics get|plan|apply` 检查 GitHub description 与 topics，先给计划，确认后再写。
- **审计公开文档与目录**：`dbx audit` 检查断链、根目录杂物、本机路径、第二人称与临时产物，支持 `--json` / `--strict`，只给建议不自动改。

## 示例

四套 ASCII 主题的浅色版本；每套都提供浅 / 深两版 SVG。表格中的 alt 文本说明字体、阴影、图案与光效。

| terminal | ocean |
| --- | --- |
| <img alt="terminal 主题：block 字体、double 阴影、donut 图案、glint 光效" src="examples/gallery/ascii-terminal.light.svg" width="420"> | <img alt="ocean 主题：slim 字体、single 阴影、earth 图案、glint 光效" src="examples/gallery/ascii-ocean.light.svg" width="420"> |
| **neon** | **minimal** |
| <img alt="neon 主题：italic 字体、double 阴影、dna-helix 图案、type 光效" src="examples/gallery/ascii-neon.light.svg" width="420"> | <img alt="minimal 主题：mixed 字体、无阴影、无图案、still 效果" src="examples/gallery/ascii-minimal.light.svg" width="420"> |

其他样例：Scene 图文横幅、Pixel 宽幅像素、图片转 ASCII、ASCII Earthrise、Banner Studio，见[示例目录](<examples/>)。

## 快速开始

需要 **Node.js ≥ 22** 与 npm。四个能力可以单独使用，任选一个开始即可。

**在 Agent 里使用技能**（覆盖 README 正文、元数据、审计与统一编排）：

```sh
npx skills add Dianboxi/dbx-repo --skill dbx-readme
npx skills add Dianboxi/dbx-repo --skill dbx-topics --skill dbx-audit --skill dbx-presentation
```

**用 CLI 生成横幅**（npm 上最新的固定版本 `dbx-readme@0.3.0`，bin 名为 `dbx`）：

```sh
# 1. 在目标仓库创建配置：只写配置，不生成图片、不改 README
npx --yes dbx-readme@0.3.0 init --cwd "../my-project" \
  --preset ascii --theme ocean --title "MY PROJECT" \
  --tagline "Build something useful" --art donut --effect glint

# 2. 生成浅 / 深两套资产，并在 stdout 打印嵌入片段
npx --yes dbx-readme@0.3.0 generate --cwd "../my-project"
```

`--cwd` 指向要处理的目标仓库，不是本工具源码目录。`generate` 默认只写图片并打印片段；要让工具直接维护文档，再显式加 `--readme`，它只替换文件顶部的受管横幅块：

```sh
npx --yes dbx-readme@0.3.0 generate --cwd "../my-project" --readme "README.md"
npx --yes dbx-readme@0.3.0 generate --cwd "../my-project" --readme "README.md" --check
```

`--check` 只校验，不写文件；`generate --json` 是机器可读结果，**仍会生成图片**，不是只读模式。

### 其他安装方式

| 来源 | 版本 | 命令 | 适用 |
| --- | --- | --- | --- |
| npm | `dbx-readme@0.3.0` | `npx --yes dbx-readme@0.3.0 ...` | 日常使用，结果可复现 |
| 源码 | `main`（`0.4.0`，未发布） | `npm install && node bin/dbx.mjs ...` | 使用 `topics`、`audit` 与 `scene` preset |
| GitHub | `v0.2.2` | `npx --yes --package github:Dianboxi/dbx-repo#v0.2.2 dbx ...` | 审计源码，或 registry 不可达 |

源码方式在本仓库根目录执行 `npm install`（`prepare` 会自动编译 TypeScript），再用 `node bin/dbx.mjs --help`。固定版本而不是裸 `npx dbx-readme`：版本可审计、结果可复现，`latest` 将来指向别处时也不会悄悄换掉渲染器。

若 npm 报 `EALLOWGIT`，仅在用户已授权运行此可信仓库、且组织策略允许时，可给单次命令加 `--allow-git=root`；不要修改全局 npm 配置放开 Git 来源。

### 兼容性

- CLI 需要 **Node.js ≥ 22**；CI 覆盖 Ubuntu / Windows 与 Node.js 22 / 24。
- `dbx topics` 额外需要本机已登录、具备目标仓库管理权限的 `gh`。
- 独立像素样例的工具链需要 **Node.js ≥ 22.18**（推荐 Node 24），不属于 CLI 安装要求。

## 用法

| 命令 | 作用 | 说明 |
| --- | --- | --- |
| `dbx init` | 创建 `banner.config.json` | 不生成图片、不改 README；已有文件默认拒绝覆盖，`--force` 需单独确认 |
| `dbx generate` | 生成浅 / 深资产并输出片段 | 默认只写图片；`--readme` 才改文档；`--check` 只检查 |
| `dbx presets` / `dbx themes` | 列出可用 preset / theme | 加 `--json` 输出机器可读结果 |
| `dbx topics` | `get` 盘点 / `plan` 算差异 / `apply` 写入 | 需要本机已登录、有管理权限的 `gh`；先 `plan` 再 `apply` |
| `dbx audit` | 只读审计公开文档与目录 | `--json` 机器可读；`--strict` 让 warning 也非零退出 |

`topics`、`audit` 与 `scene` preset 自 `0.4.0` 起提供；npm 上已发布的最新版仍是 `dbx-readme@0.3.0`。

### README 正文与多语言

`dbx-readme` skill 按[公开仓库规范](<docs/repository-standard.md>)整理 README 的章节顺序、语言条、标题层级与链接；存在多语言版本时，在标题下方维护一行语言条（只列真实存在的文件）：

```text
[简体中文](README.md) | [English](README.en.md)
```

它不会自动改写 GitHub description，也不自动提交或发布。

### 仓库元数据

```sh
dbx topics get   --cwd "../my-project"          # 只读
dbx topics plan  --cwd "../my-project" --json   # 算差异
dbx topics apply --cwd "../my-project" --yes    # 确认计划后执行
```

目标元数据写在目标仓库的 `presentation.config.json`。`topics` 缺省表示保留现状（只应用 `remove` 里点名的标签），显式给出（含 `[]`）才覆盖整个标签集；`description` 缺省表示不改。限制与 GitHub 一致：标签为小写字母 / 数字 / 连字符，单个 ≤ 50 字符，总数 ≤ 20。description 默认中文优先，写法见[中文优先规范](<skills/dbx-topics/references/description-standard.md>)。

### 公开文档审计

```sh
dbx audit --cwd "../my-project"           # 人类可读报告
dbx audit --cwd "../my-project" --json    # 机器可读结果
dbx audit --cwd "../my-project" --strict  # warning 也以非零退出，适合发布门禁
```

审计覆盖根目录杂物、docs 中的对话残留与第二人称、本机绝对路径、断链、没有被正文引用的图片、README 语言条缺失 / 死链、临时产物等。它只给建议，不移动、不删除、不改写文件；整理动作需要逐项授权。完整标准见[公开仓库规范](<docs/repository-standard.md>)。

## 配置

当前 CLI 的配置集中在横幅生成；其余展示面的输入分别是 README 文件与 `presentation.config.json`。

`preset` 决定布局与渲染方式，`theme` 决定配色，两者不是一回事。

| preset | 布局 | 输出 |
| --- | --- | --- |
| `ascii` | 字符画大标题 + 可选图案 | 浅 / 深 SVG；可导出 GIF / APNG |
| `halftone` | 仓库内 PNG 网点化 | PNG / APNG / GIF |
| `scene` | 插画 + `eyebrow / title / subtitle / tagline` 四层排版 | 1440×440 PNG 或 SVG |
| `pixel`（实验样例） | 宽幅像素场景，1280×288 | 独立脚本生成，**不是 CLI preset** |

ASCII 提供 `terminal` / `ocean` / `neon` / `minimal` 四套主题。最小配置：

```json
{
  "schemaVersion": 1,
  "preset": "ascii",
  "theme": "ocean",
  "title": "MY PROJECT",
  "tagline": "Build something useful",
  "outputDir": "assets/banner",
  "options": { "font": "block", "effect": "glint", "art": "donut", "place": "left" }
}
```

- **配置与字形**：`colors` 接受 1–8 个 `#rrggbb` 标题颜色。ASCII 大标题要求所选字体具备全部字形，最多 120 字符；中文可放普通文本 `tagline`（最多 240 字符），不能把像素样例的中文标题能力套到 ASCII CLI。
- **目标边界**：`--cwd` 限定配置、输出与文档路径；拒绝根目录外路径、符号链接逃逸，以及硬链接数大于 1 的现有文件。
- **数据而非代码**：配置不执行 JavaScript、不加载任意插件，不接受远程用户 SVG 作为 art。它也不提供恶意代码沙箱；安装工具、注册扩展或运行样例仍需信任对应代码。

字段、字体、art 与完整命令契约见[配置与运行参考](<skills/dbx-readme/references/configuration.md>)。

## 架构

CLI 入口在 `bin/`，渲染与仓库操作用 `src/`；`skills/` 是四个可移植技能，`examples/` 是可复现样例。渲染 preset 通过代码实现 `BannerPreset` 并由 `PresetRegistry.register()` 注册，不从 JSON 加载插件。模块划分、数据流与信任边界见[架构说明](<docs/architecture.md>)。

## 文档入口

| 文档 | 内容 |
| --- | --- |
| [配置与运行参考](<skills/dbx-readme/references/configuration.md>) | 字段、字体、art 与完整命令契约 |
| [架构说明](<docs/architecture.md>) | 模块划分、数据流、权限边界与关键操作 |
| [公开仓库规范](<docs/repository-standard.md>) | README、description、docs、目录布局与审计标准 |
| [预设与导出架构](<docs/preset-architecture.md>) | preset × export 的组合方式 |
| [技能架构](<docs/skills-architecture.md>) | 四个技能的职责分工与触发边界 |
| [发布检查清单](<docs/releasing.md>) | 版本、`npm pack` 清单、烟测与回滚 |
| [技能评测](<evals/README.md>) | 五个边界场景、机械打分与 CI 门禁 |
| [文档索引](<docs/README.md>) | 全部公开文档的读者与一句话说明 |

## 维护与贡献

由 [Dianboxi](https://github.com/Dianboxi) 维护，仓库为 [Dianboxi/dbx-repo](https://github.com/Dianboxi/dbx-repo)。

```sh
npm install
npm run build
npm run check
npm test
```

提交前请运行 `npm run check && npm test`；新增 renderer 通过代码实现 `BannerPreset` 并由 `PresetRegistry.register()` 注册，不从 JSON 加载插件，详见[架构说明](<docs/architecture.md>)。问题与建议请开 [Issue](https://github.com/Dianboxi/dbx-repo/issues)。

## 致谢

ASCII renderer 使用 [`ascii.rest@0.4.0`](https://www.npmjs.com/package/ascii.rest)（MIT）。像素原型使用的 pxl / pixelfx / Pixelbolt 与 Energy core 特效另见[上游声明](<examples/pixel-game-vfx/THIRD_PARTY_NOTICES.md>)；随仓库分发的 Fusion Pixel Font 字体数据采用 SIL OFL 1.1，不是 MIT，应保留[字体许可与继承声明](<examples/pixel-game-vfx/fonts/README.md#source-integrity-and-license>)。

## 许可

本项目**代码**采用 [MIT License](LICENSE)。ASCII renderer 的归属、再分发要求与商标边界见[第三方说明](THIRD_PARTY_NOTICES.md)。内置品牌图案可用不等于获得商标授权或官方背书。
