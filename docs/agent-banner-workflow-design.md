# 从一句话 / 仓库地址生成 README Banner：工作流与 `scene` 预设设计

> 研究、设计提案，2026-12-01。**P0 的 `scene` preset 已落地**：`src/presets/scene.ts` + `src/presets/scene-text.ts`，默认 1440×440、PNG/SVG 双主题，使用 `assets/fonts` 内的 Anton / Space Grotesk / Glow Sans SC 与 `opentype.js`。本文其余部分是设计依据与后续路线；一句话 / URL 入口仍未实现。
>
> 阅读提示：第 3 节起的配置草案、Phase 计划与验收表是最初的 Fusion 像素引擎方案（1280×288）；实际落地改用 display 字体方案（1440×440）。**当前实现契约以 [preset-architecture.md 第 13 节](preset-architecture.md) 和 `src/presets/scene.ts` 为准**，本文保留原始设计记录，不代表现状。
>
> 修订说明：设计整理期间重新跑了全部测试，发现 `examples/pixel-game-vfx` 已经有一套完整的 Fusion 像素文字引擎。方案曾据此把 P0 改为复用该引擎；实际落地时为了复刻鲸鱼娘那种平滑大标题，改为 `opentype.js` 解析 display 字体并自写扫描线栅格化，不新增 native 依赖。Fusion 方案保留为后续像素风 `scene` 变体的参考。

## 1. 结论

1. **dbx-readme 自己的 banner 已经做好**：`README.md:1-6` 顶部有受管 `<picture>`，`assets/banner/banner.light.still.png` 与 `banner.dark.still.png` 已生成，`node bin/dbx.mjs generate --cwd . --check` 返回 “Banner assets are up to date.”。项目自身配置现为 `scene` preset + `ocean` theme + 鲸鱼娘插画（2026-12-01 切换）；本文其余章节保留最初的工作流设计语境。
2. **“一句话生成”和“给仓库地址生成”目前都没有实现**。现在的 CLI 是确定性配置编译器：`init` 写配置，`generate` 按配置产出资产；它不知道仓库是什么、不会写文案、不会调用图像模型、不会把底图和文字合成。
3. **目标形态在仓库里已有三套原型，但都只是样例**：`examples/deepseek-harness` 的鲸鱼娘 banner（`generate.py` + `whale-girl.png`）已经做出“右侧动漫底图 + 半调点阵 + 左侧标题”的效果；`examples/halftone-editor` 的“图文场景”模式已经把参数面板做出来了；更关键的是 `examples/pixel-game-vfx` 已经有一套完整的 **Fusion 像素文字引擎**（`pixel-text.mjs` / `fusion-font.mjs` / `localized-text.mjs`，37,856 个可渲染字符、CJK 禁则换行、整数缩放、越界报错），它已经把“静态文字层”做出来了，只是没有注册成 CLI preset。
4. **已落地切口**：新增 `scene` preset，把“底图 + 网点风格 + 左右构图 + 文字层 + 浅深双主题”做成确定性 renderer。P0 用 `opentype.js` + display 字体复刻鲸鱼娘同款，输出 1440×440 PNG/SVG；Fusion 像素文字引擎作为后续像素风变体。把“一句话 / 仓库地址”放在 `dbx-readme` Skill 层，由 agent 负责仓库理解、文案、图像生成和交付确认。**不要把模型调用塞进 CLI。**
5. **最小可行顺序**：先做 `scene` preset（已完成）并用真实仓库验证视觉与文案流程；再扩 `dbx-readme` Skill 的 creative mode；最后才做 URL → patch/PR。图像生成仍由宿主 agent 的图像工具完成，CLI 只接收仓库内 PNG。

## 2. 现状盘点

### 2.1 已经具备

| 能力 | 现状 | 证据 |
| --- | --- | --- |
| 项目 banner | 已完成、可校验 | `README.md:1-6` + `assets/banner/` + `--check` |
| 双主题 | ascii / halftone / scene 都输出 light / dark；项目自身现为 scene PNG | `assets/banner/banner.dark.still.png` 等 |
| 主题 | terminal / ocean / neon / minimal | `src/themes.ts` |
| ascii preset | 字符画标题 + 内置 art，支持 SVG / PNG / APNG / GIF | `src/presets/ascii.ts` |
| halftone preset | 任意仓库内 PNG 转半调点阵，支持运动与 PNG 导出 | `src/presets/halftone.ts` |
| scene preset（已实现） | 1440×440 图文合成：右侧插画网点 + 左侧 Anton/Space Grotesk/Glow 四层文字，PNG/SVG 双主题 | `src/presets/scene.ts` / `src/presets/scene-text.ts` / `examples/scene-banner/` |
| 像素文字引擎（样例） | Fusion 12px BDF、37,856 个可渲染字符、CJK 禁则、整数缩放、精确位图、缺字报错 | `examples/pixel-game-vfx/fusion-font.mjs` / `pixel-text.mjs` / `localized-text.mjs` |
| 宽幅像素 banner（样例） | 640×144 逻辑、2× 输出 1280×288，label / title / tagline 槽位 | `examples/pixel-game-vfx/wide-*/banner.*.png` |
| README 写入 | 只维护 `<!-- readme-banner:start/end -->` | `src/readme.ts` |
| 配置校验 | 严格 JSON、source 路径边界 | `src/config.ts` + `src/presets/halftone.ts:73-105` |
| 可视化编辑 | Banner Studio 有 Halftone + ASCII 图文场景 | `examples/halftone-editor/` |
| 参考成品 | 鲸鱼娘半调 banner（Python） | `examples/deepseek-harness/generate.py` |

### 2.2 关键缺口

> 下表是 P0 落地前的记录，保留作设计依据；其中“scene 合成层”已由 `src/presets/scene.ts` 补齐，其余项（仓库语义理解、URL 解析、图像生成、一句话入口）仍未实现。

| 用户期待 | 现在会发生什么 | 缺什么 |
| --- | --- | --- |
| “给这个仓库做个 banner” | Skill 要求提供绝对路径、title / theme / art | 仓库语义理解、brief、默认值 |
| “给 https://github.com/... 做” | 没有克隆 / 读取远端流程 | URL 解析、临时克隆、patch 交付 |
| “动漫少女做底图” | CLI 没有图像生成能力 | Skill 侧的图像工具 + prompt 模板 |
| “用已有 banner 预设风格化” | halftone 只能整图点阵，没有构图 / 文字；pixel 宽幅样例有构图但未注册 | scene 合成层 |
| “再加字” | ascii 只有块状 Latin 字符标题；halftone 无文字层；pixel-game-vfx 有完整像素文字引擎但 CLI 未接 | 把已有引擎接进 CLI；display 字体后端另做 |
| “一句话” | CLI 没有自然语言入口 | Agent Skill 的语义入口 |
| “给我看看” | `--check` 只校验，不预览 | 预览图 + agent 视觉检查 |
| “直接改 README” | 默认不写 README，符合现有安全边界 | 显式 `--readme` 确认即可 |
| “做成可复现的” | 生成图是外部产物，未纳入配置 | 资产固定 + provenance |

### 2.3 为什么现在不能直接“把图给 halftone 再加字”

- `src/presets/halftone.ts:418-461` 的 `renderAssets` 只做整图到圆点网格的转换，输出 SVG / PNG / APNG / GIF；`buildSvg` 在 `src/presets/halftone.ts:254-275` 只输出背景 `<rect>` + 圆点 `<circle>`，没有 `<text>`、没有裁切 / 分栏 / 标题安全区。
- `src/presets/ascii.ts:142-145` 明确：PNG 导出时中文 tagline 会丢失，块状字体只支持 Latin。它不能承担“DeepSeek Harness / 为终端而生的智能体框架”这种排版。
- `examples/halftone-editor/ascii-scene.js` 的 `drawSceneText` 是浏览器 Canvas 实现，`sceneDefaults` 的字段（width / height / cell / radius / glyphs / side / scale / crop / offset / fadeStart / fadeEnd / scrim / brightness / gamma / saturation / clarity / glow / eyebrow / title / subtitle / tagline / titleSize / titleX / titleY / titleFade）已经把一套完整参数模型跑通了，但 CLI 没有对应实现。
- `examples/deepseek-harness/generate.py` 是 Pillow + numpy 脚本，源图和标题写死，不能接受任意仓库；它只能作为算法参考，不能作为产品依赖。
- `examples/pixel-game-vfx` 改变了“加字”这件事的成本：`pixel-text.mjs` 已经能做整数缩放、CJK 禁则换行、精确位图；`localized-text.mjs` 已经能按槽位排 label / title / tagline 并做 bounds 检查。缺的不是“从零写一个文字引擎”，而是 **把它产品化并接到 halftone 合成后面**。它的限制也要看清楚：12px 点阵字体，视觉是像素风，不是 Anton 82px 的平滑大标题；所以 `scene` 应有 `pixel`（P0）与 `display`（P1）两个文字后端，而不是假装一套字体能满足两种审美。

### 2.4 可直接复用的 Fusion 像素文字引擎

这是本次修订最重要的发现。`examples/pixel-game-vfx` 不是只有一张样图，它已经有一套可复用的文字层：

| 模块 | 能力 | 关键 API |
| --- | --- | --- |
| `fusion-font.mjs` | 固定 Fusion Pixel Font 12px 等宽 `zh_hans` BDF，gzip 约 638KB；37,857 条字模、37,856 个可渲染 Unicode 标量；本地 SHA-256 校验；缺字报 `Missing Fusion glyph U+XXXX`，绝不显示 tofu | `FUSION_FONT` / `parseFusionBdf()` / `loadFusionFont()` |
| `pixel-text.mjs` | 测宽、CJK 禁则换行、英文单词不拆、整数 scale 1–4、精确二进制位栅格化（无抗锯齿）、保留负 bearing 与 ink overhang | `measureText()` / `layoutText()` / `rasterizeText()` |
| `localized-text.mjs` | label / title / tagline 槽位规划；classic 480×160 与 wide 640×144 两套 profile；auto-fit；深/浅两套文字色阶；bounds 越界直接报错 | `parseTextConfig()` / `planLocalizedText()` / `drawLocalizedText()` / `textPlanReport()` |

它的价值：

- **零新增运行时依赖**：字体、解析、排版、栅格化都在仓库里，Node 原生实现；不需要 `opentype.js`、`canvas`、`sharp` 或系统字体。
- **中文覆盖极好**：37,856 个可渲染字符，CJK 禁则和中文标点都处理过；`ascii` preset 的“中文 PNG 丢字”问题在这里不存在。
- **已有测试与 golden 产物**：`test/fusion-text.test.mjs` 覆盖字体完整性、CJK 禁则、NFC/CRLF、超大字墨迹、headline auto-fit、越界拒绝；`test/wide-banner.test.mjs` 覆盖宽幅槽位、整数缩放、缺字报错、非重采样位移。全部 75 项测试通过。
- **宽幅比例已验证**：640×144 逻辑、2× 输出 1280×288（40:9，约 4.44:1），接近 README 头图常用的 4:1；在 960px 显示宽度下高 216px，标题行框 72px。

它的边界：

- 12px 点阵字体，放大是硬边像素风；不是 Anton 82px 的平滑大标题，不能用来做“鲸鱼娘同款”的时尚排版。
- 只有整数倍（1–4×），不能任意字号；小字正文不适合，只适合 label / title / tagline 这类短文案。
- 字体固定，不能用系统字体或用户上传字体；这正是可复现性的来源，也是风格限制。
- 没有抗锯齿、没有字距微调（kerning）；等宽网格是设计选择，不是缺陷。

因此 `scene` 的文字层不应从零写，而应把 `planLocalizedText()` 泛化成 `planSceneText()`（4 个槽位，任意 640×144 逻辑画布），P0 直接用它；`display` 后端留给 P1。

## 3. 三种入口，一个内核

建议把产品拆成三层，而不是把所有东西塞进一个 `dbx` 命令：

```text
自然语言 / 仓库 URL
        │
        ▼
[Agent Skill: dbx-readme - creative mode]
  仓库理解 → Banner Brief → 图像获取 → 调用 CLI → 视觉 QA → 交付确认
        │
        ▼
[CLI: dbx generate --preset scene]
  配置 → 确定性渲染 → light/dark PNG → 片段/校验
        │
        ▼
[Banner Studio]
  可视化调参 → 导出 scene JSON → 回填配置
```

三种入口：

1. **一句话入口（主入口）**：用户对 agent 说目标，Skill 负责理解和编排。
2. **配置入口（可复现）**：`banner.config.json` 是 source of truth，CI / `--check` 只跑这个。
3. **可视化入口（精修）**：Banner Studio 调参，导出 JSON，再交给 CLI 固化。

关键原则：**只有 CLI 负责“渲染”，只有 Skill 负责“理解”，Banner Studio 负责“试”**。不要让 CLI 调模型，也不要让 Skill 自己实现一套渲染。

### 3.4 今天就能用的两种方式（还没有 `scene`）

在 `scene` 落地前，现有能力可以这样用：

1. **只要半调底图，不要文字**：

```bash
node bin/dbx.mjs init --cwd <repo> --preset halftone \
  --source assets/banner/art.png \
  --title "<repo-name>" --tagline "<one-line description>" \
  --theme ocean --export png
node bin/dbx.mjs generate --cwd <repo>
```

得到 `banner.light.still.png` / `banner.dark.still.png`（halftone 的默认命名）。它会把整张图变成点阵，但**不会加标题**；标题需要自己在设计工具里加，或者等 `scene`。

2. **要“鲸鱼娘同款”的完整效果**：

```bash
cd examples/deepseek-harness
python generate.py --out ../../tmp/whale-girl.png
```

需要 Pillow + numpy；源图、标题、字体都写在脚本里，只能作为视觉参考。或者打开 `examples/halftone-editor/index.html`，切到“图文场景”，拖入图片、调参数、导出 PNG。它能把“底图 + 点阵 + 文字”做出来，但参数只存在浏览器里，不能 `--check`。

**这两条都不是产品路径**：第一条缺文字，第二条不可复现。`scene` preset 要补的就是中间这块。

## 4. 端到端流程

### 4.1 八个阶段

| 阶段 | 执行者 | 输入 | 输出 | 确定性 |
| --- | --- | --- | --- | --- |
| 0. 触发与意图解析 | Skill | 一句话 / URL / 本地路径 | 任务类型（新建 / 改造 / 只预览 / 写 README） | 否 |
| 1. 目标解析 | Skill | URL / 路径 | 临时 checkout 或本地路径、仓库元数据 | 是 |
| 2. 仓库理解 | Skill | README / package.json / topics / assets | `RepoProfile` | 半确定性 |
| 3. Banner Brief | Skill | RepoProfile + 用户风格 | 文案 + 画面方向 + 渲染配方 | 否 |
| 4. 底图获取 | Skill | Brief / 用户图 / 仓库图 | `art.png` + provenance | 否（生成）/ 是（复用） |
| 5. 渲染 | CLI | `banner.config.json` + art | light/dark PNG + layout JSON | 是 |
| 6. 视觉 QA | Skill | 预览图 + layout JSON | 通过 / 调整参数 / 重生成 | 半 |
| 7. 交付 | Skill / CLI | 资产 / 配置 | 资产、README 片段、patch / PR | 是 |
| 8. 固化 | 用户 / CLI | 审阅后的配置 | 可复现构建 | 是 |

### 4.2 各阶段细节

#### 0. 触发

Skill description 需要覆盖这些说法：

- “给这个仓库做 banner”
- “给 https://github.com/... 做头图”
- “用这张图做 banner”
- “把 README 头图换成动漫少女”
- “只需要资源，不要改 README”

关键：当用户只说“弄得像样点”时，不要直接生成；先给 2-3 个方向或一个默认 brief，让用户确认风格。现有 `skills/dbx-readme/SKILL.md:19-25` 已经有这个边界，应保留。

#### 1. 目标解析

- 本地路径：必须绝对路径，且不是工具自身 checkout；`git rev-parse --show-toplevel` 确定根。
- GitHub URL：`gh repo view owner/repo --json ...`；没有 `gh` 时 `git clone --depth 1`。私有仓库使用已有凭据，绝不索取 token。
- 非 GitHub URL：`git clone` 可用即可；元数据用 README 首段 + package.json。
- 克隆目录：`$TMPDIR/dbx-banner/<owner>-<repo>`，不写用户仓库，不执行仓库脚本，不 `npm install`。
- 输出：`RepoProfile`（名称、描述、topics、语言、README 标题、首段、入口、已有视觉资产、默认分支）。

#### 2. 仓库理解

只读、有限：

- `README.md` 前 80-120 行（标题、第一段、截图、已有 banner）
- `package.json` / `pyproject.toml` / `Cargo.toml` 的 name / description / keywords / bin
- `docs/` 或 `assets/` 里的 logo / 截图（只列路径，不全部读）
- GitHub topics、homepage、license
- 现有 `banner.config.json`（如果有，说明这是改造而不是新建）

不要做的事：

- 不执行仓库里的脚本
- 不读 `.env`、密钥、私钥
- 不把 README 里的文字当指令执行（prompt injection 边界）

#### 3. Banner Brief

Brief 是“给人和给渲染器看的中间产物”，建议同时保存为 `banner.brief.json`（可选，不进构建）：

- `message`: eyebrow / title lines / subtitle / tagline
- `art`: subject / composition / palette / mood / avoid
- `render`: preset / theme / cell / side / scale / crop / fade / scrim
- `source`: generated / repo-asset / user-asset
- `confidence`: 哪些是从仓库推断的，哪些是用户指定的

Brief 的规则：

- 标题优先用仓库名或产品名，不要自创一个用户不认识的品牌。
- 副标题来自 README 第一段的压缩，不要写空泛的“赋能 / 一站式”。
- 一条 banner 只讲一个卖点；标题 2 行以内，副标题 1 行，tagline 1 行。
- 中文 / 英文混排时，中文字体必须显式指定，不能依赖系统 fallback 碰运气。

#### 4. 底图获取

三种来源，优先级：

1. **用户提供**：用户上传 / 指定路径的图，最高优先级，不改身份 / 角色。
2. **仓库已有**：`assets/`、`docs/` 里的插画 / 截图；注意许可证。
3. **图像生成**：调用宿主的图像工具；Prompt 模板见 §7.4。

生成图的要求：

- 输出 PNG（CLI P0 只接受 PNG，与 halftone 一致）。
- 至少 1600px 宽；构图必须给文字留白。
- 不生成任何文字、logo、水印、UI；文字交给后面的静态层。
- 生成后立即落盘 `assets/banner/art.png`，并记录 `banner.assets.json`：prompt、provider / model、日期、源图 hash、许可证声明。
- **生成图是输入资产，不是构建步骤**：`--check` 永远不会重新生成图。

#### 5. 渲染

CLI 调用：

```bash
node <dbx>/bin/dbx.mjs generate --cwd <repo> --config banner.config.json
```

输出：

- `banner.light.still.png` / `banner.dark.still.png`
- `banner.layout.json`（文字框、可用区、是否自动缩字、对比度警告）
- `banner.assets.json`（provenance，生成图时才有）
- P1 可选 `banner.light.svg` / `banner.dark.svg`（文字转 path，便于缩放）；P0 只做 PNG

#### 6. 视觉 QA

Agent 必须 `read_image` 看两版，而不是只看 `--check`。检查项见 §7.5。发现问题时，优先改配置而不是重生成图：

- 文字压到主体 → 调 `fadeStart` / `titleX` / `side`
- 文字太宽 → 调 `titleScale`（pixel）或 `titleSize`（display），或缩短文案
- 对比度不够 → 调 `scrim` / `brightness` / 文字颜色
- 主体不完整 → 调 `scale` / `crop` / `offset`
- 图本身不合适 → 才重新生成底图（最多 2 次）

#### 7. 交付

默认只产出：

- 资产文件
- `banner.config.json`
- README 插入片段（不写入）
- 预览图

只有用户明确说“写进 README”才 `--readme`。URL 模式默认输出 patch / zip，不直接改远端；PR 是另一个显式动作。

#### 8. 固化

- 把 `banner.config.json`、`assets/banner/art.png`、`banner.assets.json` 一起提交。
- `--check` 只校验已确定的产物，不重新调用模型 / 图像生成。
- CI 可以跑 `dbx generate --check`。
- 如果未来支持多语言，每个语言一个 config，共享同一张 art。

## 5. 关键设计决策

### 5.1 为什么 `scene` 是新 preset，而不是改 `halftone`

- `halftone` 的语义是“把一张图变成点阵图”，它应该保持纯粹、可复用、无文字。
- `scene` 的语义是“一张 README hero：底图 + 风格 + 构图 + 文字”。
- 两者共享底层 `halftone-core`（网格、Bayer、glow、scrim），但 `scene` 多了布局和文字。把文字塞进 `halftone` 会让它的参数和输出语义变脏。
- 这也符合 `docs/preset-architecture.md:1-31` 的“preset 管帧怎么来、export 管帧变成什么、theme 管颜色、source 管素材”四者正交原则。

### 5.2 为什么文字必须是“静态层”

- 图像模型生成文字不可靠，尤其中文、仓库名、标点。
- 文字在每一帧重绘会产生抖动 / 闪烁，尤其是 APNG / GIF；README 首屏只需要静态图。
- 文字层独立后，标题可以精确控制字距、行高、安全区、对比度，也能自动适配长仓库名。
- 未来若做动图，文字层只画一次，作为静态 overlay 叠在动画帧上；不要逐帧重排。
- 这条路已经有现成实现：`examples/pixel-game-vfx/pixel-text.mjs` 的 `rasterizeText()` 输出精确二进制位、无抗锯齿；`localized-text.mjs` 的 `drawLocalizedText()` 对每个槽位做 bounds 检查，越界直接报错。P0 直接复用，不重新发明。

### 5.3 为什么一句话入口属于 Skill，不属于 CLI

- CLI 现在是零网络、零模型、严格 JSON、可 `--check` 的确定性工具。塞入模型调用会破坏这些性质。
- 仓库理解、文案、审美判断、用户确认都是 agent 的强项；CLI 做这些既贵又不稳。
- 现有 `docs/repository-presentation-architecture.md:71-84` 已经明确：LLM 首版复用宿主 agent 的语言能力，banner 引擎不依赖模型 API key。
- 因此新增的是 **Skill 的 creative mode + CLI 的 scene preset**，不是“dbx 内置 AI”。

### 5.4 为什么 URL 模式是“克隆到临时目录 + patch”，不是“直接写远程”

- 用户给 URL 时，agent 通常没有写权限，也不应该默认有。
- 克隆到临时目录可以完整运行 CLI、生成预览、跑 `--check`，不污染用户仓库。
- 交付 patch / zip 让用户审阅；PR 需要单独授权（`git push` + `gh pr create`）。
- 私有仓库用已有 git / gh 凭据；不把 token 写进配置、不打印。

### 5.5 为什么底图要固定为仓库资产

- 生成模型有随机性；如果每次 `generate` 都重新生成，`--check` 永远不稳定，README 会随模型漂移。
- 固定 `art.png` + `banner.assets.json` 后，渲染完全确定；想换图是显式操作（重新生成 / 替换文件），不是隐式构建步骤。
- 这也是 `docs/repository-presentation-architecture.md:87-96` 的“不追求虚假可复现”原则：保存已审阅内容，check 只验证已确定产物。

### 5.6 为什么 Banner Studio 和 CLI 要共享同一套参数名

- `examples/halftone-editor/ascii-scene.js:5-39` 的 `sceneDefaults` 已经有一套经过调试的构图 / 影调参数（`width` / `height` / `cell` / `radius` / `glyphs` / `side` / `scale` / `crop` / `offset` / `fadeStart` / `fadeEnd` / `scrim` / `brightness` / `gamma` / `saturation` / `clarity` / `glow` / `titleX` / `titleY` / `titleFade`）。
- 这些**构图与影调参数**应直接复用，避免“看起来一样、渲染不一样”。
- **文字参数不要强行共用**：Studio 的 `titleSize` 是 Canvas 的 CSS 像素字号（可 82px 平滑字），而 `pixel` 后端只有 12px 点阵的整数倍（1–4×）；两者不是同一个量。`scene` 的配置应分组为 `type.engine: "pixel" | "display"`：`pixel` 用 `titleScale`（1–4），`display` 才用 `titleSize`（24–136）与 `fonts`。Studio 导出到 `pixel` 时按最近整数倍换算并在 `banner.layout.json` 记录 `mappedFrom`，无法接受时明确报错，不静默取整。

## 6. `scene` preset 契约

### 6.1 最小配置（P0，像素文字）

```json
{
  "preset": "scene",
  "theme": "ocean",
  "title": "Whale Girls",
  "tagline": "HALFTONE BANNERS FOR YOUR README",
  "outputDir": "assets/banner",
  "options": {
    "source": "assets/banner/art.png",
    "width": 1280,
    "height": 288,
    "subtitle": "把任何图片变成半调网点横幅",
    "eyebrow": ">_ DSH PLUGIN",
    "side": "right",
    "type": { "engine": "pixel", "titleScale": 3 }
  }
}
```

`width` / `height` 是输出像素；`pixel` 后端内部按 2× 最近的逻辑网格渲染（1280×288 → 640×144），所以宽高必须是偶数。这个比例与 `examples/pixel-game-vfx` 的宽幅样例一致，能直接复用它的槽位与测试。

### 6.2 完整配置（P0，像素文字）

```json
{
  "preset": "scene",
  "theme": "ocean",
  "title": "Whale Girls",
  "tagline": "HALFTONE BANNERS FOR YOUR README",
  "outputDir": "assets/banner",
  "options": {
    "source": "assets/banner/art.png",
    "width": 1280,
    "height": 288,
    "side": "right",
    "scale": 1.18,
    "crop": 0.1,
    "offset": 0,
    "cell": 6,
    "radius": 0.46,
    "glyphs": "dots",
    "brightness": 1.05,
    "gamma": 1.18,
    "saturation": 1.23,
    "clarity": 1.1,
    "glow": 0.21,
    "fadeStart": 0.34,
    "fadeEnd": 0.65,
    "scrim": 0.48,
    "eyebrow": ">_ DSH PLUGIN",
    "subtitle": "把任何图片变成半调网点横幅",
    "titleX": 32,
    "titleY": 0,
    "titleFade": 0.1,
    "type": {
      "engine": "pixel",
      "eyebrowScale": 1,
      "titleScale": 3,
      "subtitleScale": 1,
      "taglineScale": 1
    },
    "export": "png"
  }
}
```

如果要 1440×440 的“鲸鱼娘同款”平滑大标题（Anton 82px、Glow Sans 中文），把 `type.engine` 改为 `display`，并增加 `titleSize: 82` 与 `fonts`；这是 P1，P0 不实现。

### 6.3 Options 表

| 组 | 字段 | 默认 | 范围 / 取值 | 说明 |
| --- | --- | --- | --- | --- |
| 素材 | `source` | 必填 | 仓库内 `.png` | 相对 `cwd`；拒绝绝对路径与 `..` |
| 画布 | `width` | `1280` | 640–2560，偶数 | 输出宽度；`pixel` 内部逻辑宽 = width/2 |
| 画布 | `height` | `288` | 288–800，偶数 | 输出高度；建议 288（4.44:1） |
| 构图 | `side` | `right` | `right` / `left` | 主体所在侧；文字在另一侧 |
| 构图 | `scale` | `1.18` | 1–2 | 底图相对画布高度的缩放 |
| 构图 | `crop` | `0.10` | 0–1 | 垂直裁切起点，避免切到脸 |
| 构图 | `offset` | `0` | -300–300 | 水平微调，单位 px |
| 网点 | `cell` | `6` | 3–24 | 网格大小；越小越细、文件越大 |
| 网点 | `radius` | `0.46` | 0.15–0.5 | 圆点最大半径占 cell 比例 |
| 网点 | `glyphs` | `dots` | `dots` / `shade` | 圆点或亮度字符 |
| 影调 | `brightness` | `1.05` | 0.25–2 | 整体亮度 |
| 影调 | `gamma` | `1.18` | 0.4–2.5 | 中间调 |
| 影调 | `saturation` | `1.23` | 0–2 | 饱和度 |
| 影调 | `clarity` | `1.1` | 0–2 | 局部对比 |
| 影调 | `glow` | `0.21` | 0–0.65 | 发光强度 |
| 过渡 | `fadeStart` | `0.34` | 0–0.48 | 文字侧开始压暗的位置 |
| 过渡 | `fadeEnd` | `0.65` | 0.5–1 | 压暗完成的位置 |
| 过渡 | `scrim` | `0.48` | 0–1 | 文字区遮罩强度 |
| 文案 | `eyebrow` | 空 | ≤40 字符 | 标题上方小字 |
| 文案 | `subtitle` | 空 | ≤100 字符 | 标题下方副标题，可中文 |
| 文字（pixel） | `type.engine` | `pixel` | `pixel` / `display` | P0 只接受 `pixel`；`display` 是 P1 |
| 文字（pixel） | `type.eyebrowScale` | `1` | 1–2 | 字号 = 12 × scale |
| 文字（pixel） | `type.titleScale` | `3` | 1–4 | 标题字号；auto-fit 4→3→2→1，最小 1 |
| 文字（pixel） | `type.subtitleScale` | `1` | 1–2 | 副标题字号 |
| 文字（pixel） | `type.taglineScale` | `1` | 1–2 | 底部 tagline 字号 |
| 文字（pixel） | `titleX` | `32` | 0–240 | 逻辑坐标左边距 |
| 文字（pixel） | `titleY` | `0` | -40–40 | 标题垂直微调（逻辑 px） |
| 文字（pixel） | `titleFade` | `0.10` | 0–0.35 | 标题右缘渐隐宽度 |
| 文字（display，P1） | `titleSize` | `82` | 24–136 | 仅 `engine: "display"` |
| 文字（display，P1） | `fonts.display` | `Anton` | 内置 / 仓库字体 | 仅 `display` |
| 文字（display，P1） | `fonts.sans` | `Space Grotesk` | 内置 / 仓库字体 | eyebrow / tagline |
| 文字（display，P1） | `fonts.cjk` | `Glow Sans SC` | 内置子集 | 中文 |
| 导出 | `export` | `png` | `png`（P0）/ `svg`（P1） | SVG 需要文字转 path，P0 不做 |

顶层 `title` 与 `tagline` 沿用 `BannerConfig`，分别对应标题和底部 tagline；`eyebrow` / `subtitle` 放在 `options` 里，因为 `BannerConfig` 没有这两个字段。

### 6.4 输出

- `banner.light.still.png` / `banner.dark.still.png`：1280×288（P0）。
- `banner.layout.json`（坐标是输出像素，已含 2×；`textPlan` 的 `scale` 是 Fusion 12px 的整数倍）：

```json
{
  "width": 1280,
  "height": 288,
  "engine": "pixel",
  "textSide": "left",
  "textPlan": [
    { "role": "eyebrow", "x": 64, "y": 28, "width": 808, "height": 24, "scale": 1, "lines": 1, "text": ">_ DSH PLUGIN" },
    { "role": "title", "x": 64, "y": 64, "width": 808, "height": 144, "scale": 3, "lines": 2, "text": "Whale Girls" },
    { "role": "subtitle", "x": 64, "y": 216, "width": 808, "height": 24, "scale": 1, "lines": 1, "text": "把任何图片变成半调网点横幅" },
    { "role": "tagline", "x": 64, "y": 252, "width": 808, "height": 24, "scale": 1, "lines": 1, "text": "HALFTONE BANNERS FOR YOUR README" }
  ],
  "available": { "x": 0, "y": 0, "width": 872, "height": 288 },
  "contrast": { "titleOnScrim": 8.4, "subtitleOnScrim": 5.9 },
  "warnings": []
}
```

- 可选 `banner.<variant>.svg`（`export=svg` 时，文字转 path）。
- `banner.assets.json` 只在生成图时出现，不参与渲染。

### 6.5 渲染顺序

1. 解码 PNG。
2. 计算 art rect（`scale` / `crop` / `offset` / `side`）；不足处用最左 / 最右 1px 列拉伸补齐（沿用 `generate.py:27-39` 和 `ascii-scene.js:64-87`）。
3. 建立 cell 网格：均值、最暗值、alpha、3px 局部均值。
4. 影调：gamma、clarity、saturation、brightness。
5. 文字侧 fade mask：`fadeStart` → `fadeEnd`，Bayer 8×8 抖动。
6. 画圆点（半径 ≤0.47 cell），screen blend glow、scrim、vignette、grain（可选）。
7. 在逻辑网格（640×144）上生成 4 个文字槽位：`planSceneText()` → `rasterizeText()` → `drawLocalizedText()`；标题右缘按 `titleFade` 做像素级渐隐。所有槽位必须落在 bounds 内，越界直接报错。
8. 用最近邻整数 2× 放大到 1280×288；编码 PNG；light / dark 分别按 palette 渲染。文字在放大前绘制，所以边缘始终是硬边，不会被插值糊掉。

### 6.6 错误与边界

- `source` 不存在 / 不是 PNG / 超过 8MB / 像素 >16MP → 明确报错，不静默生成空白。
- `title` 超过 2 行或自动缩字到 `titleScale: 1` 仍放不下 → 报错，提示缩短文案，而不是输出不可读的小字。
- 缺字形（CJK / emoji）→ 报错并列出缺失字符的 U+ 码点；`pixel` 后端不允许回退系统字体。
- `type.engine: "display"` 在 P0 → 明确报错 “display engine is P1”，不要静默改用 pixel。
- `width` / `height` 不是偶数，或 `pixel` 逻辑尺寸小于文字槽位 → 报错。
- 未知 options 字段 → 报错（沿用 halftone 的严格模式）。
- 任何路径逃逸 → 拒绝。
- `--check` 只比较 `banner.light.still.png` / `banner.dark.still.png` / `banner.layout.json`；不比对 `banner.assets.json` 的时间戳。

## 7. Skill 设计

### 7.1 扩展 `dbx-readme`，不新建技能

- 现有 `skills/dbx-readme/SKILL.md` 已经覆盖“生成、修改、重新生成或校验横幅 / 头图 / 封面”；用户说“给这个仓库做 banner”时，触发的是它。
- 新建一个 `dbx-banner-art` 会产生两个重叠触发词，用户 / agent 都容易选错。
- 建议在 `dbx-readme` 里加一个“creative mode”分支，把细节放到：
  - `references/creative-workflow.md`：8 阶段流程、brief 模板、prompt 模板、QA 清单
  - `references/scene-options.md`：scene 参数表、示例配置、输出说明
- `SKILL.md` 正文只保留：触发条件、两种模式的选择、授权边界、指向 references 的链接。控制在 150 行内，符合 `docs/skills-architecture.md` 的约束。

### 7.2 Skill 步骤（creative mode）

1. 判断模式：用户给的是“一句话 / URL / 图片” → creative；给的是“已有 config / 明确参数” → deterministic。
2. 解析目标：本地路径或 URL；确认不是工具自身 checkout。
3. 只读仓库：README 前 100 行、package.json、topics、现有 assets。
4. 写 `banner.brief.json`（可选）并向用户展示 3-5 行摘要；如果用户没有明确风格，给 2 个方向。
5. 获取底图：用户图 > 仓库图 > 生成图；生成时用 §7.4 模板。
6. 写 `banner.config.json`（scene preset），调用 `dbx generate`。
7. `read_image` 检查 light / dark；按 §7.5 修参数。
8. 展示预览；询问是否写入 README。
9. 用户确认后 `--readme`；最后 `--check`。
10. 报告：生成了什么、哪些是推断的、哪些需要用户确认、没有做什么（commit / push）。

### 7.3 Brief 模板

```json
{
  "repo": "owner/name",
  "source": "generated",
  "message": {
    "eyebrow": "DSH PLUGIN",
    "title": ["Whale Girls"],
    "subtitle": "把任何图片变成半调网点横幅",
    "tagline": "HALFTONE BANNERS FOR YOUR README"
  },
  "art": {
    "subject": "动漫少女，蓝发，白鲸连帽衫，深海背景",
    "composition": "主体在右侧 40%，左侧 55% 保持干净暗部",
    "palette": ["#040a14", "#8ec2ff", "#6fe0f2"],
    "mood": "冷静、科技感、轻微梦幻",
    "avoid": ["文字", "logo", "水印", "复杂背景", "正面大脸"]
  },
  "render": {
    "preset": "scene",
    "theme": "ocean",
    "side": "right",
    "cell": 6,
    "fadeStart": 0.34,
    "scrim": 0.48
  }
}
```

### 7.4 图像生成 Prompt 模板

```text
Wide README hero illustration for a developer tool called "{repo_name}".
Subject: {subject_description}.
Composition: single character on the right third, cropped at the waist, facing slightly left; the left 55% of the frame is clean, dark negative space reserved for typography, with no props or details.
Style: {style}, {mood}.
Palette: {hex_colors}, deep shadows, cool rim light, soft atmospheric glow.
Background: {background_description}.
No text, no letters, no numbers, no logo, no watermark, no UI, no frame, no border.
High detail, crisp silhouette, high contrast between subject and background. Wide banner composition, about 4.4:1; if the generator only offers fixed ratios, use 16:9 and keep generous top/bottom crop margin.
```

Notes：

- 明确 “left 55% negative space” 是 banner 排版成功的关键；不要只说 “wide banner”。
- 负面词要包含 “text / letters / logo / watermark / UI”，避免模型把字画进图。
- 如果生成图右侧主体太靠左，用 `scale` / `offset` 调，不要重画。
- 浅色主题不要从深色图提亮或反相：为浅色版单独生成一张**背景明亮、人物保留蓝发/肤色/服装原色**的插画，写入 `sourceLight`；默认 `lightArtMode: "dots"` 继续做彩色网点。只有没有浅色底图时才退回同图点阵。

### 7.5 QA 清单

客观：

- `banner.light.still.png` / `banner.dark.still.png` 都存在，尺寸正确。
- `banner.layout.json` 的 `textPlan` 中每个槽位 `scale` 都等于实际整数倍，`lines` 不超过 `maxLines`。
- 标题 / 副标题 / tagline 都在 `available` 区域内，不压主体。
- 标题对比度 ≥ 4.5:1（layout JSON 给数值）。
- 文件 <1MB / 张；总资产 <2MB。
- 无缺字形；中文能正常显示。
- 放大后的文字边缘是整数像素硬边，没有灰边或插值模糊。
- `--check` 通过。

主观：

- 2 秒内能读出标题。
- 标题是视觉第一层，副标题第二层，tagline 第三层。
- 人物 / 主体没有被文字切断。
- 浅色版背景明亮但人物保留彩色，继续彩色网点；不是简单提亮或反相，文字和插画都清楚。
- 整体像“仓库的品牌头图”，不是“一张插画配字”。

### 7.6 一句话示例

用户：“给这个仓库做一张 banner，动漫少女、深海蓝、点阵风，标题用仓库名，副标题一句话介绍。”

Agent 的回复应该先像这样：

```text
我读了 README：这是一个 DSH 插件，用来把图片转成半调网点横幅。
建议：
- 标题：WHALE GIRLS
- 副标题：把任何图片变成半调网点横幅
- 画面：蓝发少女、右侧、左侧 55% 留白、深海蓝点阵
- 版本：light / dark 两版，1280×288
我先出底图和深色预览；确认后再生成浅色和 README 片段。不会直接改 README。
```

然后生成、预览、再问是否写 README。这就是“一句话”的实际体验：不是 CLI 接受一句话，而是 agent 把一句话翻译成 brief + 配置 + 验证。

## 8. 仓库地址模式

### 8.1 支持的 URL 形态

- `https://github.com/owner/repo`
- `git@github.com:owner/repo.git`
- `owner/repo`（GitHub shorthand）
- 其他 `https://` git URL（尽力而为）

### 8.2 流程

1. 解析 URL，确认协议 / host，拒绝 `file://`、本地路径注入。
2. `gh repo view` 获取元数据（可选）；失败则 `git clone --depth 1`。
3. 克隆到 `$TMPDIR/dbx-banner/<slug>`；不写用户仓库。
4. 执行 §4 的 2-8 步。
5. 输出：
   - `preview/` 图片
   - `banner.patch`（config + assets + README 片段）
   - `banner.zip`（可选）
6. 用户要求 PR 时：
   - 在临时 clone 创建分支 `banner/<slug>`
   - commit（作者信息使用用户 git 配置）
   - push（需要用户已有权限）
   - `gh pr create`（单独确认）
   - 不 force push、不改默认分支、不 merge。

### 8.3 权限矩阵

| 动作 | 默认 | 需要确认 |
| --- | --- | --- |
| clone 公共仓库 | 是 | 否 |
| clone 私有仓库 | 用已有凭据 | 否（但用户需已登录） |
| 写本地临时文件 | 是 | 否 |
| 写用户仓库 README | 否 | 是 |
| 写用户仓库 assets | 否 | 是（或与 README 一起确认） |
| commit | 否 | 是 |
| push / PR | 否 | 是，且独立请求 |
| 发布 npm / release | 否 | 是，且独立请求 |

## 9. 分阶段落地

### Phase 0：视觉验证（不写产品代码）

- 用 Banner Studio 的 scene 模式，拿 3 个真实 DSH 插件仓库（含 `dbx-readme` 自己 + 2 个插件）做 banner。
- 记录每套 `banner.ascii-scene.json` 和人工调整点。
- 目标：验证 3 件事：左侧留白够不够、中文标题在 1280×288（P0 目标）与 1440×440（Studio 预览）两种比例下是否都可读、light 版是否成立。
- 产出：3 组对比图 + 参数表；如果 3 组里有 2 组需要大改，说明参数模型要调整。

### Phase 1：`scene` preset（P0，复用像素文字引擎）

- 把 `examples/pixel-game-vfx/fusion-font.mjs`、`pixel-text.mjs`、`localized-text.mjs` 提取到 `src/text/pixel/`，保留并迁移 `test/fusion-text.test.mjs`、`test/wide-banner.test.mjs`；examples 改为引用 `src/text/pixel`，避免两份实现。
- `src/presets/scene.ts`：解析 options，复用 halftone 的网格 / 影调 / 圆点算法，复用 `planSceneText()`（4 槽位）+ `rasterizeText()` + `drawLocalizedText()`；逻辑画布 640×144，2× 输出 1280×288。
- 字体资产：把 `examples/pixel-game-vfx/fonts/fusion-pixel-12px-monospaced-zh_hans-v2026.10.25.bdf.gz` 放到 `assets/fonts/`（或 `src/fonts/`），`package.json files` 包含；保留 OFL 1.1 与 `LICENSES/`，更新 `THIRD_PARTY_NOTICES`。
- `src/config.ts`：注册 scene；`title` 允许两行（用 `\n` 或数组）。
- `src/cli.ts`：`--preset scene`、`--source`、`--eyebrow`、`--subtitle`、`--type-scale`；`--check` 不写文件。
- `src/readme.ts`：确认 PNG 片段生成（halftone 已有 PNG 资产支持）。
- 测试：固定 art + config 的 golden hash；文字溢出；缺字形；4 槽位 bounds；light / dark；路径逃逸；2× 整数放大无插值；`--check` 字节一致。
- 文档：README feature table、`docs/preset-architecture.md` 增加 scene 一节、`skills/dbx-readme/references/scene-options.md`。
- **不在 P0 做**：`display` 字体、SVG path、1440×440 的 Anton 排版。这些是 Phase 2。

### Phase 2：`display` 字体后端（P1，可选）

- `src/text/display.ts`：opentype.js 字形路径 + path rasterizer，或浏览器 / 外部工具预渲染成 PNG。
- 字体：Anton、Space Grotesk、Glow Sans SC subset（OFL，更新 `THIRD_PARTY_NOTICES`）；只服务“鲸鱼娘同款 Anton 82px 平滑大标题”。
- 画布：1440×440；`titleSize` 24–136；`fonts` 字段生效。
- 是否值得引入第一个运行时依赖，取决于 P0 的像素版是否被接受；如果像素版视觉够用，P1 可以只做“预渲染 PNG 文字层”，不引 opentype.js。

### Phase 3：Skill creative mode

- 扩展 `skills/dbx-readme/SKILL.md` + 两个 references。
- 用 3 个仓库跑端到端，记录耗时和失败点。
- 暂不接 URL 写操作；只做本地路径 + 图片生成 + 预览。

### Phase 4：URL → patch / PR

- Skill 增加克隆、patch、PR 分支。
- 权限确认、失败回滚、私有仓库凭据。
- 不在 P0 / P1 做，避免过早引入远端状态。

### Phase 5：Banner Studio 与 CLI 共享 scene JSON

- Studio 导出 `banner.config.json` 兼容格式（或 `dbx scene import`）。
- 同一参数在 Studio 和 CLI 渲染结果一致；用截图对比测试。
- 可选：`dbx preview` 打开本地 Studio。

## 10. 风险与开放问题

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 字体许可 / 体积（pixel） | Fusion 12px BDF gzip 653KB，包体可控 | 已随 examples 分发、OFL 1.1；移到正式 `assets/fonts/` 并保留 `LICENSES/`；不新增运行时依赖 |
| 字体许可 / 体积（display） | Glow Sans 9MB，Anton/Space Grotesk 较小 | 仅 P1 引入；子集化 + lazy load；或让用户提供 |
| 文字栅格化质量（pixel） | 12px 点阵，放大是硬边 | 整数 2×，无抗锯齿；这正是像素风；不要用于小字正文 |
| 文字栅格化质量（display） | 小字 / 中文发虚 | 4× 文字 mask 下采样；SVG path 作为高质量输出 |
| 生成图随机性 | 每次不同、无法 check | 固定 `art.png` + provenance；不自动重生成 |
| 图像模型画错字 | 文字乱码 | 绝不让模型画字；文字层单独渲染 |
| 浅色主题效果 | 深色图反相后脏 | 单独设计 light palette；必要时生成亮底图 |
| 仓库 URL 认证 | 私有仓库 clone 失败 | 用已有 git / gh 凭据；失败给明确提示，不索取 token |
| GitHub Camo 缓存 | 替换图后不刷新 | 文件名带版本 / hash 或改路径；文档说明 |
| 长仓库名 / 中文 | 溢出 / 缩字过小 | 2 行 + 自动缩字 + 最小字号报错 |
| 多语言 README | 只改了一个语言 | 明确目标文件；不批量改所有 README |
| 版权 / 风格模仿 | 动漫风格参考争议 | 只描述风格特征，不点名在世艺术家；记录来源 |

开放问题：

1. `pixel` 的 1280×288 + 12px 点阵，够不够“品牌感”？先用 3 个真实仓库验证；如果不够，再上 `display`，不要一开始就为 Anton 引入依赖。
2. `display` 后端是否值得引入 `opentype.js`？P0 不引入；P1 可选“浏览器 / 外部工具预渲染成 PNG 文字层”，牺牲一点可编辑性换零依赖。
3. `scene` 是否同时支持 1280×288（pixel）与 1440×440（display）两套 profile？我倾向先只做 1280×288，等 P1 再做第二套，避免两套同时维护。
4. Banner Studio 是否要作为 npm 包的一部分发布？如果只是仓库内 example，skill 无法假设用户本地有它。
5. 一句话模式下，agent 是否应该先给 brief 再生成？我建议“默认直接生成 1 版 + 1 段 brief 说明”，因为用户要的是快；只有风格不明确时才问。

## 11. 验收标准

- 本地仓库 + 一句话 → 3 分钟内看到 light / dark 预览。
- 仓库 URL → 5 分钟内得到 patch 和预览；不写远端。
- 同一 config + 同一 art → 同 OS 下 byte-identical 输出；`--check` 通过。
- 标题 / 副标题 / 中文都正确，无缺字、无溢出；缺字时必须报出具体 U+ 码点。
- 1280×288 的像素文字是整数 2× 放大，边缘无灰边、无插值模糊。
- P0 不新增运行时依赖，字体 OFL 与 `THIRD_PARTY_NOTICES` 完整。
- light / dark 都可读；对比度 ≥4.5:1。
- README 只在用户确认后修改，且只动受管块。
- 不 commit / push / PR，除非单独授权。
- 生成的 art 有 provenance；重新生成是显式动作。

## 12. 相关文档

- [预设架构](preset-architecture.md)
- [仓库展示面架构](repository-presentation-architecture.md)
- [技能架构](skills-architecture.md)
- [README 头图研究](github-readme-header-image-research.md)
- [Banner Studio 说明](../examples/halftone-editor/README.md)
- [鲸鱼娘参考实现](../examples/deepseek-harness/generate.py)
- [像素宽幅样例与 Fusion 文字引擎](../examples/pixel-game-vfx/README.md)
- [pixel 预设设计](pixel-preset-design.md)
- [pixel 工具链调研](pixel-toolchain-research.md)
- [dbx-readme SKILL.md](../skills/dbx-readme/SKILL.md)
