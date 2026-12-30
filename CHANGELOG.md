# 版本记录 / Changelog

[中文](#中文) · [English](#english)

## 中文

### 1.3.0 — 兼容 DSH 0.4.0-rc.2

- `engines.dsh` 扩展为 `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4 || 0.3.0-rc.5 || 0.4.0-rc.2`；Node 要求保持 `^24.22.3 || >=26.13.1`。DSH 0.4 的若干接口（Agent 创建、会话 fork、工具注册表、压缩策略）有破坏性变更，但本插件依赖的 `webServer` / `llm` 宿主服务与 `conversation.input.right` / `settings.section` 客户端插槽在 rc.2 SDK 中仍然存在，插件运行代码无需改动。
- **实测**（Node `24.22.3`）：`index.js`、`client.js` 语法检查通过；`test/host.test.mjs` 与 `test/transport.test.mjs` 共 24 项全部通过。在隔离的 DSH `0.4.0-rc.2` profile 中通过源码链接安装并启动 Web Host 后：`GET /_dsh/prompt-polish/config` 返回 200，`GET /_dsh/prompt-polish/models` 返回 200，空输入 `POST /_dsh/prompt-polish/polish` 返回 400（符合设计）。
- **未做**：没有调用真实模型，没有在 rc.2 上重做真实模型的界面效果验证；本次是安装、加载与 Host 路由层验证。`index.js` 与 `client.js` 与 `v1.2.1` 逐字节相同；本版只改 `package.json`、README 与版本记录。

### 1.2.1 — 兼容 DSH 0.3.0-rc.5

- `engines.dsh` 由 `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4` 扩展为 `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4 || 0.3.0-rc.5`。
- **适配核对**：DSH `0.3.0-rc.4 → 0.3.0-rc.5` 的官方改动仅涉及 `pwsh` 工具省略 `description` 时的参数兼容与前台命令超时转入后台后的状态显示；本插件依赖的宿主服务 `webServer`、`llm` 与客户端插槽 `conversation.input.right`、`settings.section` 在 rc.5 中均仍然存在（已在 rc.5 SDK 中核对）。
- **实测**：在 Node `24.22.3` 上，24 项单元测试全部通过；在隔离的 DSH `0.3.0-rc.5` profile 中从源码链接安装并启动 Web Host，`GET /_dsh/prompt-polish/config` 返回 200，`GET /_dsh/prompt-polish/models` 返回 200，空输入 `POST /_dsh/prompt-polish/polish` 返回 400。未调用真实模型，也未重做界面效果验证。
- 插件运行代码（`index.js`、`client.js`）与 `v1.2.0` 逐字节相同；本版只改 `package.json` 的版本与 `engines.dsh`、README 与版本记录。

### 1.2.0 — 取消信号、并发去重与自动化测试

- **取消**：`POST /polish` 与 `POST /polish/batch` 现在把客户端断开（面板关闭、页面刷新、连接中断）转成 `AbortSignal` 传给 `ctx.llm.stream()`。此前 `runOne()` 已接受 `signal` 参数但两处调用都没传，导致调用方走后模型仍在生成、照样计费；`/polish/batch` 顺序调用三档，最多白花三次。现在调用方一走即取消，且不再向已关闭的 socket 写响应。
- **并发去重**：同一 `(text, provider, model, strength, mode, sessionId)` 的并发请求合并为一次模型调用，两个调用方拿到同一份结果。快速连点两次「润色」不再付两次钱。串行重复请求不去重；任一影响结果的参数不同也不去重。
- **批量提前终止**：`/polish/batch` 在每个档位发起前检查中止状态，调用方离开后不再发起剩余档位。
- **测试**：新增 24 项自动化测试——`test/host.test.mjs`（17 项，请求准入、路由行为、体积上限、日志限流与轮转）与 `test/transport.test.mjs`（7 项，取消与去重）。此前 Host 端没有任何测试，安全边界只靠手工验证。
- **CI**：新增 `.github/workflows/ci.yml`，Node `24.22.3`（engines 下限）与 `24`（浮动）双矩阵，执行语法检查、`engines.node` 断言、主机测试、包清单校验、文档与版本一致性检查、发行包构建校验。
- 插件功能与 `v1.1.1` 相同；本版只在传输行为与工程保障上有变化。

### 1.1.1 — 安全加固

- **`Host` 前缀绕过（真实漏洞修复）**：旧实现用 `startsWith('127.0.0.1:')` 匹配原始头，`Host: 127.0.0.1:62045@evil.com` 会通过检查，而 WHATWG `URL` 解析后真实 host 是 `evil.com`。改为先解析出 hostname 再与白名单精确比对；含 `/`、`\`、`?`、`#`、`@` 或空白的 `Host` 直接拒绝。
- **`Origin` 端口必须一致**：此前只比 host，`Origin: http://localhost:9999` 能驱动 62045 上的路由。
- **拒绝不透明与非 HTTP 起源**：`Origin: null`（sandbox iframe、`file:` 文档）与 `file:` / `data:` 起源显式拒绝。
- **`POST /log` 加上限**：该端点除回环 Host 检查外无认证，此前可被本机任意进程当无上限磁盘写入器。现有滚动 60 条/分钟限额（超出返 429）与 512 KB 文件上限（超出轮转为 `client.log.1`）。

### 1.1.0 — 兼容性声明扩展

- `engines.dsh` 由 `0.3.0-rc.1 || 0.3.0-rc.2` 扩展为 `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4`。
- **口径说明**：`rc.3` 与 `rc.4` 只做了静态核对（`cordis.patch.yml` 引用的宿主服务与客户端插槽仍存在），没有在新版本上重跑界面流程或 Host 集成。插件功能代码与 `v1.0.1` 完全相同。

### 1.0.1 — 兼容 DSH 0.3.0-rc.2

- `engines.dsh` 精确声明 `0.3.0-rc.1 || 0.3.0-rc.2`；`engines.node` 对齐 DSH `0.3.0-rc.2` 的 `^24.22.3 || >=26.13.1`。
- 在 DSH `0.3.0-rc.2` + Node `24.22.3` 的隔离 profile 中验证了安装、组合加载与 Host 路由（配置读取、模型列表、空输入校验）。

### 1.0.0 — 首个公开发布

- 预览对比浮层、5 档强度、6 种玩法、三档对比、历史/撤销/恢复、可配置模型与长期偏好。

## English

### 1.3.0 — DSH 0.4.0-rc.2 compatibility

- `engines.dsh` extended to `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4 || 0.3.0-rc.5 || 0.4.0-rc.2`; the Node requirement stays `^24.22.3 || >=26.13.1`. DSH 0.4 includes breaking changes in Agent creation, session fork, tool registries and compaction, but the `webServer` / `llm` Host services and `conversation.input.right` / `settings.section` client slots used by this plugin still exist in the rc.2 SDK, so plugin runtime code needed no change.
- **Verified on Node `24.22.3`:** syntax checks for `index.js` and `client.js` pass; all 24 unit tests in `test/host.test.mjs` and `test/transport.test.mjs` pass. In an isolated DSH `0.4.0-rc.2` profile installed from the source link, the started Web Host answered `GET /_dsh/prompt-polish/config` with 200, `GET /_dsh/prompt-polish/models` with 200, and an empty `POST /_dsh/prompt-polish/polish` with 400 as designed.
- **Not done:** no real model was called and the UI effect was not re-verified on rc.2; this is an install/load/Host-route verification. `index.js` and `client.js` are byte-identical to `v1.2.1`; this release only changes `package.json`, the README and the changelog.

### 1.2.1 — DSH 0.3.0-rc.5 compatibility

- `engines.dsh` extended from `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4` to also list `0.3.0-rc.5`.
- **Adaptation check.** The official `0.3.0-rc.4 → 0.3.0-rc.5` delta only touches the `pwsh` tool accepting an omitted `description` and background-job status display; the Host services `webServer` and `llm` and client slots `conversation.input.right` and `settings.section` used by this plugin still exist in rc.5 (checked in the rc.5 SDK).
- **Verification.** On Node `24.22.3` all 24 unit tests pass. In an isolated DSH `0.3.0-rc.5` profile installed from the source link, the started Web Host answered `GET /_dsh/prompt-polish/config` with 200, `GET /_dsh/prompt-polish/models` with 200, and an empty `POST /_dsh/prompt-polish/polish` with 400. No real model was called and the UI effect was not re-verified.
- Plugin runtime code (`index.js`, `client.js`) is byte-identical to `v1.2.0`; this release only changes `package.json` version and `engines.dsh`, the README and the changelog.

### 1.2.0 — Cancellation, request dedupe and automated tests

- **Cancellation.** `POST /polish` and `POST /polish/batch` now turn a client disconnect (panel closed, page refresh, dropped connection) into an `AbortSignal` passed to `ctx.llm.stream()`. `runOne()` already accepted a `signal` argument but neither call site passed one, so a departed caller left the model generating — and billing — with nobody to read the result. `/polish/batch` issues three sequential specs, so that was up to three wasted completions. Nothing is now written to a closed socket.
- **Request dedupe.** Concurrent requests with the same `(text, provider, model, strength, mode, sessionId)` share one model call; both callers receive the same result. Double-clicking the polish button no longer pays twice. Sequential repeats and any request whose options differ are not deduplicated.
- **Early batch exit.** `/polish/batch` checks the abort state before each spec, so no further tiers start once the caller is gone.
- **Tests.** 24 automated tests: `test/host.test.mjs` (17 — request admission, route behaviour, body limits, log rate limit and rotation) and `test/transport.test.mjs` (7 — cancellation and dedupe). The Host half previously had no tests at all; its security boundary was verified by hand.
- **CI.** New `.github/workflows/ci.yml` on a Node `24.22.3` / `24` matrix: syntax checks, an `engines.node` assertion, the Host tests, package-manifest validation, docs/version consistency, and packed-artifact checks.
- Plugin behaviour is otherwise identical to `v1.1.1`.

### 1.1.1 — Security hardening

- **Host prefix bypass (real fix).** The old check compared the raw header with `startsWith('127.0.0.1:')`, so `Host: 127.0.0.1:62045@evil.com` passed even though WHATWG `URL` parses that authority to `evil.com`. The authority is now parsed and its hostname matched against an exact allow-list; any `/`, `\`, `?`, `#`, `@` or whitespace is refused outright.
- **Origin port must match**, so `Origin: http://localhost:9999` cannot drive routes served on 62045.
- **Opaque and non-HTTP origins refused** — `Origin: null` (sandboxed iframe, `file:` document) plus `file:` and `data:` origins.
- **`POST /log` bounded** to a rolling 60 reports/minute (429 beyond) with a 512 KB rotating file cap, so a local process cannot use it as an unbounded disk writer.

### 1.1.0 — Compatibility declaration

- `engines.dsh` extended from `0.3.0-rc.1 || 0.3.0-rc.2` to also list `0.3.0-rc.3` and `0.3.0-rc.4`.
- **Admission basis:** `rc.3` and `rc.4` received a static check only (the host services and client slots referenced by `cordis.patch.yml` still exist); no UI flow or Host integration was re-run on them. Plugin code is unchanged from `v1.0.1`.

### 1.0.1 — DSH 0.3.0-rc.2 support

- `engines.dsh` pins `0.3.0-rc.1 || 0.3.0-rc.2`; `engines.node` follows DSH `0.3.0-rc.2` as `^24.22.3 || >=26.13.1`.
- Verified install, bundle loading and Host routes (config read, model list, empty-input validation) in an isolated profile on DSH `0.3.0-rc.2` with Node `24.22.3`.

### 1.0.0 — First public release

- Diff preview overlay, 5 strength levels, 6 modes, three-way comparison, history/undo/restore, configurable model and long-term style note.
