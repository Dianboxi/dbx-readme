# 架构与信任边界

## 产品与范围

dbx-repo 是 Node.js >=22 / TypeScript / ESM 的本地 CLI 与可编程渲染基础设施。目标是把仓库中的 JSON 配置转为可提交的浅色、深色横幅资产（SVG / PNG / APNG / GIF，可选 Canvas 运行时），在用户明确指定时维护 README 中的一小块嵌入标记，并通过可移植技能覆盖 README 正文与多语言、GitHub description/topics、公开文档与目录审计。当前版本为 `0.4.0`（`main`；首个公开版本为 `v0.1.0`，最近可用的固定标签为 `v0.2.2`），仓库为 [Dianboxi/dbx-repo](https://github.com/Dianboxi/dbx-repo)。

`ascii`、`halftone` 与 `scene` 是三个已注册的 **renderer preset**；`terminal`、`ocean`、`neon`、`minimal` 是独立 **theme**。新增渲染器不需要把所有样式硬塞入 ASCII 的选项。

v1 不包含 GitHub Action、托管 Web 服务、MCP 服务、HTTP API、登录 / 会话、数据库、邮件或定时任务。没有应用凭据或服务端秘密需要配置；因此不创建这些能力的空白运维文档。可分发的 agent skill 是操作指南，不是 CLI 内嵌的 LLM 执行器。

## 模块与数据流

```text
CLI arguments + target root (--cwd)
              |
              v
JSON configuration -> common validation -> preset / theme lookup
                                              |
                        +---------------------+---------------------+
                        v                                           v
           RenderContext(light palette)                RenderContext(dark palette)
                        |                                           |
                        +------------- BannerPreset.render ---------+
                                              |
                                       assets (SVG / PNG / APNG / GIF / runtime)
                                              |
                         safe root-bound paths / generated snippet
                                              |
                     +------------------------+----------------------+
                     v                                               v
         assets or --check comparison                 explicit --readme only:
                                                      managed block / comparison
```

| 层 | 责任 | 明确不负责 |
| --- | --- | --- |
| CLI | 解析 `init` / `generate` / `presets` / `themes` / `topics` / `audit` 和显式文件操作意图 | 默认修改所有 README、执行 git 发布 |
| 配置 | JSON 解析、通用字段与版本验证、归一化 `options` | 动态 import、执行 JS 配置 |
| Registry | 按 id 注册、查找、列举 `BannerPreset` | 从用户 JSON 安装插件、隔离不可信代码 |
| Theme | 提供 light / dark 的 foreground、background、colors | 字体、布局与 preset 特有校验 |
| Preset | 校验自己的 `options`，接收上下文，返回 SVG | 自行决定 README 插入与目标路径 |
| 文件与 README 编排 | 安全路径、固定产物名、相对 URL、受管块、检查模式 | 把远程 SVG 当作可直接执行 / 注入的输入 |
| Audit | 只读扫描根目录、docs、图片引用、README 语言条与临时产物，输出结构化发现 | 自动移动 / 删除 / 改写文件、判断商业机密 |
| Skill | 确认目标仓库、主题、README 授权，调用相同 CLI；审计只读，整理逐项授权 | 扩大文件权限、自动提交或发布 |

通用配置与类型见 [配置实现](<../src/config.ts>)、[公开类型](<../src/types.ts>)；注册表和调色板见 [registry](<../src/registry.ts>)、[themes](<../src/themes.ts>)。仓库元数据（description / topics）见 [topics](<../src/topics.ts>)：解析 `presentation.config.json`、算出 `add`/`remove`/`unchanged` 计划，再由 `gh repo edit` 落地。公开文档与目录审计见 [audit](<../src/audit.ts>)：只读扫描并输出 `AuditReport`，不直接修改文件。ASCII renderer 使用精确锁定的 `ascii.rest@0.4.0`；依赖声明与构建入口见 [package.json](<../package.json>)。

## 核心接口与扩展

以下接口来自 [公开类型](<../src/types.ts>)：

```ts
export interface RenderContext {
  readonly config: BannerConfig;
  readonly palette: ThemePalette;
  readonly variant: ThemeVariant;
  readonly root: string;
}

export interface BannerPreset {
  readonly id: string;
  readonly description: string;
  validateOptions(options: Record<string, unknown>): void;
  defaultOptions?(): Record<string, unknown>;
  exportDefaults?: PresetExportDefaults;
  render(context: RenderContext): string | Promise<string>;
  renderAssets?(context: RenderContext): Promise<readonly BannerAsset[]> | readonly BannerAsset[];
}
```

`ThemeVariant` 为 `'light' | 'dark'`。`ThemePalette` 含 `foreground`、`background` 和只读颜色数组 `colors`。原始 JSON 可以省略 `options`；通用解析后，`BannerConfig.options` 总是对象，便于渲染器处理。

[PresetRegistry](<../src/registry.ts>) 的关键入口是 `register(preset: BannerPreset): this`。注册 id 必须符合 `^[a-z][a-z0-9-]*$`，重复 id 报错；未知 preset 不回退到别的渲染器。调用方在程序代码中显式注册实现：

```ts
const registry = new PresetRegistry();
registry.register(myPreset); // myPreset implements BannerPreset
```

这不是 JSON 插件系统。新 renderer 必须自己验证选项、输出有效且安全的资产（SVG 或受大小上限约束的二进制/文本），并遵守既有上下文契约。注册表不提供沙箱；程序化接入新实现等于信任该代码。无需通过改变 `theme` 来“注册”新布局。

## 关键操作与副作用

| 操作 | 前置条件 | 可写范围 / 成功结果 | 拒绝或失败情况 |
| --- | --- | --- | --- |
| `init` | 已确认目标根目录，选项有效 | 只创建指定 JSON 配置 | 配置已存在时默认拒绝；只有显式 `--force` 才允许覆盖 |
| `generate` | JSON、preset、theme、选项、路径有效 | 按 preset 的 `exportDefaults` / 配置 `export` 写多资产（SVG / PNG / APNG / GIF，`--web` 加运行时）；stdout 给出片段 | 输入、渲染或路径错误，不通过扩大范围绕过 |
| `generate --readme PATH` | 用户明确要求插入 / 更新指定 README | 对应资产与该 README 的受管块；块外原文保留 | 异常或重复标记需处理，不猜测删除范围 |
| `generate --check` | 相同的配置与路径校验 | 比较全部产物字节，不写文件 | 缺失、过期或无效输入以非零退出 |
| `generate --check --readme PATH` | 与上行相同，并显式指定 README | 同时比较该 README 受管块，不写文件 | README 或产物与预期不一致时失败 |
| `presets` / `themes` | CLI 可运行 | 只输出元数据，可 `--json` | 不修改项目 |
| `audit` | CLI 可运行，目标根目录可读 | 只读扫描并输出报告；`--strict` 让 warning 也非零退出 | 不移动、删除、改写任何文件 |
| 安装 skill | 用户授权安装说明 | 标准 skills 路径下的操作指南 | 不自动生成横幅、不自动授权 README 编辑或文件整理 |

本地 CLI 没有额外的应用角色体系：调用者拥有其操作系统账户的文件权限。`--readme` 是防止意外编辑的显式意图门槛，不是防御恶意调用者的身份鉴权。

## 输入与文件边界

1. **目标根目录**：`--cwd` 确定本次操作的根；配置文件、输出目录与 README 路径均受此边界限制。路径解析检查包含符号链接逃逸的情况，并拒绝硬链接数 `nlink > 1` 的现有文件，不因配置要求而访问外部目标。
2. **配置是数据**：只解析 JSON；验证 `schemaVersion: 1`、通用字段与未知字段。preset 特有设置留在 `options` 并由对应 preset 验证。不执行配置 JavaScript、不加载任意代码插件。
3. **ASCII 输入**：标题非空、单行、最多 120 字符，所有字形必须受所选字体支持；副标题为最多 240 字符的普通文本。标题缺失字形报错，而非悄悄删除字符。`mixed` 以外的字体转为大写。
4. **art 来源**：只按名称选择已安装依赖中的内置 piece；拒绝 `meta.clock` 为真的实时时钟类 piece，以保证可重复生成。不拉取远程用户 SVG，也不把路径、URL 或原始 SVG 当成配置 art。
5. **产物契约**：输出 light / dark 各一套资产，格式由 `export` 决定（`svg / png / apng / gif`；`web` 另出 `atlas.png / player.js / embed.html`）。SVG 保留原生动画；非 SVG 资产有各自字节上限（PNG/APNG/GIF 4 MB，JS/HTML 1 MB）；`--check` 按最终字节比较。
6. **README 输出**：受管块标记为 `<!-- readme-banner:start -->` / `<!-- readme-banner:end -->`。图片 URL 从 README 所在目录计算并逐段 URI 编码；alt 文本进行 HTML 转义。默认没有 README 写入。
7. **安装边界**：本地生成不需要远程渲染服务；`npm install`、GitHub `npx --package` 与 skill 安装本身仍可能联网、执行可信包代码。JSON 不执行代码，不等于安装无代码执行风险。

## 已知假设与风险

- [注册表](<../src/registry.ts>) 保存并执行调用方提供的 renderer；其安全性依赖调用者信任所注册代码，而非隔离机制。
- [配置](<../src/config.ts>) 的长度上限不是排版保证。长 ASCII 标题和复杂 art 仍可能过宽、过大，应查看产物并调整，不机械追求最大字数。
- [公开类型](<../src/types.ts>) 的 `readonly` 只是 TypeScript 约束，不是对不可信第三方 renderer 的运行时隔离。
- [主题](<../src/themes.ts>) 与自定义 `colors` 不保证每种组合都有足够对比度；显式颜色会覆盖两种变体的标题配色，需要检查浅 / 深背景效果。
- SVG 动画能否播放取决于最终 README 查看器。保留动画不代表 GitHub 所有客户端或第三方 Markdown 渲染器均支持播放。
- 根目录、符号链接与硬链接检查是本地误写防护，不把共享目录变为安全沙箱；不要在恶意进程可并发替换目录的环境中把它当作强隔离。
- 内置品牌 art 来自第三方依赖，代码 MIT 许可不授予品牌商标权；详见 [第三方说明](<../THIRD_PARTY_NOTICES.md>)。

## 配置、发布与验证

- 无必需环境变量、访问令牌或服务密钥；项目 JSON 只存展示数据。不要把秘密写进标题或副标题，因为它们会进入可公开的 SVG / README。
- 源码运行：在工具目录执行 `npm install`，`prepare` 调用 TypeScript 构建；之后用本地 Node 入口搭配目标 `--cwd`。
- 安装入口（按优先级）：npm 固定版本 `npx --yes --package dbx-readme@0.3.0 dbx …`（当前已发布包；新包名 `dbx-repo` 首次发布后切换）；或 GitHub 固定标签 `npx --yes --package github:Dianboxi/dbx-repo#v0.2.2 dbx …`（需要 Git，适合审计源码或 registry 不可达）。用 `npm view dbx-readme versions` 核对已发布版本，不要用裸 `npx dbx-readme` 或臆造版本；遇到 `EALLOWGIT` 时，仅在用户已授权且组织策略允许的前提下，支持该选项的 npm 可单次添加 `--allow-git=root`；不修改全局 npm 配置，详见 [README](<../README.md>)。
- [package.json](<../package.json>) 声明 `npm run build`、`npm run check`、`npm test`；这里记录的是验证入口，不声称它们已经通过，也不虚构 CI 状态。
- 发布检查应覆盖：无 README 参数不编辑 README；init 只写配置且不静默覆盖；浅 / 深产物与嵌入；根外 / symlink / 硬链接拒绝；编码与 HTML 转义；非法 glyph / 配置拒绝；缺失或过期产物的 `--check` 无写入；registry 扩展与重复 id 拒绝。这里是需核对的契约，不是测试覆盖率报告。

## 名称与范围

仓库和项目名已从 `dbx-readme` 迁移为 `dbx-repo`：`dbx-readme` 是项目从 README 横幅起步时的历史名称，当前范围已扩展到 README 正文与多语言、GitHub description/topics、公开文档审计和展示编排。npm 上已发布的 `dbx-readme@0.3.0` 保留为兼容包，避免破坏既有安装；新包名 `dbx-repo` 在首次 npm 发布后启用，旧包再标记 deprecated。`dbx` 这个 CLI 命令不随包名变化，四个技能名（`dbx-readme`、`dbx-topics`、`dbx-audit`、`dbx-presentation`）也保持不变。

## Related Documents

- [README](<../README.md>)：安装、CLI、示例与使用边界。
- [SKILL.md](<../skills/dbx-readme/SKILL.md>)：可移植 agent 操作流程与授权边界。
- [Agent 技能架构](<skills-architecture.md>)：四个技能的分工、触发边界与 CLI 契约。
- [公开仓库规范](<repository-standard.md>)：README、description、docs、目录与审计的统一标准。
- [配置参考](<../skills/dbx-readme/references/configuration.md>)：配置字段、ASCII 选项、长度与路径契约。
- [THIRD_PARTY_NOTICES.md](<../THIRD_PARTY_NOTICES.md>)：上游归属、MIT 许可与商标注意事项。
- [LICENSE](<../LICENSE>)：本项目许可。
