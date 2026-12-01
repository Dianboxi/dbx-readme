# 预设与导出架构（preset × export）

状态：P0–P3 已实现并接入 CLI（2026-11-27）。以下保留设计决策与实现说明。

本文定义两件互相正交的事：**preset（怎么生成帧/内容）** 与 **export（帧被编码成什么文件、以什么载体交付）**。它记录设计边界，不改现有 `ascii` 预设的行为，也不把样例脚本当成已注册的 CLI 能力。像素预设的状态变更见 [pixel-preset-design.md](pixel-preset-design.md)（已退役、仅存档）。核心接口现状与信任边界见 [architecture.md](architecture.md)。

## 1. 结论

1. **两轴正交**
   - `preset` 决定「怎么把素材变成内容」；现有 `ascii`，拟新增 `halftone`；`pixel` **退役归档**。
   - `export` 决定「内容变成什么文件、以什么载体交付」；文件格式为 `svg / png / apng / gif / mp4 / webm`，运行时资产为 `js / html`；载体为 `readme（文件 + 片段）` 或 `web（runtime：RGBA 图集 + 播放器）`。
   - 两轴自由组合：**任何预设都能走全部适用的导出后端**，而不是某个预设专属某种格式。

2. **动图/视频不是某个预设的特权。** `ascii` 也能导出 `gif / apng / mp4`——因为 `ascii.rest` 本身就是按时间取帧的引擎（见 §5.1）。`halftone` 的动图走同一套导出设施。

3. **默认值由预设给，用户可显式覆盖。** 每个预设声明一个「默认 export 组合」，CLI/配置可覆盖为其它格式。

4. **P0 已完成。** 生成器现在接受多资产与二进制（[src/generate.ts](../src/generate.ts)），`svg / png / apng / gif` 与 `js / html` 运行时资产都能写盘；细节见 §6。

5. **素材是用户的，不是内置的。** `halftone` 不内置「鲸鱼」或任何主题图案；它只定义「半调网点」这一媒介，主体来自用户提供的仓库内图片或视频。`ascii` 的内置 art piece 是 `ascii.rest` 的既有能力，与此不冲突。

## 2. 术语与职责

| 维度 | 含义 | 负责 | 明确不负责 |
| --- | --- | --- | --- |
| `preset` | 渲染内核 / 媒介：一帧画面怎么画出来 | 校验自己的 `options`；产出「一帧内容」或「一串帧」；声明默认 export | 决定 README 插在哪、用什么扩展名 |
| `theme` | light / dark 两套语义配色（`terminal / ocean / neon / minimal`） | 提供 `foreground / background / colors` | 字体、布局、动画来源 |
| `export` | 交付形态：格式（`svg/png/apng/gif/mp4/webm`）× 角色（`still/motion/runtime`）× 载体（`readme/web`） | 编码、命名、体积预算、片段生成 | 画面内容本身 |
| `source` | 素材输入：标题文本、内置 art piece、仓库内 PNG、仓库内视频 | 由编排层安全读取并校验后交给预设 | 从 URL 下载、执行脚本、执行配置 JS |

一句话：**`preset` 管「帧怎么来」，`export` 管「帧变成什么」，`theme` 管「什么颜色」，`source` 管「用什么素材」。** 四者正交，不互相越界。

## 3. 预设清单

| id | 媒介 | 状态 | 默认 export | source | 备注 |
| --- | --- | --- | --- | --- | --- |
| `ascii` | ASCII 字符 | 已可用（现役） | `svg` | 标题 / 内置 art piece / 仓库内图片 | 子模式 `text` / `art` / `image` / `scene`；`svg` 是它最清晰、可随主题变色的默认 |
| `halftone` | 半调网点（AM 网点） | 拟议（新增） | `png`（静态回退）+ `apng`（动图） | 仓库内图片 / 仓库内视频 | DSH 组件同款观感；可选 `code-fill`；不内置主题图案 |
| `pixel` | 像素 / VFX 精灵 | **退役归档** | — | — | 移出注册表；源码样例留 `examples/pixel-game-vfx/`，设计文档标注「已退役」 |

**为什么是 2 个活跃预设，而不是更多或更少：**

- `ascii` 和 `halftone` 是两种本质不同的媒介（字符 vs 半调网点），取样、调色、动画来源、默认导出都不同，强行合并会重演「把样式硬塞进 ASCII options」的老问题——这正是 [architecture.md](architecture.md#L7-L9) 早已写清的边界。
- 图片转 ASCII、Earthrise 场景这类是 **`ascii` 同媒介的子模式**（`image` / `scene`），挂在 `ascii` 的 `mode` 下，不各开一个预设。
- `pixel` 虽也是「点/像素」，但它是精灵 + VFX + 整数网格 + 位图字体的一整套重资产，与 `halftone` 的连续调网点不是一回事；既然退役，就不再作为活跃预设。
- **`whale` 不是预设，也不是 `halftone` 的配方名。** DSH 那个组件只是「半调网点 + 单色墨感 + 可选代码填充」这一技法的一个实现参考；`halftone` 的观感照它做，但主体永远是用户素材。若确实想让用户能 `--preset whale`，只做一个转发到 `halftone` 的**别名**，内核仍只有一个。

## 4. export 后端（本次核心新增）

### 4.1 角色与载体

- **角色**：`still`（单张静态）/ `motion`（循环动图）/ `runtime`（网页实时播放，可选）。
- **载体**：
  - `readme`：写出文件 + 在受管块里生成 `<picture>` 片段（浅/深 + 静态/动态 + reduced-motion）。
  - `web`：写出「RGBA 图集（每格 1 像素）+ 一个 Canvas 播放器脚本 + 一个独立 `banner.embed.html`」+ 一段 `<canvas data-...>` 片段（用于网页 hero，不适用于 GitHub README）。

### 4.2 格式 × 适用性矩阵

| 格式 | 角色 | 清晰度 | 体积 | 兼容性 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `svg` | still / motion | 最高（矢量，随主题变色） | 最小 | GitHub 对 SVG 动画播放不保证 | `ascii` 默认；`halftone` 不推荐（大量渐变点会放大体积） |
| `png` | still | 高 | 中 | 全兼容 | 静态回退标配 |
| `apng` | motion | 高（真彩 + alpha） | 中偏大 | 现代浏览器 ~97%，GitHub/Camo 需实测 | 动图首选（`halftone` 默认） |
| `gif` | motion | 中（256 色量化） | 中 | 全兼容 | 兼容兜底；ASCII 损失小、`halftone` 柔和光损失大 |
| `mp4` / `webm` | motion | 高 | 小（帧间压缩） | README 不内联自动播 `<video>` | 仅 `web` / 社交；README 只能给链接或 GIF 预览 |
| `js` / `html` | runtime | — | 很小（播放器约 10KB） | 普通网页 | 仅在 `web:true` 时产出：`banner.player.js` / `banner.embed.html` |

> 关键约束：GIF/APNG 文件内部**无法**读取 `prefers-reduced-motion`；自动切换静态版本依赖外层 `<picture>` 的媒体条件，且必须实测。不能把「提供了一张静态图」写成「已自动尊重减弱动画」。

### 4.3 产物命名规范

- 文件载体（readme）：`<outputDir>/banner.<variant>.<role>.<ext>`
  - `banner.light.svg` / `banner.dark.svg`（`ascii` 现状，不变）
  - `banner.light.png` / `banner.dark.png`（`halftone` 静态）
  - `banner.light.apng` / `banner.light.gif`（`halftone` 动图；`<role>` = `motion` 时以扩展名区分）
- 运行载体（web）：`<outputDir>/banner.<variant>.atlas.png`（每格 1 像素的 RGBA 图集：RGB=点颜色，A=点半径）+ `banner.player.js`（播放器）+ `banner.embed.html`（独立演示页）
- 命名固定、可复现；`--check` 比较最终字节，不依赖时间戳或随机 ID。

### 4.4 每个预设的默认 export

| preset | readme-still | readme-motion | web-runtime |
| --- | --- | --- | --- |
| `ascii` | `svg`（默认） | 可选 `apng` / `gif` | 不适用 |
| `halftone` | `png`（默认） | `apng`（默认）/ `gif` 兜底 | Canvas 播放器（可选） |

## 5. 每个预设的流程

### 5.1 `ascii`（现役，新增动图/视频导出）

现状：`ascii.rest` 的 `bannerSvg()` 已把帧拼成一张自带动画的 SVG（见 [src/presets/ascii.ts](../src/presets/ascii.ts#L40-L67)，其中 `fps: 8`）。动画本来就有，只是以 SVG 为载体。

新增导出，之所以容易：`ascii.rest` 提供按时间取帧的 API——

- `Options.fps`：*"Frames a second: 30 by default, 0 for a still"*（`node_modules/ascii.rest/dist/kit/core.d.ts:652-653`）
- `sample(piece).at(t)`：*"…sample(donut).at(1.5) is donut's frame at 1.5 seconds"*（`node_modules/ascii.rest/dist/kit/core.d.ts:753`）
- *"A piece's frame at t as text and colours… for tests, scripts and thumbnails"*（`node_modules/ascii.rest/dist/kit/core.d.ts:755`）
- `still(piece)`：*"its frame at `at` seconds, held"*（`node_modules/ascii.rest/dist/kit/compose.d.ts:286`）

流程：

```text
标题 / art piece / 仓库内图片
  → ascii.rest piece（banner / art / image→ascii）
  → export=svg：bannerSvg() 直接输出动画 SVG（现状，默认）
  → export=png ：取一帧静止 SVG → 栅格化 → PNG
  → export=gif/apng：
         for t in 0..duration step 1/fps:
             frame_svg = still(piece).at(t)      # 现成 API
             png      = rasterize(frame_svg)      # @resvg/resvg-js，无需浏览器
         encode(gif|apng)
  → export=mp4/webm：同一串帧 → ffmpeg（仅 web/社交）
```

子模式：`text`（块字标题，现状）/ `art`（内置 piece）/ `image`（仓库内 PNG→ASCII，可叠加正面遮罩扫光）/ `scene`（如 Earthrise 背景）。全部沿用 `ascii.rest`，不新增媒介。

### 5.2 `halftone`（拟议，新增）

媒介 = 半调网点（调幅 AM）：同一网格上，每个圆点的**半径与不透明度**随该处亮度变化（暗=大点、亮=小点/无点）。DSH 组件即此技法的实现参考。

流程：

```text
source：仓库内 图片 或 视频（或视频抽帧序列）
  → 采样到固定网格，双通道烘焙：R = 圆点半径(32 级)，G = 不透明度(32 级)
  → 点渲染：tone/gamma → ink 描线 → ordered dither → glow → scrim → vignette → grain
  → 静态文字层（标题永不被动画污染，不随帧重绘）
  → motion（三选一）：
        still：单帧
        procedural：呼吸/流光 brightness*=0.75+0.25*sin(2π(x·fx+y·fy−t))、
                    正面扫光（孔洞/侧面/投影不进光）、径向波纹
        clip：按视频帧驱动（离线烘焙图集，DSH 同款）
  → 可选 code-fill：以点阵 alpha 作遮罩，把等宽代码字裁进轮廓（ASCII-art / code-rain）
  → export：
        readme-still  → png（浅/深）
        readme-motion → apng 首选 / gif 兜底
        web-runtime   → 双通道 atlas.webp + Canvas 播放器（reduced-motion / 离屏暂停 / DPR≤2）
```

约束（沿用 [pixel-preset-design.md](pixel-preset-design.md) 已核实的结论）：固定 seed / 时钟 / fps / 时长 / 初始相位；light / dark 各用新实例，防止模拟状态串色；`halftone` 不内置任何主题图案，主体只来自用户 `source`。

### 5.3 `pixel`（退役归档）

退役：从 `createRegistry()` 的注册列表中移除，不再出现在 `dbx presets`。源码样例保留在 `examples/pixel-game-vfx/`，设计文档 [pixel-preset-design.md](pixel-preset-design.md) 顶部标注「已退役，仅存档」。不删除代码，以免丢失研究记录。

## 6. 对现有架构的最小演进（P0，阻塞全部导出）

现状是「一个预设 = 一个返回 SVG 字符串的函数」，非 SVG 全部被拒。要落地 §4，核心必须改这 6 处（引自 [pixel-preset-design.md §5](pixel-preset-design.md#L131-L149)，这里落到当前行号）：

| # | 现状 | 需要改成 | 理由 |
| --- | --- | --- | --- |
| 1 | [src/types.ts:36-41](../src/types.ts#L36-L41) `BannerPreset.render(): string` | 新增 `renderAssets?(ctx): Promise<BannerAsset[]>`，或让 `render` 返回 `BannerAsset[]`；`BannerAsset = { path, format, role, variant, content: string \| Uint8Array }`；保留旧 `render(): string` 走 SVG 兼容适配器 | 一帧/多帧、文本/字节统一表达 |
| 2 | [src/generate.ts:16-23](../src/generate.ts#L16-L23) 固定 SVG 校验、2 MB、写死 `banner.{variant}.svg` | 按 `format` 校验（SVG 正则仅对 `svg`）；按 §4.3 命名；体积预算按格式与角色分设（PNG 静态、APNG 动图、帧数/像素上限） | 多资产、多格式 |
| 3 | [src/files.ts:56-77](../src/files.ts#L56-L77) `PlannedWrite{ path; content: string }`、`writeFile(..., 'utf8')`、drift 用 `current !== content` 文本比较 | `content: string \| Uint8Array`；写与比较区分 UTF-8 文本 / 二进制 Buffer；`safePath`、`applyPlan` 预检与「无变化不写」保持不变 | 二进制 drift 正确性 |
| 4 | [src/readme.ts:10-21](../src/readme.ts#L10-L21) `bannerSnippet()` 写死 `banner.dark.svg` / `banner.light.svg`，只有 `prefers-color-scheme` | 由「资产清单」生成片段：浅/深、静态/动态、`prefers-reduced-motion` 静态回退、`<img width>` 自适应 | 片段必须跟随实际格式 |
| 5 | [src/cli.ts:79-87](../src/cli.ts#L79-L87) `init` 对所有 preset 注入 `effect: glint` | 默认 `options` 由 preset 提供；新增 `--export` / `--format`；非适用参数（如给 `halftone` 传 `--art`）显式报错而非忽略 | 解除 ASCII 耦合 |
| 6 | 无资产解析器，`RenderContext` 只有 config/palette/variant | 增加受限 `source` 解析器：仅仓库内 PNG/视频，校验解码尺寸、alpha、字节上限；拒绝 URL 与可执行内容 | 安全输入 |

另：`src/config.ts` 的 `ALLOWED_KEYS`（[src/config.ts:4](../src/config.ts#L4)）目前不含跨预设的导出配置。建议新增**可选的顶层 `export`** 对象（与 `theme`、`colors` 同级，schema v1 向后兼容），由 `parseConfig` 校验；preset 特有设置仍留在 `options`。

## 7. 拟议配置与产物

`ascii` 显式导出 GIF（新增能力，示例）：

```json
{
  "schemaVersion": 1,
  "preset": "ascii",
  "theme": "ocean",
  "title": "MY PROJECT",
  "tagline": "Build something useful",
  "outputDir": "assets/banner",
  "export": { "readme": "gif", "motion": { "fps": 12, "duration": 2.5 } },
  "options": { "font": "block", "shadow": "double", "effect": "glint", "art": "donut" }
}
```

`halftone`（拟议，当前 CLI 不支持）：

```json
{
  "schemaVersion": 1,
  "preset": "halftone",
  "theme": "minimal",
  "title": "MY PROJECT",
  "outputDir": "assets/banner",
  "export": { "readme": "apng", "still": "png", "web": false },
  "options": {
    "source": { "kind": "video", "path": "assets/hero.mp4", "start": 1.5, "duration": 2.4 },
    "grid": { "cols": 160, "cell": 9 },
    "recipe": "ink",
    "motion": "clip",
    "codeFill": false,
    "seed": 42
  }
}
```

产物（按 §4.3）：`ascii` 出 `banner.light.gif` / `banner.dark.gif`（或 `svg`）；`halftone` 出 `banner.{light,dark}.png` + `banner.{light,dark}.apng`（或 `gif`），`web:true` 时再加 `banner.<variant>.atlas.webp` + `banner.player.js`。

## 8. 实现优先级

| 阶段 | 内容 | 依赖 |
| --- | --- | --- |
| **P0** | 核心多资产 + 二进制 + 片段按格式生成（§6 六点 + config `export`） | 无（阻塞全部） |
| **P1** | `ascii` → `gif` / `apng` 最小路径（已实现：纯 JS 字符网格栅格化 + 自写 PNG/APNG 编码 + `gifenc`，无原生依赖） | P0 |
| **P2** | `halftone` 文件后端：点阵渲染（TS 重写 Python 版）+ 烘焙 + `png` / `apng` / `gif` | P0、P1 的导出设施 |
| **P3** | `halftone` web-runtime 后端（已实现：RGBA 图集 + Canvas 播放器 + `banner.embed.html`，reduced-motion / 离屏暂停 / DPR≤2） | P2 |
| — | `pixel` 退役归档（不实现） | — |

`ascii` 加动图是「小改」：帧采样 API 现成，只差栅格化器 + 编码器。`halftone` 文件后端复用同一套导出设施。

## 9. 依赖与信任边界

- 依赖（实际）：`gifenc@1.0.3`（纯 JS GIF 编码）；PNG/APNG 用 Node `node:zlib` 自写编码器。**未引入** `@resvg/resvg-js` 等原生包；`ffmpeg` 仅作为视频导出的可选外部条件，不作基础生成路径的隐式依赖。
- 仍不执行配置 JavaScript、不从 URL 拉取素材、不从 JSON 加载插件；`halftone` 的 `source` 只接受仓库内 PNG/视频。
- 程序化注册新 renderer 仍等于信任该代码（无沙箱），见 [architecture.md](architecture.md#L103-L105)。

## 10. 验收要点

- 旧 `ascii` 测试、原有横幅、四套画廊 drift 检查继续通过（`svg` 行为零变化）。
- 二进制 `--check`：PNG/APNG/GIF 按字节比较，缺失/漂移非零退出，零写入。
- 确定性：同配置同输入连续两次产物字节一致；light/dark 独立重置；编码元数据不含时间戳。
- 体积预算：静态 ≤ 200KB；动图 ≤ 1.5MB/主题（拟），超限报明确原因，不静默换格式或降画质。
- `prefers-reduced-motion` 静态回退在真实 GitHub 页面、浅/深主题、静态/动态引用下实测。
- 路径穿越、链接、超大素材、缺字、错位 mask 均明确拒绝；非适用参数显式报错。

## 11. 相关工作

- [architecture.md](architecture.md)：核心接口、信任边界、数据流现状。
- [pixel-preset-design.md](pixel-preset-design.md)：像素预设设计（现标注已退役、仅存档）。
- 代码：[src/types.ts](../src/types.ts) · [src/generate.ts](../src/generate.ts) · [src/files.ts](../src/files.ts) · [src/readme.ts](../src/readme.ts) · [src/cli.ts](../src/cli.ts) · [src/config.ts](../src/config.ts) · [src/presets/ascii.ts](../src/presets/ascii.ts) · [src/presets/halftone.ts](../src/presets/halftone.ts) · [src/presets/scene.ts](../src/presets/scene.ts) · [src/runtime/player.ts](../src/runtime/player.ts) · [src/runtime/embed.ts](../src/runtime/embed.ts)。
- 样例：[examples/deepseek-harness](../examples/deepseek-harness)（半调点阵参考实现）· [examples/image-to-ascii](../examples/image-to-ascii)（正面遮罩）· [examples/pixel-game-vfx](../examples/pixel-game-vfx)（退役归档）。

## 12. P2 落地：halftone 预设（已实现）

`halftone` 已注册进 `createRegistry()`，把一张仓库内的 PNG 半调化，输出 SVG 静图或 PNG/APNG/GIF 动图。

```json
{
  "schemaVersion": 1,
  "preset": "halftone",
  "theme": "ocean",
  "title": "WHALE",
  "outputDir": "assets",
  "options": {
    "source": "examples/deepseek-harness/art/whale-girl.png",
    "cell": 8,
    "mode": "color",
    "motion": "breathe",
    "motionAmplitude": 0.22
  },
  "export": { "readme": "gif", "still": "png" }
}
```

选项：`source`（仓库内相对 .png，禁绝对路径与 `..`）、`cell` 4–32、`radius` .1–.5、`gamma` .2–3、`contrast` 0.1–4（以 0.5 为心的对比度，1=原样）、`brightness` -0.5–0.5（整体提亮/压暗）、`saturation` 0–2（0=灰、1=原样、>1 更艳）、`posterize` 0–8（0=关，2–8 为亮度分级数）、`threshold` 0–1（可选，亮度硬阈值：亮度 ≤ 阈值出满点、否则空白）、`invert`、`mode`（color/mono）、`color`、`motion`（none/breathe/sweep）、`motionAmplitude`、`motionSpeed`、`maxWidth`（200–4096，默认 960）。

要点：
- **光源必须是「有明暗层次」的图**。对已经是半调点阵的图（如 `deepseek-harness.dots.png`）再半调化会二次采样成一片均匀灰，不推荐；用原始插画/照片（如 `art/whale-girl.png`）效果正常，暗部点大、亮部点小。
- **动图有体积护栏**：GIF 资产上限 4 MB。当 `像素面积 × 帧数` 超过 `FRAME_PIXEL_BUDGET`（约 4M）时按 `DEFAULT_FPS=8`、`DEFAULT_SECONDS=2` 自动降帧（≥2 帧），因此大幅面会自动减少帧数而不是直接失败。
- **调色/对比度**：亮度按 `brightness`（提亮/压暗）→ `contrast`（以 0.5 为心）→ `posterize`（分级量化）→ `threshold`（硬边海报化）的顺序处理，最后再由 `invert` 翻转；`saturation` 只作用于网点颜色（0 变灰、>1 更艳），不影响点的大小。全部在亮度/颜色映射阶段生效，SVG 与位图结果一致。
- **导出全预设共享**：`export.readme` 支持 `svg/png/apng/gif`；非 svg 的动图会同时产出 `still` PNG 并在 README 片段里给出 `prefers-reduced-motion` 静态回退。
- 命名沿用 `banner.<variant>.<role>.<ext>`；`svg` 静图仍保留历史名 `banner.<variant>.svg`。

CLI：`dbx init --preset halftone --source examples/deepseek-harness/art/whale-girl.png`，再 `dbx generate --export gif`。

### 12.1 Banner Studio（ASCII / halftone 双模式编辑器）

`examples/halftone-editor/index.html`（页面标题 Banner Studio）是一个单文件、零依赖的本地编辑器：顶部可切换 **Halftone / ASCII** 两种预设。Halftone 侧参数与本节 options 一一对应；ASCII 侧提供标题、tagline、字体、阴影、effect、fill、speed 与背景开关，并内置 `ascii.rest` 的浏览器构建。两侧都实时预览、空格播放暂停、导出 PNG/GIF，并可复制对应 `banner.config.json` 片段。它不替代 CLI：正式资产仍由 `dbx generate` 产出（尺寸/帧数预算、静态回退片段都在 CLI 侧）。使用说明见 `examples/halftone-editor/README.md`。

### 12.2 P3 web-runtime 落地

`export.web: true` 时，`halftone` 额外产出 `banner.<variant>.atlas.png`（每格 1 像素：RGB=点颜色，A=点半径 0–255）、`banner.player.js` 与 `banner.embed.html`。播放器在 Canvas 上逐格画圆：DPR 上限 2、`prefers-reduced-motion` 直接显示静态 PNG、`IntersectionObserver` 离屏暂停、`visibilitychange` 暂停、支持 `data-theme` / `data-dbx-theme` 切换 light/dark；图集按帧横向拼接，体积比同尺寸全帧 PNG 小两个数量级。`dbx generate --web` 可强制开启；`banner.embed.html` 可直接双击预览。

## 13. Scene 预设（已实现）

`scene` 把“右侧插画 + 左侧编辑感大标题”固化为可配置 preset，对应参考实现 [examples/deepseek-harness](../examples/deepseek-harness) 的鲸鱼娘横幅。它不是把 `halftone` 简单加字，而是独立的图文合成器：

- **画布**：固定 1440×440，输出 PNG（默认）或 SVG。
- **插画层**：`source` 必须是仓库内相对 `.png`；dark 版按 `artHeight` 等比缩放、`artTop` 顶部裁切，右对齐后按 `cell` 网格采样为圆点，保留颜色、亮度、局部对比、辉光、scrim、vignette 与颗粒。浅色主题不要从深色图提亮或反相：可选 `sourceLight` 提供独立的**明亮背景、人物保留原色**的底图，默认 `lightArtMode: "dots"` 继续按纸色距离与墨色密度生成彩色网点；`"illustration"` 则直接展示底图，不做网点。`background: "theme"` 用主题背景色，`"scene"` 用插画左缘颜色延续。
- **文字层**：四层文字槽位 `eyebrow / title / subtitle / tagline`，使用内置 `assets/fonts` 的 Anton、Space Grotesk、Glow Sans SC；标题最多两行，超宽按词折行并逐级缩小；SVG 中文字转 path，PNG 先 3× 超采样栅格化 alpha mask 再合成。垂直节奏由 `textTop`、`eyebrowGap`、`titleLineGap`、`subtitleGap`、`taglineGap` 定义的墨迹间距控制，不使用固定 bottom。文字层不参与点阵动画，因此标题不会被点阵污染。
- **与 halftone 的边界**：需要网点动画、APNG/GIF 或 Canvas 播放器时用 `halftone`；需要“静态封面 + 平滑大标题”时用 `scene`。两者共享 `source`/`cell`/`radius` 等构图参数，但不共享文字参数。
- **配置示例**：[examples/scene-banner/banner.config.json](../examples/scene-banner/banner.config.json)；`node bin/dbx.mjs generate --cwd . --config examples/scene-banner/banner.config.json` 可复现仓库内预览。

后续若要支持任意显示字体，应把字体解析/栅格化抽成独立 renderer 能力，而不是继续往 `scene` 里堆字体文件；`opentype.js` 只用于解析 path，不引入 native 依赖。
