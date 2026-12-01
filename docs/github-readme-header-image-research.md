# GitHub README 顶部图片：样式、规范与尺寸排版调研

> 调研问题：GitHub README 顶部常用的图一般是什么样式（横幅？海报？还是别的）？是否有官方规范或社区规范/建议？不同类型顶部图在内容排版和尺寸上有什么建议？
>
> 结论先行：**最常见的是「横幅（banner / hero banner）」，不是「海报」**。但严格来说，README 顶部是一族元素的组合：Logo、Banner、Badges、社交预览卡、截图 / GIF、ASCII 艺术等。GitHub **没有**任何关于「README 设计」或「顶部图尺寸」的官方规范，只有图片托管、体积和社交预览图的硬限制；社区里唯一把 Banner 写进正式章节规范的是 **Standard Readme**。

---

## 一、结论速览（TL;DR）

1. **顶部最常见 = 横幅（banner / hero）**：宽幅、横构图，通常是「标题 + logo + 一句 tagline / 场景插画」。它区别于「海报（poster）」——海报式常见于「社交预览卡 / 项目卡」，即 socialify 那类含仓库名、描述、badges、统计数据的卡片，同时充当 Open Graph 分享图。
2. **没有官方 README 设计规范**。GitHub 官方只规定：图片体积上限、支持格式、社交预览图建议尺寸、渲染截断、Camo 代理行为等「技术性」约束，**从未规定顶部图该多宽多高**。
3. **GitHub 不设图片尺寸，只做缩放**：README 里的图片按列宽等比缩放，所以**宽高比决定顶部高度**。要控制大小只能用 `<img width="…">`。
4. **尺寸共识（社区，非官方）**：`1280×640`（2:1）最普遍；`1200×300`（4:1，Deno/Bun/mcp-go 约定）；`1280×400`（16:5，偏 Profile 头部）。
5. **唯一把 Banner 列为正式章节的社区规范**是 **Standard Readme**：Title → **Banner（可选）** → **Badges（可选）** → 短描述 → …；要求 Banner 不带标题、必须是仓库本地图、紧跟 Title。

---

## 二、顶部最常见的到底是什么：一张类型学

| 类型 | 定位 / 作用 | 典型内容 | 常见尺寸 / 比例 | 常用格式 |
|---|---|---|---|---|
| **① Hero / Banner 横幅** | 头部主视觉，最常见 | 标题 + logo + tagline / 场景插画 | 1280×640 (2:1)、1200×300 (4:1)、1280×400 (16:5) | PNG / JPG / SVG（常深/浅两版） |
| **② Social preview / Poster 卡** | 分享缩略卡 + README 顶部图 | 仓库名、描述、badges、star/fork 统计 | 1280×640 (Open Graph 标准) | PNG / JPG |
| **③ Logo / 图标** | 品牌标识 | 方形/近似方形标志 | ~200–400 px 宽，居中 | SVG / PNG |
| **④ Badges 徽章行** | 状态/元信息 | CI、版本、license、覆盖率等 | 高约 20 px，自动 SVG | SVG（shields.io） |
| **⑤ 截图 / GIF / 终端录制** | 演示「能做什么」 | 产品 UI、asciinema / vhs 终端演示 | 宽 600–960，放头部下方 | GIF / PNG / MP4 |
| **⑥ 动画打字 SVG / stats 卡** | 个性化（偏 Profile） | readme-typing-svg、github-readme-stats | 宽 ~500–900 | SVG |
| **⑦ ASCII / 像素艺术横幅** | 极客风格主视觉 | 字符画/像素画横幅 | 视工具而定（本项目即此类） | SVG / PNG |
| **⑧ 架构图 / 流程图** | 解释结构 | 组件图、数据流 | 随内容，居中 | SVG / PNG / Mermaid |

> 一句话区分：**「横幅」是横的、做头部氛围；「海报 / 社交卡」是接近 2:1 的信息卡片，既要能当 README 头图，也要能当链接分享时的预览图。** 两者经常二合一——用同一张 `1280×640` 图兼作 README 头图与 Open Graph 图。

---

## 三、GitHub 官方规范与限制（逐条可引用）

> 来源：GitHub Docs 与 GitHub Changelog。

- **README 的定位与识别**：README 会依次从 `.github`、仓库根目录、`docs` 目录识别；官方原话「A README is often the first item a visitor will see」。→ [About READMEs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)
- **渲染截断**：README 渲染内容超过 **500 KiB** 会被截断（所以顶部动图/大图别堆太多）。
- **链接与图片路径**：官方推荐用**相对链接 / 相对图片路径**（相对当前文件；以 `/` 开头则相对仓库根）。绝对链接在 clone 后可能失效。
- **`<picture>` 受支持**：Basic writing & formatting 文档明确写「The `<picture>` HTML element is supported.」，这是做**深浅色双图**的官方支持写法。
- **主题切换的两种写法**：
  - 旧法（2021-11-24 Changelog）：图片 URL 末尾加 `#gh-dark-mode-only` / `#gh-light-mode-only`。→ [Changelog](https://github.blog/changelog/2021-11-24-specify-theme-context-for-images-in-markdown/)
  - 现法（官方文档支持）：`<picture>` + `prefers-color-scheme` 的 `<source>`。
- **图片体积与格式（Attaching files）**：图片 / GIF 上限 **10 MB**；其他文件 25 MB；支持图片类型 **PNG / GIF / JPEG / SVG**；视频 mp4/mov/webm，推荐 H.264。→ [Attaching files](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files)
- **社交预览图（唯一带官方尺寸建议的图）**：PNG/JPG/GIF、**小于 1 MB**、至少 **640×320**、最佳 **1280×640**；支持透明 PNG（多平台有暗色模式，透明可能有利），不确定时用纯色背景；图必须放在 public 仓库。→ [Social media preview](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)
- **图片实际渲染行为（实测）**：GitHub 对 `.markdown-body img` 只设 `max-width:100%`，图片按自身像素宽显示、到列宽为止；保留 `width`/`height` 但加 `height:auto`（建议只写 `width`）；保留外层 `<p align="center">` 居中；**丢弃 `style` 与 `class`**（要用属性，不要用 CSS）；未包链接的图片会被自动包一层指向仓库原图的链接；`<picture>` 被保留。Camo 代理会缓存、拒绝不支持的 content-type 或私有网络图片。→ [Moonjar 实测](https://moonjar.ai/blog/github-readme-screenshots-gifs)

> **一句话**：官方管「体积、格式、托管、社交预览尺寸」，**不管「README 顶部图该多大多宽」**。

---

## 四、社区规范与建议

- **Standard Readme**（[github.com/RichardLitt/standard-readme](https://github.com/RichardLitt/standard-readme)，★6.4k）——**唯一把 Banner 列为正式章节的规范**。章节顺序：
  `Title(必需) → Banner(可选) → Badges(可选) → Short Description(必需) → Long Description → TOC → Security → Background → Install → Usage → Extra → API → Maintainers → Thanks → Contributing → License(最后)`。
  - Banner 要求：**不得自带标题**、**必须是当前仓库的本地图片**、**必须紧跟在 Title 之后**。
  - Badges 要求：不得自带标题、按换行分隔；建议 shields.io；静态徽章可本地托管以避免外部请求/追踪；「一般建议放在顶部附近」，但「不要过多，否则杂乱、降低可读性」。
- **Make a README**（[makeareadme.com](https://www.makeareadme.com/)）——模板与建议章节：Name / Description / Badges / Visuals（截图或 GIF）/ Installation / Usage / Support / Roadmap / Contributing / Authors / License / Project status。FAQ 明确「**没有统一的 README 标准格式**，取决于开发者」。**无图片尺寸规定。**
- **Awesome README**（[github.com/matiassingers/awesome-readme](https://github.com/matiassingers/awesome-readme)，★21.8k）——精选清单，开头即说「Elements in beautiful READMEs include… images, screenshots, GIFs, text formatting」。高频顶部元素：**project banner（常配 badges）、project logo、hero animation、animated project banner**。工具区收录 Standard Readme、Make a README、README Typing SVG，以及一堆做 GIF 的工具（ezgif、Gifski、ScreenToGif、terminalizer、vhs、ttygif）。**无尺寸规范。**
- **生成器 / 服务**：
  - **capsule-render**（[github.com/kyechan99/capsule-render](https://github.com/kyechan99/capsule-render)）：SVG 头部横幅生成器，`type=wave/egg/shark/slice/rect/rounded/cylinder/waving/venom/speech/blur/pulse/checkered/transparent`，**默认 height=120**（`&height=` 可调），可加 `text/desc/animation/fontSize`。
  - **socialify**（[github.com/wei/socialify](https://github.com/wei/socialify) / socialify.dev）：生成项目「社交卡」（logo、description、badges、字体、底纹、主题），官方推荐用于 README 的 `<img>` 或 GitHub social preview。

> 补充：Standard Readme 引用的 **Art of README（noffle/art-of-readme）当前仓库已 404**（链接失效），不要当有效来源引用。

---

## 五、按类型的内容排版与尺寸建议

### ① Hero / Banner 横幅（重点）
- **尺寸 / 比例**：首选 `1280×640`（2:1，「最常见的项目横幅」）；或 `1200×300`（4:1，Deno / Bun / mcp-go 约定）；Profile 头部可用 `1280×400`（16:5）。
- **安全区**：重要内容（标题、logo、核心文案）放在**中央约 60%**，四周留白，防止窄屏被裁。
- **内容排版**：左 logo + 右标题（或中置标题 + 副标题 tagline）；字号要大、对比要高；一屏能读完，不要塞满小字。
- **深浅色**：导出一浅一深两版，用 `<picture>` + `prefers-color-scheme` 切换；不要硬编码纯白背景（暗色模式下会突兀，需描边或深底）。
- **格式 / 体积**：优先 SVG（矢量、清晰、体积小）；位图用 PNG/JPG，控制 **<1 MB**（上限 10 MB）。
- **实现**：`<img width="960">`（只写 width，不写 height），外层 `<p align="center">`；高清屏按 **2× 导出**。

### ② Social preview / Poster 卡
- **尺寸**：`1280×640`（Open Graph 标准），<1 MB，PNG/JPG。
- **内容**：仓库名 + 一句话描述 + badges + 关键数据；**与 README 头图可共用同一张图**，保证分享到社交平台时观感一致。
- **注意**：必须放在 public 仓库，私有图无法用于分享预览。

### ③ Logo / 图标
- **尺寸**：约 `200–400 px` 宽，居中；用 SVG 最清晰。
- **位置**：可单独居中在标题上方，或与标题同行；不要太大盖过文案。

### ④ Badges 徽章行
- **尺寸**：高度约 `20 px`，shields.io 动态 SVG 自动宽度。
- **排版**：紧跟标题/副标题，一行排开；**数量克制**（3–6 个常用：CI、版本、license、覆盖率），过多显杂乱。
- **优化**：静态徽章可本地托管，避免外部请求与追踪。

### ⑤ 截图 / GIF / 终端录制
- **尺寸**：宽 `600–960`，放在头部下方、描述附近。
- **GIF**：注意体积（一段 ~20s、800px 宽录屏约 800KB+），尽量 <5 MB；动效要尊重系统「减少动态效果」设置（GitHub Accessibility→Motion 可设 Sync/Enabled/Disabled）。
- **终端演示**：用 vhs / asciinema 生成，风格统一更专业。

### ⑥ 动画打字 SVG / stats 卡
- 偏 Profile README；宽度 ~500–900，注意加载性能，别叠十几个动图。

### ⑦ ASCII / 像素艺术横幅（本项目相关）
- 无固定尺寸；建议同样按 `2:1`（如 1280×640）导出 SVG，保证清晰且体积小；深浅色各一版。

### ⑧ 架构图 / 流程图
- 随内容自适应，居中；优先 SVG 或 Mermaid（GitHub 原生渲染 Mermaid）。

---

## 六、尺寸与排版通用要点

1. **无官方尺寸，比例决定高度**：图片按列宽缩放，想让顶部「矮一点」就用更扁的比例（4:1），想「大气」用 2:1。
2. **按 2× 导出**：显示 `width=640` 的图，文件应 ≥1280px 宽，适配高清屏。
3. **只写 `width` 不写 `height`**：GitHub 会给 `height:auto`，同时写死高度可能变形。
4. **用属性不用 CSS**：`style`/`class` 会被丢弃，用 `width`、`align` 等 HTML 属性。
5. **居中用 `<p align="center">`** 包一层。
6. **中央 60% 安全区**：横向裁切/窄屏时核心内容不丢。
7. **深 / 浅双主题**：`<picture>` + `prefers-color-scheme`（官方支持），或旧法 `#gh-dark-mode-only`。
8. **体积红线**：单图 <1 MB 最佳，硬上限 10 MB；README 渲染总量 >500 KiB 会截断。
9. **alt 文本必写**：可访问性 + SEO。
10. **相对路径**：便于 clone 后仍能显示。
11. **顶部顺序**：`Title → Banner → Badges → 短描述`（Standard Readme 顺序）。
12. **动效克制**：GIF/动图少而精，尊重 reduce-motion。

---

## 七、对本项目 dbx-readme 的启示

- 项目当前已在 README 顶部用 **`<picture>` + `prefers-color-scheme` 切换 `assets/banner/banner.dark.still.png` / `banner.light.still.png`，并 `img width="960"`** —— 这仍然符合「深浅双主题 + 只写 width + 居中等」的最佳实践，方向正确。
- 可补强：
  1. **导出比例**：主力 banner 建议固定 `1280×640`（2:1）或 `1200×300`（4:1），并在文档里写明「GitHub 无官方尺寸、比例决定高度」。
  2. **兼作社交预览**：同一张图导出 `1280×640` 版本作为仓库 social preview（<1 MB），保持分享一致。
  3. **安全区**：把标题/tagline 控制在中央 60%，保证窄屏/裁切不丢字。
  4. **2× 导出**：位图版按 2 倍像素导出。
  5. **体积**：ASCII/像素横幅优先输出 SVG，位图控制 <1 MB。
  6. **README 顶部顺序**：对齐 Standard Readme `Title → Banner → Badges → 短描述`。
  7. **alt 文本**：`<img alt="dbx-readme banner">` 之类。

---

## 八、来源清单

- GitHub Docs — About READMEs：https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes
- GitHub Docs — Social media preview：https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview
- GitHub Docs — Attaching files：https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files
- GitHub Changelog 2021-11-24 — Specify theme context for images：https://github.blog/changelog/2021-11-24-specify-theme-context-for-images-in-markdown/
- Standard Readme：https://github.com/RichardLitt/standard-readme
- Make a README：https://www.makeareadme.com/
- Awesome README：https://github.com/matiassingers/awesome-readme
- capsule-render：https://github.com/kyechan99/capsule-render
- socialify：https://github.com/wei/socialify
- Moonjar — GitHub README screenshots/GIFs 实测：https://moonjar.ai/blog/github-readme-screenshots-gifs
- Gradiently — README banner 指南：https://gradiently.design/guide/github-readme-banner
- header.name — GitHub Profile Header 指南（1280×400）：https://header.name/guides/github-profile-header/
