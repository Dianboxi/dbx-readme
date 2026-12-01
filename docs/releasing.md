# 发布流程

本页是 `dbx-readme` 的发布检查清单。所有命令都在仓库根目录执行。

## 两条分发通道

| 通道 | 载体 | 用户获取方式 |
| --- | --- | --- |
| CLI | npm 包 `dbx-readme`（bin `dbx`） | `npx dbx-readme@<version>` 或全局安装 |
| Agent Skill | GitHub 仓库里的 `skills/dbx-readme/` | `npx skills add Dianboxi/dbx-readme --skill dbx-readme` |

注意两者的边界：**skills CLI 从 GitHub 读取 skill 目录，不从 npm 包读取。** npm 发布解决的是 CLI 获取问题，不改变 skill 的安装命令。

## 当前发布状态

- `main` 版本为 `0.4.0`；npm 已发布 `dbx-readme@0.2.2`（`dist-tags.latest` 指向它）。
- 固定标签 `v0.2.2` 对应提交 `5f9a918`，产出 0.2.2 tarball。
- CLI 通过 npm 分发，skill 通过 GitHub 的 `skills/` 目录分发；两条通道独立，互不替代。
- 发布顺序：先 `npm publish`，再打 `v*` 标签；release workflow 只发布 npm 上尚不存在的版本。历史标签 `v0.1.0`、`v0.2.0`、`v0.2.1` 保持不动。

## 一次性前置

1. 确认包名归属：`npm view dbx-readme version`。首次发布前为 404 属正常。
2. 登录：`npm login`，账号需开启 2FA（发布时会要求 OTP）。
3. 仓库管理员在 npm 上把 `.github/workflows/release.yml` 登记为 trusted publisher（可选，仅当希望由 CI 发布时需要；步骤见“CI 发布”一节）。

## npm 2FA 与发布凭证

账号开启「auth-and-writes」双因素后，用 `.npmrc` 里的普通 token 发布会失败：

```
npm error code E403
npm error 403 Forbidden - PUT https://registry.npmjs.org/dbx-readme
npm error Two-factor authentication or granular access token with bypass 2fa enabled is required to publish packages.
```

这是写入时的二次验证要求，不是包名、权限或组织归属问题；上面的 `prepublishOnly`、38 项测试与打包都已通过，失败只发生在最后的 PUT。四种处理方式：

1. **暂存发布（通行密钥账号的唯一可行路径）**：见下一节。上传阶段不需要 2FA，审批在浏览器里用通行密钥完成。
2. **单次 OTP**：`npm publish --otp=<6 位代码>`。仅适用于用认证器 App（TOTP）的账号；`--otp` 不接受通行密钥。`prepublishOnly` 会先跑约 13 秒的检查，所以要在命令执行前刚生成代码。
3. **专用 token**：在 npm 网页端创建 Granular Access Token，勾选 **Bypass 2FA**，权限给 `read and write`，并只授权本包；替换 `.npmrc` 中的 `_authToken`。适合需要反复本地发布的场景，但该能力正在收紧。
4. **CI 发布免 token**：包存在后，在 npm 包设置里把 `.github/workflows/release.yml` 登记为 trusted publisher，标签发布即可走 OIDC 并带 provenance，不再需要 OTP 或 token。具体步骤见下面“CI 发布”一节。

## 暂存发布（无需 TOTP）

npm 的 2FA 可以用通行密钥（passkey / WebAuthn），而 CLI 的 `--otp` 只接受 TOTP 六位码。这种账号无法直接 `npm publish`，改用官方暂存流程：**上传阶段不验证 2FA，把"本人在场"证明推迟到审批时**。

```bash
npm stage publish             # 上传到暂存区，不需要 2FA
npm stage list                # 取得 stage-id 与状态
npm stage view <stage-id>     # 核对版本、tag、access、shasum
```

然后到 npmjs.com → **Staged Packages** 里审批（用通行密钥确认），或 `npm stage approve <stage-id>`（该命令仍会要求 TOTP，通行密钥账号请走网页）。`npm stage reject <stage-id>` 可撤回暂存。

首次发布新包时，注册表会立刻出现一个占位版本 `0.0.0-stage` 并占用该包名——这是预期行为，不是发布成功。审批通过后目标版本才替换它，`dist-tags` 才会指向真实版本。

要求 npm CLI ≥ 11.15.0 与 Node ≥ 22.14.0。暂存后状态会先显示 `validating`（安全扫描），扫描完成才可审批。

## CI 发布：把 workflow 登记为 trusted publisher（OIDC，免 token）

现状：`release.yml` 已经在推送 `v*` 标签时触发，具备 `id-token: write`，并且只在“npm 上还没有这个版本”时才真正发布。
**目前它只会跳过**（日志：`dbx-readme@x.y.z is already published; skipping npm publish.`），因为包还没有登记 trusted publisher。这是预期行为，不是故障。

### 一次性配置（npm 网页，需包所有者）

1. 打开 `https://www.npmjs.com/package/dbx-readme/access`。
2. 在 **Trusted Publisher** 区域选 **GitHub Actions**，按下表填写：

| 字段 | 值 |
| --- | --- |
| Organization or user | `Dianboxi` |
| Repository | `dbx-readme` |
| Workflow filename | `release.yml`（**只写文件名**；填 `.github/workflows/release.yml` 会被拒） |
| Environment name | 留空（工作流未声明 `environment:`） |

3. 保存。npm 不发放长期 token：CI 用 GitHub 的 OIDC 临时凭据换取一次性发布权限。

### 之后的发布流程

```bash
# 1. 本地 bump 版本并提交：package.json / package-lock（2 处）/ src/cli.ts 的 VERSION
#    / test/cli.test.mjs 断言 / SKILL.md 的 metadata.version / docs/architecture.md 当前版本
npm version <patch|minor|major> --no-git-tag-version
npm run check && npm test
git commit -am "chore(release): <version>"
git push

# 2. 打标签并推送，由 CI 完成发布
git tag -a v<version> -m "dbx-readme <version>"
git push origin v<version>
```

工作流依次执行 `npm ci` → `npm run check` → `npm test` → 校验标签与 `package.json` 版本一致 → 若 npm 上尚无该版本则 `npm publish --provenance --access public`。
发布后 npm 包页面会出现 **Provenance** 徽标，可追溯到具体 commit 与 workflow run。

### 失败排查

| 现象 | 原因 |
| --- | --- |
| `404 Not Found - PUT` 或 `403 ... 2FA required` | trusted publisher 没保存成功，或组织名 / 仓库名 / workflow 文件名填错 |
| `Tag v… does not match package.json version …` | 标签与版本不一致：删标签重打 |
| 步骤被跳过并打印 `already published; skipping` | npm 上已有该版本，属正常 |
| provenance 相关报错 | 工作流缺 `id-token: write`，或运行环境不支持 OIDC |

两点边界：trusted publisher 与网页 passkey 是两条并行通道，登记后仍可在本地用 web 登录发布，两者不冲突；
若只想先验证一次，可不动 npm 设置，继续按“通行密钥 → web 登录”那条路走。

## 版本号与 tag

- `package.json.version` 与 git tag `v<version>` 必须一致，CI 与文档都依赖这一点。
- 0.x 阶段按语义化版本递增：破坏性改名 / CLI 标志变更走 minor，修复走 patch。
- 版本号一旦发布不可复用；出错时优先 `npm deprecate`，不要依赖 unpublish。

## 发布前检查

```bash
npm run check                 # tsc --noEmit
npm test                      # build + 38 项测试
npm pack                      # 人工核对 tarball 清单
npm publish --dry-run         # 确认文件数、体积、registry 与 access
```

`npm pack` 的清单应只包含 `bin/`、`dist/`、`skills/`、`package.json`、`README.md`、`LICENSE`、`THIRD_PARTY_NOTICES.md`。若出现 `test/`、`examples/`、`src/` 或 `.verification/`，先修 `files` 字段再继续。

安装烟测（用打出来的 tarball，而不是源码目录）：

```bash
cd "$(mktemp -d)" && npm init -y
npm install --no-audit --no-fund <repo>/dbx-readme-<version>.tgz
./node_modules/.bin/dbx --version
./node_modules/.bin/dbx init --cwd ./target --title "SMOKE TEST" --theme minimal
./node_modules/.bin/dbx generate --cwd ./target
./node_modules/.bin/dbx generate --cwd ./target --check
```

生成物应包含 `assets/banner/banner.light.svg` 与 `banner.dark.svg`，`--check` 应报告 up to date。

仓库自身也需要自洽：

```bash
node bin/dbx.mjs generate --readme README.md --check
node examples/generate-gallery.mjs --check
node examples/image-to-ascii/generate.mjs --check
node examples/pixel-game-vfx/fonts/verify-font.mjs
```

## 发布

```bash
npm publish
```

`prepublishOnly` 会自动再跑一次 `npm run check && npm test`；失败即中止，不会上传半成品。`publishConfig.access` 固定为 `public`。

## 发布后验证

```bash
npm view dbx-readme version dist.tarball
npx --yes dbx-readme@<version> --version
```

然后提交一个文档提交，把 README 与 `skills/dbx-readme/SKILL.md` 的 CLI 入口从 GitHub git 源改为 npm 版本：

```bash
npx --yes --package dbx-readme@<version> dbx --version
```

在 npm 发布之前，skill 只能通过源码 checkout 或 `npx --package github:Dianboxi/dbx-readme#v<version> dbx` 调用 CLI；后者依赖 npm 的 git 源支持（受限环境会报 `EALLOWGIT`，需 `--allow-git=root`），不应作为默认文档路径。

## Provenance

本地发布不带 provenance 声明。需要可验证构建来源时，走 CI 发布：workflow 需要 `id-token: write` 权限，并在 npm 侧把该 workflow 登记为 trusted publisher；此时由 CI 执行 `npm publish --provenance`。

不要把 `publishConfig.provenance` 写进 `package.json`：它会让本地 `npm publish` 直接失败。

## 回滚

- 24 小时内可 `npm unpublish dbx-readme@<version>`，但该版本号将永久作废，需要重新发一个新 patch 版本。
- 超过窗口期用 `npm deprecate dbx-readme@<version> "原因 + 建议版本"`，保留可安装性。
- git 侧回滚用 tag 删除 + 新 tag，不要 force-push `main`。
