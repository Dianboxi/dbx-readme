# 文档索引

本目录只放面向公众、长期有效、有明确受众的文档。一次性讨论、工作笔记、临时参考图和未采用的方案放在仓库外，不进入公开历史。

## 使用与维护

- [架构与信任边界](architecture.md)：模块划分、数据流、权限边界与关键操作。
- [公开仓库规范](repository-standard.md)：README、description、docs、目录布局与审计标准。
- [发布流程](releasing.md)：版本号、构建、标签与 npm 发布步骤。
- [Agent 技能架构](skills-architecture.md)：四个技能的分工、触发边界与 CLI 契约。

## 设计与实现

- [预设与导出架构](preset-architecture.md)：preset × export 的组合方式。
- [仓库展示工具：产品边界与仓库组织建议](repository-presentation-architecture.md)：从 banner 扩展到仓库展示工具的设计取舍。

## 设计调研

- [从一句话 / 仓库地址生成 README Banner：工作流与 scene 预设设计](agent-banner-workflow-design.md)：设计记录、已落地范围与后续路线；当前实现以 [预设与导出架构](preset-architecture.md) 第 13 节为准。
- [GitHub README 顶部图片：样式、规范与尺寸排版调研](github-readme-header-image-research.md)
- [pixel 像素风横幅预设设计](pixel-preset-design.md)
- [pixel 横幅：Skills / 工具组合调研与实测](pixel-toolchain-research.md)
- [pixelfx 画风、像素尺度与原型偏差分析](pixelfx-art-direction-analysis.md)

## 资产

- [pixelfx 美术分析参考图](assets/pixelfx-style-analysis/README.md)
