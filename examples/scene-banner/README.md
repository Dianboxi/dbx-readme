# Scene 预设示例

这个目录展示 `scene` preset 的“插画 + 编辑感大标题”效果。`banner.config.json` 的 dark 版使用 `examples/deepseek-harness/art/whale-girl.png` 做网点插画，light 版使用独立的明亮背景底图 `examples/deepseek-harness/art/whale-girl-light.png`，人物保留蓝发和服装原色后继续做彩色网点，输出两张 1440×440 PNG。

```sh
node ../../bin/dbx.mjs generate --cwd ../.. --config examples/scene-banner/banner.config.json
node ../../bin/dbx.mjs generate --cwd ../.. --config examples/scene-banner/banner.config.json --check
```

在目标仓库中使用时，把 `source`（以及可选的 `sourceLight`）换成目标仓库内的相对 `.png`，并按需调整 `title`、`options.eyebrow`、`options.subtitle` 与顶层 `tagline`。light 版建议单独准备一张背景明亮、人物保留原色的插画，不要把深色图提亮或反相。字体与许可见 [第三方说明](../../THIRD_PARTY_NOTICES.md)。
