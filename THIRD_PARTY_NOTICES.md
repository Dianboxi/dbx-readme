# 第三方归属与许可

## ascii.rest 0.4.0

dbx-readme 的首个 `ascii` renderer 使用精确版本 **`ascii.rest@0.4.0`**，通过其 banner / SVG 能力与内置 pieces 生成资源。

| 项目 | 信息 |
| --- | --- |
| 上游 | [ascii.rest](https://ascii.rest/docs/) |
| 源码 | [bas3line/ascii](https://github.com/bas3line/ascii) |
| 包 | [ascii.rest 0.4.0](https://www.npmjs.com/package/ascii.rest/v/0.4.0) |
| 作者 / 版权方 | bas3line |
| 许可 | MIT |

依赖版本见 [package.json](<package.json>) 与 [package-lock.json](<package-lock.json>)。这是对上游的依赖与归属说明，不表示 dbx-readme 是上游官方项目或获得其背书。

### 再分发要求

- 使用 npm 依赖时，保留依赖包自带的许可文件。
- 如果未来把上游源码、内置 pieces 或其代码的实质部分复制、vendor、打包或随本项目重新分发，必须保留**原始版权声明与 MIT 许可全文**，不能只保留本项目自己的许可或这个摘要。
- 若再分发经过修改的副本，应清楚标注修改，避免把本项目改动归因于上游。应按实际打包内容逐项复核第三方许可；本文件不替代其他依赖随附的许可。

以下为本次安装的 `ascii.rest@0.4.0` 所附 MIT 许可原文：

```text
MIT License

Copyright (c) 2026 bas3line (https://github.com/bas3line)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 品牌与商标

上游内置 pieces 可能包含产品、公司、项目或发行版的名称与标志。**软件的 MIT 许可不自动授予商标、品牌使用或背书权利。** 选择品牌 art 前应核对对应权利人的使用规范；不要暗示合作、认证或官方身份。默认文档示例使用 `donut` 这样的非品牌图案，不代表所有内置图案都适用于任意用途。

## 实验性像素样例与字体

像素样例是独立源码与预生成资产，不是主 CLI 的运行时依赖或已发布预设。pxl、pixelfx、Pixelbolt 的固定来源、完整 MIT 许可与素材署名见[工坊样例声明](<examples/pixel-game-vfx/THIRD_PARTY_NOTICES.md>)和[早期组合样例声明](<examples/pixel-prototype/THIRD_PARTY_NOTICES.md>)；美术参考图说明见[参考资产归属](<docs/assets/pixelfx-style-analysis/README.md>)。

仓库内另附的 **Fusion Pixel Font 12px monospaced zh_hans** 字体数据使用 **SIL Open Font License 1.1**，不受本项目 MIT 许可替代。保留[完整字体许可](<examples/pixel-game-vfx/fonts/LICENSE-OFL.txt>)及[字体说明](<examples/pixel-game-vfx/fonts/README.md>)列出的继承声明；版本与哈希见[字体清单](<examples/pixel-game-vfx/fonts/manifest.json>)。未使用或分发 pixelfx 画廊的专有 Patch Pixel 字体。

## Scene 预设字体

`scene` 预设把以下字体随 `assets/fonts` 一起分发。它们均使用 **SIL Open Font License 1.1**，不受本项目 MIT 许可替代：

| 字体 | 文件 | 版权方 / 上游 | 许可 |
| --- | --- | --- | --- |
| Anton | `assets/fonts/Anton-Regular.ttf` | Copyright 2020 The Anton Project Authors（[googlefonts/AntonFont](https://github.com/googlefonts/AntonFont)） | [OFL 1.1](<assets/fonts/OFL-Anton.txt>) |
| Space Grotesk | `assets/fonts/SpaceGrotesk.ttf` | Copyright 2020 The Space Grotesk Project Authors（[floriankarsten/space-grotesk](https://github.com/floriankarsten/space-grotesk)） | [OFL 1.1](<assets/fonts/OFL-SpaceGrotesk.txt>) |
| 未来荧黑 Glow Sans SC | `assets/fonts/GlowSansSC-Condensed-Bold.otf` | Copyright (c) 2020, Celestial Phineas | [OFL 1.1](<assets/fonts/OFL-GlowSans.txt>) |

[`opentype.js`](https://www.npmjs.com/package/opentype.js)（MIT）仅用于解析字体轮廓为 path，不包含或再分发字体本身。字体文件再分发时须保留上述 OFL 文本与版权声明；不得单独售卖字体，也不得用本项目名义为字体改名或声明背书。

## 开发依赖

构建 / 类型检查使用 TypeScript（Apache-2.0）、`@types/node`（MIT）及其 `undici-types`（MIT）类型依赖。它们的锁定版本与依赖关系见 [package-lock.json](<package-lock.json>)；再分发工具链或其源码时须另外保留各包自己的完整许可。不要把运行时 `ascii.rest` 的 MIT 声明当作整个工具链的统一许可。

本项目自己的许可见 [LICENSE](<LICENSE>)；它不覆盖、替换或抹去第三方版权声明。
