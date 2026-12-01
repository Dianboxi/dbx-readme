<!-- readme-banner:start -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner/banner.dark.still.png">
  <img alt="dbx-repo" src="assets/banner/banner.light.still.png" width="960">
</picture>
<!-- readme-banner:end -->

# dbx-repo

[![CI](https://github.com/Dianboxi/dbx-repo/actions/workflows/ci.yml/badge.svg)](https://github.com/Dianboxi/dbx-repo/actions/workflows/ci.yml)

用 JSON 配置在本地生成适合 README 的浅 / 深色横幅，并提供 README 正文、多语言、仓库简介/话题与公开文档审计的可移植技能；需要时，再显式更新指定文档中的受管块。无需远程截图服务。

[预设预览](<#预设预览>) · [快速开始](<#快速开始>) · [配置与安全](<#配置与安全>) · [Agent skill](<#给-agent-使用>) · [开发与研究](<#开发与研究>) · [许可](<#许可与第三方>)

## 能力与状态

| 能力 | 当前状态 | 使用方式 |
| --- | --- | --- |
| ASCII 横幅 | **已可用**，注册的 CLI preset | `--preset ascii`；输出两张 SVG；`--export gif/apng` 出动图 |
| Halftone 横幅 | **已可用**，注册的 CLI preset | `--preset halftone --source <仓库内 PNG>`；输出 PNG / APNG / GIF；`--web` 出 Canvas 运行时 |
| Scene 图文横幅 | **已可用**，注册的 CLI preset | `--preset scene --source <仓库内 PNG>`；dark 网点 / light 彩色网点（独立浅色底图）+ 左侧 display 字体排版；输出 1440×440 PNG 或 SVG |
| 四套 ASCII 主题 | **已可用** | `terminal` / `ocean` / `neon` / `minimal`，支持自定义标题颜色 |
| 中文 / 中英混排像素横幅 | **实验性、可复现样例**，未注册到 CLI，已发布版本里也没有 | 独立生成脚本；**不能使用 `--preset pixel`** |
| 图片转 ASCII、正面遮罩动画 | **独立样例**，不是现有 CLI 配置选项 | [转换与遮罩说明](<examples/image-to-ascii/README.md>) |
| 仓库 description / topics | **已可用（`0.4.0`）**，需要本机已登录的 `gh` | `dbx topics get\|plan\|apply`；写入前先给计划、再要授权 |
| README 正文与多语言 | **已可用（`0.4.0`）**，由 `dbx-readme` 技能操作 | 中文默认；`README.en.md` 等语言版本与顶部语言条；需明确授权后编辑 |
| 公开文档审计 | **已可用（`0.4.0`）**，本地只读 | `dbx audit --cwd <repo>`；检查根目录杂物、docs 对话残留、断链、孤立图片、语言条与临时产物 |

`preset` 决定布局与渲染方式，`theme` 决定配色，两者不是一回事。本项目提供本地 CLI（README 横幅 + 仓库 description/topics + 公开文档审计）、程序化扩展接口和四个可移植 skill，不提供托管服务、GitHub Action 或 MCP 服务。

由 [Dianboxi](https://github.com/Dianboxi) 维护，仓库为 [Dianboxi/dbx-repo](https://github.com/Dianboxi/dbx-repo)。本文展示当前仓库内容；固定标签 `v0.2.2` 的代码不因后续样例更新而改变。CLI 已发布到 npm（旧包名 `dbx-readme`，当前 latest 为 `0.3.0`；新包名 `dbx-repo` 首次发布后切换，固定版本安装见下）。

## 预设预览

### ASCII · 四套主题

同一渲染 preset 的四种独立配色与选项组合，均提供浅 / 深色 SVG。

#### terminal · block / double / donut / glint

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/gallery/ascii-terminal.dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="examples/gallery/ascii-terminal.light.svg">
  <img alt="ASCII terminal theme example" src="examples/gallery/ascii-terminal.light.svg">
</picture>

#### ocean · slim / single / earth / glint

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/gallery/ascii-ocean.dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="examples/gallery/ascii-ocean.light.svg">
  <img alt="ASCII ocean theme example" src="examples/gallery/ascii-ocean.light.svg">
</picture>

#### neon · italic / double / dna-helix / type

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/gallery/ascii-neon.dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="examples/gallery/ascii-neon.light.svg">
  <img alt="ASCII neon theme example" src="examples/gallery/ascii-neon.light.svg">
</picture>

#### minimal · mixed / none / 无 art / still

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/gallery/ascii-minimal.dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="examples/gallery/ascii-minimal.light.svg">
  <img alt="ASCII minimal theme example" src="examples/gallery/ascii-minimal.light.svg">
</picture>

### Scene · 插画 + 编辑感大标题（鲸鱼娘同款）

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/scene-banner/banner.dark.still.png">
  <img alt="DeepSeek Harness，右侧是明亮背景中蓝色动漫少女的彩色网点插画，左侧是两行大标题与中文副标题" src="examples/scene-banner/banner.light.still.png" width="960">
</picture>

dark 版把仓库内的 PNG 放在右侧并按 6px 网格重采样为彩色网点；light 版使用独立的明亮背景底图 `sourceLight`，保留人物原色后同样走彩色网点，而不是把深色图提亮或反相。左侧用 Anton、Space Grotesk 与未来荧黑排 `eyebrow / title / subtitle / tagline` 四层文字，按光学间距网格对齐。默认输出 1440×440 的 `banner.light.still.png` 与 `banner.dark.still.png`，也可切到 SVG。复现命令：

```sh
node bin/dbx.mjs generate --cwd . --config examples/scene-banner/banner.config.json
```

[深色 PNG](<examples/scene-banner/banner.dark.still.png>) · [浅色 PNG](<examples/scene-banner/banner.light.still.png>) · [示例说明](<examples/scene-banner/README.md>)

### ASCII · Earthrise 场景横幅（实验性）

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/ascii-backdrop/earthrise.dark.svg">
  <img alt="dbx-repo，左侧为标题，右侧的 ASCII 字符勾勒出月面上方的地球" src="examples/ascii-backdrop/earthrise.light.svg" width="960">
</picture>

取 [ascii.rest 官方 Earthrise](https://ascii.rest/earthrise/) 的一帧作为背景。左侧用等宽字体排标题，字符从文字后方的稀疏星点逐渐变成右侧的地球和月面。[深色 SVG](<examples/ascii-backdrop/earthrise.dark.svg>) · [浅色 SVG](<examples/ascii-backdrop/earthrise.light.svg>)

这是独立样例。在仓库根目录执行 `node examples/ascii-backdrop/generate.mjs` 可复现，追加 `--check` 可校验生成结果。

### Pixel · 宽幅像素工坊（实验性）

文字优先的 **1280×288（约 4.44:1）** 横幅：640×144 原生场景整数 2× 导出，保留 1px 级细像素材质与游戏 VFX，不是把旧图压扁或降采样成粗马赛克。使用本地 **Fusion Pixel Font** 支持中文与中英混排；原色 **APNG 为 30fps、72 帧、2.4 秒循环**。

> 这是独立的可复现设计样例，不是已发布的 `pixel` preset。复现步骤与工具准备见[样例说明](<examples/pixel-game-vfx/README.md#新版宽幅-readme-构图推荐>)；来源见[原型第三方声明](<examples/pixel-game-vfx/THIRD_PARTY_NOTICES.md>)。

#### 中文

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="examples/pixel-game-vfx/wide-chinese/banner.dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="examples/pixel-game-vfx/wide-chinese/banner.light.png">
  <source media="(prefers-color-scheme: dark)" srcset="examples/pixel-game-vfx/wide-chinese/banner.dark.animated.png">
  <img alt="pixel 宽幅中文预设样例：仓库横幅工坊" src="examples/pixel-game-vfx/wide-chinese/banner.light.animated.png" width="960">
</picture>

[深色静态 PNG](<examples/pixel-game-vfx/wide-chinese/banner.dark.png>) · [浅色静态 PNG](<examples/pixel-game-vfx/wide-chinese/banner.light.png>) · [深色动画 APNG](<examples/pixel-game-vfx/wide-chinese/banner.dark.animated.png>) · [浅色动画 APNG](<examples/pixel-game-vfx/wide-chinese/banner.light.animated.png>)

#### 中英混排

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="examples/pixel-game-vfx/wide-mixed/banner.dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="examples/pixel-game-vfx/wide-mixed/banner.light.png">
  <source media="(prefers-color-scheme: dark)" srcset="examples/pixel-game-vfx/wide-mixed/banner.dark.animated.png">
  <img alt="pixel 宽幅中英混排预设样例：README 横幅工坊" src="examples/pixel-game-vfx/wide-mixed/banner.light.animated.png" width="960">
</picture>

[深色静态 PNG](<examples/pixel-game-vfx/wide-mixed/banner.dark.png>) · [浅色静态 PNG](<examples/pixel-game-vfx/wide-mixed/banner.light.png>) · [深色动画 APNG](<examples/pixel-game-vfx/wide-mixed/banner.dark.animated.png>) · [浅色动画 APNG](<examples/pixel-game-vfx/wide-mixed/banner.light.animated.png>)

以上图片来自仓库内资源。像素预览在支持相应媒体条件的查看器中自适应深浅主题，并为 reduced-motion 提供静态 PNG。SVG / APNG 动画及媒体选择取决于查看器；尚未验证 GitHub/Camo 的实际播放，不承诺跨客户端兼容性。

更多：[图片转 ASCII：仅 Logo 正面扫光、其余区域静止](<examples/image-to-ascii/README.md>)，含显式遮罩、静态回退与复现命令；这里不再重复整套画廊。

## 快速开始

**CLI 需要 Node.js ≥22 与 npm。** 独立像素原型的源码工具链需要 **Node.js ≥22.18，推荐 Node 24**，并需准备固定上游检出；不要把原型要求或样例脚本当作 `v0.2.2` CLI 安装步骤。

### 本地源码运行

在本工具源码目录执行；`npm install` 会通过 `prepare` 自动编译 TypeScript：

```sh
npm install
node bin/dbx.mjs --help

# --cwd 是要添加横幅的目标仓库，不是工具源码目录
# init 只创建配置，不生成图片、不改 README
node bin/dbx.mjs init --cwd "../my-project" --preset ascii --theme ocean --title "MY PROJECT" --tagline "Build something useful" --art donut --effect glint

# 插画封面：source 必须是目标仓库内的相对 PNG；浅色版可另配 sourceLight，标题/副标题再按配置参考补充
node bin/dbx.mjs init --cwd "../my-project" --preset scene --theme ocean --title "MY PROJECT" --source "art/cover.png"

# 生成两张浅 / 深资产（ascii 为 SVG，scene 为 1440×440 PNG），向 stdout 输出可复制的嵌入片段；不改 README
node bin/dbx.mjs generate --cwd "../my-project"
```

**只有明确授权更新目标文档后，才添加 `--readme`：**

```sh
node bin/dbx.mjs generate --cwd "../my-project" --readme "README.md"

# 只检查图片与指定 README 的受管块，不写文件
node bin/dbx.mjs generate --cwd "../my-project" --readme "README.md" --check
```

把 `../my-project` 换成自己的目标目录，按所用 shell 正确引用路径与文本；不要把不可信输入拼成命令。嵌入 URL 相对于目标文档所在目录计算，应使用实际生成片段，不手动照抄其他目录的路径。

### 从 npm 运行

仓库已更名为 `dbx-repo`；npm 上已发布的最新版本仍是旧包名 `dbx-readme@0.3.0`，bin 名是 `dbx`（`main` 上的 `0.4.0` 新增了 `dbx topics`、`dbx audit` 与 `scene` preset，尚未发布）。新包名 `dbx-repo` 将在首次 npm 发布后启用：

```sh
npx --yes dbx-readme@0.3.0 --help
npx --yes dbx-readme@0.3.0 init --cwd "../my-project" --theme ocean --title "MY PROJECT"
npx --yes dbx-readme@0.3.0 generate --cwd "../my-project"
```

固定版本号而不是写裸 `npx dbx-readme`：版本可审计、结果可复现，`latest` 将来指向别处时也不会悄悄换掉渲染器。

### 从 GitHub 固定标签运行

需要本机 Git，首次安装需要网络；固定标签只固定工具代码，安装仍可能执行依赖与构建脚本，应只运行信任的来源。

```sh
npx --yes --package github:Dianboxi/dbx-repo#v0.2.2 dbx --help
npx --yes --package github:Dianboxi/dbx-repo#v0.2.2 dbx init --cwd "../my-project" --theme ocean --title "MY PROJECT"
npx --yes --package github:Dianboxi/dbx-repo#v0.2.2 dbx generate --cwd "../my-project"
```

需要编辑目标文档时才为最后一条添加 `--readme "README.md"`。固定标签适合审计源码、或 registry 不可达时使用；能访问 npm 时优先用上一节的固定版本。两者产出的资源与嵌入片段一致。

若 npm 报 `EALLOWGIT`，**仅在用户已授权运行此可信仓库、且组织策略允许时**，支持该选项的 npm 可为单次命令添加：

```sh
npx --allow-git=root --yes --package github:Dianboxi/dbx-repo#v0.2.2 dbx --help
```

后续 `init` / `generate` 同样将选项放在 `npx` 后。**不要修改全局 npm 配置放开 Git 来源**；未授权或策略禁止时停止询问。旧版 npm 不支持该选项时，使用普通命令或经授权的源码安装。

### 仓库元数据（description 与 topics）

`0.3.0` 起 CLI 也能盘点并改写 GitHub 仓库的简介与话题标签。写入走 `gh`，需要该账号对目标仓库有管理权限：

```sh
dbx topics get   --cwd "../my-project"          # 只读
dbx topics plan  --cwd "../my-project" --json   # 算差异
dbx topics apply --cwd "../my-project" --yes    # 用户确认计划后才执行
```

目标元数据写在目标仓库的 `presentation.config.json`。`topics` 缺省表示保留现状（只应用 `remove` 里点名的标签），显式给出（含 `[]`）才覆盖整个标签集；`description` 缺省表示不改。限制与 GitHub 一致：标签为小写字母/数字/连字符、单个 ≤50 字符、总数 ≤20。description 默认中文优先，写法与候选提案见 [description 中文优先规范](<skills/dbx-topics/references/description-standard.md>)。

### 公开文档审计

`0.4.0` 起 CLI 可以只读审计仓库的公开文档与目录结构：

```sh
dbx audit --cwd "../my-project"           # 人类可读报告
dbx audit --cwd "../my-project" --json    # 机器可读结果
dbx audit --cwd "../my-project" --strict  # warning 也以非零退出，适合发布前门禁
```

审计覆盖根目录杂物、docs 中的对话残留与第二人称、本机绝对路径、断链、没有被正文引用的图片、README 语言条缺失/死链、临时产物等。它只给建议，不移动、不删除、不改写文件；整理动作需要用户逐项授权。完整标准见 [公开仓库规范](<docs/repository-standard.md>)。

## 配置与安全

`init` 默认在目标仓库创建 [banner.config.json](<banner.config.json>)，高级设置直接编辑 JSON：

```json
{
  "schemaVersion": 1,
  "preset": "ascii",
  "theme": "ocean",
  "title": "MY PROJECT",
  "tagline": "Build something useful",
  "outputDir": "assets/banner",
  "options": {
    "font": "block",
    "shadow": "double",
    "effect": "glint",
    "art": "donut",
    "place": "left",
    "speed": 1,
    "background": false
  }
}
```

- **配置与字形**：可选 `colors` 接受 1–8 个 `#rrggbb` 标题颜色。ASCII 大标题要求所选字体具备全部字形，最多 120 字符；中文可放普通文本 `tagline`（最多 240 字符），不能把像素样例的中文标题能力套到 ASCII CLI。`mixed` 保留英文大小写，其他字体转大写。
- **明确写入**：`init` 只写配置，已有文件默认拒绝覆盖；`--force` 须单独确认。`generate` 默认按当前 preset 写浅 / 深资产（ascii 为 `banner.light.svg` / `banner.dark.svg`，scene 为 [banner.light.still.png](<assets/banner/banner.light.still.png>) / [banner.dark.still.png](<assets/banner/banner.dark.still.png>)）并返回片段；只有显式 `--readme` 才维护指定已存在 `.md` 文件的受管块，块外内容保留。不要在同一文档中重复完整受管标记，包括代码示例。
- **只读检查**：`--check` 不写文件，缺失、过期或无效输入会非零退出；只有同时传入 `--readme` 才检查该文档。`generate --json` 是机器可读结果，**仍会生成图片**，不是只读模式。
- **目标边界**：`--cwd` 限定配置、输出与文档路径；拒绝根目录外路径、符号链接逃逸，以及硬链接数大于 1 的现有文件。不要为绕过错误而扩大写入范围。
- **数据而非代码**：配置不执行 JavaScript、不加载任意插件，不接受远程用户 SVG 作为 art。它也不提供恶意代码沙箱；安装工具、注册扩展或运行样例仍需信任对应代码。

字段、字体、art 与完整命令契约见[配置与运行参考](<skills/dbx-readme/references/configuration.md>)；程序化扩展与信任边界见[架构说明](<docs/architecture.md>)。CLI 的 `--help`、`presets --json`、`themes --json` 可查看当前可用能力，不修改项目。

## 给 agent 使用

可移植操作说明位于 [skills/dbx-readme/SKILL.md](<skills/dbx-readme/SKILL.md>)：

```sh
npx skills add Dianboxi/dbx-repo --skill dbx-readme
```

同仓库还提供三个技能：

- `dbx-topics`：仓库 description（中文优先）与话题标签；
- `dbx-audit`：README / docs / 目录的公开规范审计与整理计划；
- `dbx-presentation`：多个展示面的统一编排。

```sh
npx skills add Dianboxi/dbx-repo --skill dbx-topics --skill dbx-audit --skill dbx-presentation
```

安装 skill 不会自动生成横幅或修改文档。请说明目标仓库、标题、主题，以及是否授权插入文档或整理文件。默认流程先 `init` 后 `generate`，审计只读，不自动编辑文档、不提交、不推送、不发布，保留无关改动。

## 开发与研究

```sh
npm run build
npm run check
npm test

# 构建后重新生成四套 ASCII 画廊
node examples/generate-gallery.mjs
```

以上是开发命令，不代表测试或 CI 已通过。[画廊脚本](<examples/generate-gallery.mjs>)与独立样例各有自己的产物；新 renderer 通过代码实现 `BannerPreset` 并由 `PresetRegistry.register()` 注册，不从 JSON 加载插件，详见[架构说明](<docs/architecture.md>)。

- **研究**：[像素预设设计](<docs/pixel-preset-design.md>) · [工具组合调研与实测](<docs/pixel-toolchain-research.md>) · [pixelfx 画风与像素密度分析](<docs/pixelfx-art-direction-analysis.md>)。这些是设计与研究记录，不等于正式 CLI 功能清单。
- **示例**：[图片转 ASCII 与遮罩动画](<examples/image-to-ascii/README.md>) · [Scene 预设示例](<examples/scene-banner/README.md>) · [像素工坊复现](<examples/pixel-game-vfx/README.md>) · [宽幅布局与验证](<examples/pixel-game-vfx/README.md#新版宽幅-readme-构图推荐>) · [Banner Studio（ASCII / halftone 实时编辑器）](<examples/halftone-editor/README.md>)。
- **字体**：[固定 Fusion 字库、来源与覆盖范围](<examples/pixel-game-vfx/fonts/README.md>) · [OFL 1.1 全文](<examples/pixel-game-vfx/fonts/LICENSE-OFL.txt>)及其中列出的继承许可。
- **维护**：[发布检查清单](<docs/releasing.md>)（版本、`npm pack` 清单、烟测、回滚与 provenance 边界）。
- **技能**：[Agent 技能架构与触发边界](<docs/skills-architecture.md>)（`dbx-readme` / `dbx-topics` / `dbx-audit` / `dbx-presentation` 的职责分工、触发规则与渐进披露预算；四个技能均已落盘）。
- **评测**：[技能评测与回归](<evals/README.md>)（五个边界场景、机械打分器、参考执行与 CI 门禁；CI 检验流程契约，真实 agent 行为需本地跑）。

## 许可与第三方

本项目**代码**采用 [MIT License](<LICENSE>)；ASCII renderer 使用 `ascii.rest@0.4.0`（MIT），完整归属、再分发要求与商标边界见[第三方说明](<THIRD_PARTY_NOTICES.md>)。内置品牌图案可用不等于获得商标授权或官方背书。

像素原型使用的 pxl / pixelfx / Pixelbolt 及已有 Energy core 特效另有[上游声明](<examples/pixel-game-vfx/THIRD_PARTY_NOTICES.md>)，不宣称这些上游素材由本项目原创。**随仓库分发的 Fusion Pixel Font 字体数据采用 SIL OFL 1.1，不是 MIT**；应保留[字体许可与继承声明](<examples/pixel-game-vfx/fonts/README.md#source-integrity-and-license>)。仅因使用该字体生成图片，并不要求图片本身采用 OFL。
