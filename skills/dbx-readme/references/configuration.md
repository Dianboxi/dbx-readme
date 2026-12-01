# 配置与运行参考

本参考用于 [dbx-readme skill](<../SKILL.md>)；用户入口见 [项目 README](<../../../README.md>)。配置是 JSON 数据，不是可执行 JavaScript。

## 完整示例

```json
{
  "schemaVersion": 1,
  "preset": "ascii",
  "theme": "ocean",
  "title": "MY PROJECT",
  "tagline": "用简单工具构建有趣的项目",
  "colors": ["#0369a1", "#0e7490"],
  "outputDir": "assets/banner",
  "options": {
    "font": "block",
    "shadow": "double",
    "fill": "█",
    "effect": "glint",
    "art": "donut",
    "place": "left",
    "speed": 1,
    "background": false
  }
}
```

只配置实际需要覆盖的选项即可；不要把所有上游 `ascii.rest` 参数直接拷进本工具的 `options`。

## 通用字段

| 字段 | 约束 / 含义 |
| --- | --- |
| `$schema` | 可选的编辑器 schema 提示字符串；不是代码入口，也不会令渲染器下载远程 SVG |
| `schemaVersion` | 必须为数字 `1` |
| `preset` | 必填非空字符串，最多 64 字符；当前内置为 `ascii`、`halftone`、`scene` |
| `theme` | 必填非空字符串，最多 64 字符；`terminal`、`ocean`、`neon`、`minimal` |
| `title` | 必填非空单行字符串，最多 120 字符；ASCII preset 还逐字检查字形支持 |
| `tagline` | 可选非空单行普通文本，最多 240 字符，可包含中文；不需要时省略 |
| `colors` | 可选的 1–8 个 `#rrggbb` 颜色，覆盖标题颜色 / 渐变；浅深色标题都会使用此覆盖 |
| `outputDir` | 输出目录，省略时为 `assets/banner`；必须在目标根目录安全边界内。用户点名了位置时取该目录本身（“放 `assets` 里”→ `assets`），不要额外嵌套一层 |
| `options` | 可选 JSON 对象，省略等价于 `{}`；由所选 preset 验证 |
| `export` | 可选导出配置：`readme`（`svg` / `png` / `apng` / `gif`）、`still`（`svg` / `png`）、`motion`（`fps` 1–60、`duration` 0.1–30 秒）、`web`（布尔，生成 Canvas 运行时）。省略时用 preset 的默认值 |

不接受未知顶层字段、控制字符、空标题、错误版本或非对象配置。`preset` 不是主题名；不要把 `ocean` 写成 preset。JSON 不能注册插件，也不能导入模块、执行 shell 命令或提供函数。

## ASCII preset 的 options

| 字段 | 可用值 / 行为 |
| --- | --- |
| `font` | `block`（默认）、`slim`、`tall`、`bold`、`round`、`wide`、`mixed`、`italic` |
| `shadow` | `double`（默认）、`single`、`heavy`、`rounded`、`ascii`、`none` |
| `fill` | 一个非空白字符，例如 `█`；不接受任意字体对象或复杂上游设置 |
| `effect` | `glint`（默认，扫光）、`type`（逐字出现）、`still`（标题与 art 均静止） |
| `art` | 可选的内置 piece 名称，例如 `donut`；为保证可重复生成，拒绝依赖实时时钟的 piece；不接受文件路径、URL、原始 SVG 或任意模块 |
| `place` | `left`（默认）、`right`、`above`、`below`；控制 art 相对标题的位置 |
| `speed` | 0.25–4 范围内的有限数字；默认 `1`，`2` 表示更快 |
| `background` | 布尔值，默认 `false`；为 `true` 时使用当前浅 / 深主题的背景色，而不是 CSS 颜色字符串 |

未提供 `fill` 时保留渲染器自己的浅 / 深色填充选择。主题与 art 各有自身颜色，顶层 `colors` 不是对整个 SVG 的全局换色操作。`still` 会冻结标题与内置 art 的动画，但 art 的动画帧数据仍保留在 SVG 中，因此不保证文件体积显著减小。

## Halftone preset 的 options

| 字段 | 可用值 / 行为 |
| --- | --- |
| `source` | 必填，仓库内相对 `.png` 路径；拒绝绝对路径与 `..` |
| `cell` | 点阵格边长，整数 4–32，默认 9；越大点越粗、输出越小 |
| `radius` | 最大点半径比例 0.1–0.5，默认 0.46 |
| `gamma` | 亮度→半径曲线 0.2–3，默认 1.18 |
| `contrast` | 以 0.5 为心的对比度 0.1–4，默认 1 |
| `brightness` | -0.5–0.5，默认 0 |
| `saturation` | 0–2，0 为灰阶，1 原样，默认 1 |
| `posterize` | 0–8，0 关闭；2–8 为亮度分级数 |
| `threshold` | 0–1，可选；亮度 ≤ 阈值出满点、否则空白（硬边海报化） |
| `invert` | 布尔，反转明暗 |
| `mode` | `color`（默认）或 `mono` |
| `color` | `mono` 模式下的墨色 `#rrggbb` |
| `motion` | `none`、`breathe`（默认）、`sweep` |
| `motionAmplitude` | 0–1，默认 0.18 |
| `motionSpeed` | 0.25–4，默认 1 |
| `maxWidth` | 200–4096，默认 960 |

`halftone` 默认 `export.readme = png`、`export.still = png`；要动图请显式设 `"readme": "gif"`（或 `apng`），CLI 用 `--export gif`。`export.web: true` 时额外产出 `banner.<variant>.atlas.png`、`banner.player.js`、`banner.embed.html`。

## Scene preset 的 options

`scene` 是“插画 + 编辑感大标题”的 1440×440 图文横幅：dark 版把插画按 6px 网格转成彩色圆点；light 版在提供 `sourceLight` 时使用独立的**明亮背景、人物保留原色**的底图，继续按彩色圆点渲染，而不是把深色图提亮或反相。左侧用 Anton / Space Grotesk / 未来荧黑排四层文字。默认输出两张 PNG；`export.readme: "svg"` 改出 SVG。

| 字段 | 可用值 / 行为 |
| --- | --- |
| `source` | 必填，仓库内相对 `.png` 路径；拒绝绝对路径与 `..`；dark 版使用 |
| `sourceLight` | 可选，仓库内相对 `.png`；light 版专用明亮背景底图，人物保留原色。不提供时 light 也从 `source` 生成 |
| `lightArtMode` | `dots`（默认，light 也做彩色网点；优先用 `sourceLight` 的纸色/墨色距离决定点大小）或 `illustration`（直接展示底图，不做网点） |
| `cell` | 点阵格边长，整数 4–16，默认 6；越大点越粗 |
| `radius` | 最大点半径比例 0.1–0.5，默认 0.46 |
| `gamma` | 亮度→半径曲线 0.4–2.5，默认 1.18 |
| `brightness` | 0.25–2，默认 1 |
| `contrast` | 0.1–4，默认 1 |
| `saturation` | 0–2，默认 1.1 |
| `clarity` | 局部对比度 0–2，默认 1.1 |
| `glow` | 网点辉光 0–0.65，默认 0.21 |
| `scrim` | 左侧文字区压暗 0–1，默认 0.48 |
| `fadeStart` / `fadeEnd` | 文字区到插画的过渡 0–0.48 / 0.5–1，默认 0.34 / 0.65 |
| `artHeight` / `artTop` | 插画缩放高度 300–900（默认 520）与顶部裁切 0–400（默认 8） |
| `eyebrow` / `subtitle` | 眉题与中文副标题；默认 `>_` / 空 |
| `titleSize` / `subtitleSize` / `taglineSize` / `eyebrowSize` | 24–136 / 12–72 / 8–48 / 8–48，默认 82 / 26 / 15 / 20 |
| `textLeft` / `titleMaxWidth` | 文字左边距 0–240（默认 84）与标题最大宽度 120–1000（默认 500） |
| `textTop` / `eyebrowGap` / `titleLineGap` / `subtitleGap` / `taglineGap` | 文字块光学网格：首行墨迹顶边 0–400（默认 144）、eyebrow 间距 0–120（42）、标题行距 0–80（21）、副标题间距 0–100（22）、tagline 间距 0–100（23） |
| `background` | `theme`（默认，使用当前浅/深主题背景）或 `scene`（取插画左缘颜色的延伸） |
| `grain` | 颗粒 0–12，默认 2.2 |
| `eyebrowColor` / `titleColor` / `accentColor` / `subtitleColor` / `taglineColor` | 可选 `#rrggbb` 覆盖对应文字颜色 |

`scene` 默认 `export.readme = png`、`export.still = png`。标题最多两行，超宽会按词折行并逐级缩小；中文副标题由 Glow Sans SC 绘制，其他文字由 Space Grotesk 绘制。文字按 `textTop` 与各 `*Gap` 的墨迹间距排版，不再依赖固定 bottom。需要动画、点阵呼吸或网页播放器时仍用 `halftone`。

### 字形与长度

ASCII 大标题支持所选内置字体的字母、数字、空格以及这些标点：

```text
. , ! ? ' : - + = / _
```

`mixed` 保留英文大小写，其他字体把标题转为大写。含有中文、emoji、`&`、括号或其他缺失字形的标题应报错，而不是静默删字。要忠实呈现这类项目名，先向用户确认一个可绘制的英文短标题，把原文放入普通文本 `tagline`，不要擅自改名或音译。

本地 `title` / `tagline` 上限是 **120 / 240**，不是上游 Web URL 的 **20 / 60**。上限只表示允许输入，不保证紧凑美观或一定在产物大小限制内；长标题优先缩短，再考虑 `slim` 字体或移除 art。渲染保留 SVG 原生动画；当前标题动画采样为 8 fps，每张输出 SVG 的大小上限为 2 MB，超限应调整配置而非绕过保护。

## 安装与命令入口

需要 Node.js >=22。源码 checkout 中先在**工具目录**运行 `npm install`（`prepare` 自动构建），然后使用本地入口，不必联网重装自己：

```sh
node "/absolute/path/dbx-readme/bin/dbx.mjs" --help
```

npm 上已发布固定版本，优先用它（bin 名 `dbx`）：

```sh
npm view dbx-readme versions
npx --yes dbx-readme@0.2.2 --help
```

只用 `npm view` 实际列出的版本；查不到就别用裸 `npx dbx-readme`，也不要臆造版本。需要审计源码或 registry 不可达时，改用 GitHub 的固定标签：

```sh
npx --yes --package github:Dianboxi/dbx-readme#v0.2.2 dbx --help
```

GitHub 入口需要 Git 和网络。以下示例以本地入口说明目标隔离；Windows 可使用 `C:/work/my-project` 等经 shell 正确引用的路径。

```sh
# 在目标仓库中创建配置；不会生成图片或编辑 README
node "/absolute/path/dbx-readme/bin/dbx.mjs" init --cwd "/absolute/path/my-project" --config "banner.config.json" --preset ascii --theme ocean --title "MY PROJECT" --tagline "Build something useful" --art donut --effect glint

# 默认按 preset 的 exportDefaults 生成：ascii 出两张 SVG；halftone 出两张 PNG
node "/absolute/path/dbx-readme/bin/dbx.mjs" generate --cwd "/absolute/path/my-project" --config "banner.config.json"

# halftone 动图：GIF 或 APNG（自动附带静态 PNG 回退）
node "/absolute/path/dbx-readme/bin/dbx.mjs" generate --cwd "/absolute/path/my-project" --config "banner.config.json" --export gif

# halftone 网页运行时：额外写 atlas / player.js / embed.html
node "/absolute/path/dbx-readme/bin/dbx.mjs" generate --cwd "/absolute/path/my-project" --config "banner.config.json" --export apng --web

# 仅用户授权插入时使用 --readme
node "/absolute/path/dbx-readme/bin/dbx.mjs" generate --cwd "/absolute/path/my-project" --config "banner.config.json" --readme "README.md"

# 无写入检查：只有传入 --readme，才同时检查该受管块
node "/absolute/path/dbx-readme/bin/dbx.mjs" generate --cwd "/absolute/path/my-project" --config "banner.config.json" --readme "README.md" --check
```

`init --force` 会允许覆盖已有配置，不是常规流程，也不应由 agent 自动添加。高级选项通过 JSON 编辑，不存在 `init --font` 或 `init --background` 等标志。`generate --json`、`presets --json`、`themes --json` 提供机器可读输出。

## 文件与 README 契约

- `--cwd` 是本次操作的根目录。默认配置名是 `banner.config.json`；配置路径、输出路径、README 路径均受根目录限制，并检查符号链接逃逸；硬链接数大于 1（`nlink > 1`）的现有文件也会被拒绝。推荐在该根目录下使用清晰的相对路径。
- 文件名统一为 `<outputDir>/banner.<variant>.<role>.<ext>`；`svg + still` 保留历史名 `banner.light.svg` / `banner.dark.svg`。动图会同时产出 `banner.<variant>.still.png` 并在 README 片段中给出 `prefers-reduced-motion` 静态回退；`web` 额外产出 `banner.<variant>.atlas.png`、`banner.player.js`、`banner.embed.html`。不要猜测额外文件名或擅自删除旧目录。
- 不带 `--readme` 时，只写图片并返回嵌入片段，不扫描并修改所有 README。
- 显式 `--readme` 授权对已存在的 `.md` 文件的受管块进行插入 / 更新；边界是 `<!-- readme-banner:start -->` 和 `<!-- readme-banner:end -->`，块外保留。这两个标记是稳定的产物格式，不随产品改名而变化，不要改写它们。完整标记即使出现在同一 README 的代码示例中也会被算作标记，所以不要重复放置演示标记对。标记损坏或重复时应先检查错误，不手工删除无关正文来“修好”生成。
- 图片 URL 相对于目标 README 所在目录，路径逐段 URI 编码；alt 文本 HTML 转义。优先使用实际生成片段，不手动推算子目录路径或拼接未转义标题。
- `--check` 不写文件；缺失或过期产物会失败。不要把失败当成“已生成”或为了得到成功结果省略 README 检查。
- 配置不支持远程用户 SVG、任意代码插件或可执行配置。安装工具本身仍是可信代码执行，与 JSON 配置的数据边界是两回事。
