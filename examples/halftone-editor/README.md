# Banner Studio

**ASCII / Halftone 双模式**实时编辑器，无需安装前端依赖，可在本地替换图片、调整横幅并导出 PNG 或 GIF。

![Banner Studio](preview.png)

## 打开

在仓库根目录启动静态服务，让浏览器从同一地址加载编辑器脚本和仓库内的字体。

```bash
python -m http.server 8765
# http://127.0.0.1:8765/examples/halftone-editor/index.html
```

## 功能

在左侧切换 **Halftone / ASCII**，在中央画布查看效果。

### Halftone

- **图像**：拖入 PNG / JPEG，或使用内置示例图（whale-girl）；只在本地处理，不上传。
- **色调**：brightness / contrast / gamma / posterize。
- **网点**：cell / radius / threshold（开关）/ invert / color·mono。
- **颜色**：saturation、单色墨色。
- **动效**：none / breathe / sweep + 幅度、速度。

### ASCII · 图文场景

1. 选择 **ASCII → 图文场景**。内置示例按鲸鱼娘定稿设置为 1440 × 440，网格间距 6 px，圆点最大半径比例 0.46，亮度 1.05。
2. 拖入 PNG 或 JPEG 更换底图。可调整主体左右位置、缩放、垂直裁切和横移。主体靠左时，图片会镜像。
3. 在彩色圆点和亮度字符间切换，调节网格、色调、文字留白、密度过渡和背景遮罩。默认排版使用 Anton、Space Grotesk 和未来荧黑，可编辑文案、字级、位置和标题右缘压暗。
4. 在输出区使用 **保存场景** 下载 `banner.ascii-scene.json`，内含原图和编辑参数。用 **打开场景** 恢复编辑，也可直接导出 PNG 或单帧 GIF。

### ASCII · 字符标题

- **内容**：标题、tagline。
- **字体**：block / slim / tall / bold / round / wide / mixed / italic。
- **风格**：shadow、effect（glint / type / still）、fill、speed、显示背景。
- 内置 `ascii.rest` 浏览器构建，渲染结果与 CLI 的 `ascii` 预设同源。

### 共用

- **输出**：明暗模式、主题（ocean / terminal / neon / minimal）、PNG 和 GIF。Halftone 与字符标题还提供 maxWidth 和 CLI 配置片段。
- **画布**：缩放、适应窗口、拖放替换图片；状态栏显示尺寸 / 网格 / 点数。
- 快捷键：`Space` 播放暂停，`G` 导出 GIF。

## 与 CLI 的关系

- Halftone 参数与 `src/presets/halftone.ts` 的 options 一一对应，处理顺序同样是
  `brightness → contrast → posterize → threshold → invert`，`saturation` 只影响点色。
- ASCII 字符标题使用 `src/presets/ascii.ts` 的参数（font / shadow / effect / fill / speed）。“复制 config JSON”可生成 `banner.config.json` 片段。Halftone 的 `source` 需填写仓库内的 PNG 路径。
- ASCII 图文场景使用编辑器专用项目文件。网页预览与导出共用浏览器渲染，和示例的 Python 生成器在采样、字形栅格化等细节上可能有差异。
- 编辑器按 12 fps 编码动效，静态模式输出单帧 GIF。CLI 提供 README 资产的尺寸、帧数预算和静态回退片段。

## 设计参考

界面参考了以下公开编辑器/生成器的布局与交互（仅作设计参考）：

- [Wensity Halftone Generator](https://ui.wensity.com/tools/halftone-generator)：左侧控制、中央画布、预设 looks。
- [sefatlmn/halftone](https://github.com/sefatlmn/halftone)：p5.js 实时参数 + 底部 filmstrip 效果选择 + 多格式导出。
- [felix-ab/dither-lab](https://github.com/felix-ab/dither-lab)：WebGL2 图像实验室、dark-first 工作台。
- [MadeGoodDesigns — Image Editor UI](https://madegooddesigns.com/inspiration/ui/image-editor-ui)：工具轨 + 画布 + 调整面板的经典三栏结构。
