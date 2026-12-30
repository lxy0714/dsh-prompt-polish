# 提示词润色 · Prompt polish

[能做什么](#能做什么) · [用法](#用法) · [设置](#设置) · [重要边界](#重要边界) · [实测图片](#实测图片)

面向 **DeepSeek Harness** 的输入框提示词润色插件：在输入框工具栏点「润色」，先看改动对比，再决定是否采用。

这是一个 Web 界面插件，不会更换或修改模型，也不会自动发送消息。MIT 开源：允许使用、修改、fork 和再分发，请保留许可证和上游归属。

## 安装

本插件是一个 DSH bundle，包含 Host 端（`index.js`）与 Client 端（`client.js`），由 `cordis.patch.yml` 挂载。当前发布版本 **`v1.3.0`**，在 `package.json` 中声明支持 DSH `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4 || 0.3.0-rc.5 || 0.4.0-rc.2`，要求 Node.js `^24.22.3 || >=26.13.1`。

各版本的验证口径必须区分清楚：

- **`v1.0.0`** — 在 DSH `0.3.0-rc.1` 上实测通过完整界面流程（润色调用、改动对比、结果切换、三档对比、设置保存与「采用」替换草稿）。
- **`v1.0.1`** — 在 DSH `0.3.0-rc.2` + Node `24.22.3` 的隔离 profile 中验证了安装、组合加载与 Host 路由（配置读取、模型列表、空输入校验）。
- **`v1.1.0`** — 把 `0.3.0-rc.3`、`0.3.0-rc.4` 加入 `engines.dsh` 声明。**这两个版本只做了静态核对，没有在新版本上跑界面流程或 Host 集成验证**；插件功能代码自 `v1.0.0` 起未改动。若你在 rc.3 / rc.4 上使用，请按 [Issues](https://github.com/lxy0714/dsh-prompt-polish/issues) 反馈实际情况。
- **`v1.2.0`** — 传输层改进（取消、并发去重、批量提前终止）与 24 项 Host 自动化测试，详见下方版本记录。
- **`v1.2.1`** — 把 `0.3.0-rc.5` 加入 `engines.dsh`。在 DSH `0.3.0-rc.5` + Node `24.22.3` 的隔离 profile 中实测通过源码链接安装、Web Host 启动与 Host 路由（`/_dsh/prompt-polish/config`、`/models` 返回 200，空输入 `POST /polish` 返回 400）；24 项单元测试全部通过。**未调用真实模型、未重做界面效果验证。**
- **`v1.3.0`** — 把 `0.4.0-rc.2` 加入 `engines.dsh`。在 DSH `0.4.0-rc.2` + Node `24.22.3` 的隔离 profile 中实测通过源码链接安装、Web Host 启动与 Host 路由（`/_dsh/prompt-polish/config`、`/models` 返回 200，空输入 `POST /polish` 返回 400）；24 项单元测试全部通过。**未调用真实模型、未重做界面效果验证**；插件运行代码与 `v1.2.1` 逐字节相同。

其他 DSH 版本未列入声明，请勿假定兼容。

### 方式一：从 Releases 下载固定版本（推荐）

1. 打开 [Releases](https://github.com/lxy0714/dsh-prompt-polish/releases/tag/v1.3.0)，下载 `dsh-prompt-polish-1.3.0.tgz`（同页另附 `SHA256SUMS.txt` 用于校验）。
2. 通过 DSH 插件管理器添加该 TGZ 文件；或使用命令行（把 `<profile>` 换成你的实际 profile 名称）：

   ```sh
   dsh plugin --profile <profile> add ./dsh-prompt-polish-1.3.0.tgz
   ```

3. 启用插件并刷新或重启 DSH。

### 方式二：直接从 GitHub 安装

```sh
dsh plugin --profile web add github:lxy0714/dsh-prompt-polish#v1.3.0
```

桌面用户请使用应用自己的插件管理器及实际 profile，不要把 `web` 原样套到所有部署。

### 方式三：克隆源码后从本地目录安装

```sh
git clone https://github.com/lxy0714/dsh-prompt-polish.git
cd dsh-prompt-polish
```

克隆后在 **DSH 插件管理器**中选择本目录安装并启用，然后刷新或重启 DSH。

安装并启用后**刷新或重启 DSH，新建对话**，输入框工具栏右侧会出现「✦ 润色」按钮。如果没看到，请检查 设置 → 提示词润色 →「启用润色按钮」是否打开。

目前仅发布 GitHub，**未发布 npm**；`package.json` 保留 `private: true` 以避免误发布，不影响从 Git 仓库安装。

## 能做什么

- **先预览再采用**：点「润色」不会直接替换草稿，而是先弹出对比面板，显示「改动 / 结果 / 原文」三个标签。
- **5 档强度**：从「1 · 只修错字」到「5 · 详细规格」，覆盖轻度润色、标准润色、结构化重写。
- **6 种玩法**：标准润色、补全约束、压缩精简、拆成步骤、转英文、挑毛病。
- **多方案对比**：一次生成保守 / 标准 / 激进三档，选中哪一档就预览哪一档。
- **用量可见**：显示输入 / 输出 token 数和耗时，便于判断成本。
- **历史与撤销**：保留最近 5 条结果；「撤销」回到原文，「恢复」回到润色结果，主按钮在显示结果时变为「重新润色」。
- **模型可选**：默认跟随 DSH 当前默认模型，也可以在面板或设置中固定某个提供方和模型。

## 用法

1. 在输入框里写下草稿。
2. 点击工具栏右侧的 **✦ 润色**。
3. 在弹出的面板里查看「改动」（删除为红色划线、新增为绿色底）或切换到「结果」「原文」。
4. 按需调整底部的「玩法」「强度」「模型」，然后点「重跑」或「生成三档对比」。
5. 点 **采用**（或按 `Ctrl+Enter`）用结果替换草稿；按 `Esc` 或点面板外关闭，不改变草稿。

采用之后，工具栏会出现「撤销」；点它回到原文后会出现「恢复」，来回切换不会丢内容。

## 设置

打开 **设置 → 提示词润色**：

- **启用润色按钮**：关闭后工具栏不再显示润色按钮。
- **跟随默认模型**：打开时忽略固定模型，使用 DSH 当前默认模型；关闭后可指定提供方和模型。
- **默认强度**：1～5 档。
- **默认玩法**：标准润色 / 补全约束 / 压缩精简 / 拆成步骤 / 转英文 / 挑毛病。
- **长期偏好**：一段会附加到每次润色请求里的文字，例如「不要用 emoji，段落短一些」。留空表示不加。

所有选项修改后自动保存，不需要单独点保存。

## 重要边界

- 只改写输入框里的草稿，不会自动发送消息，不会修改会话历史，也不会创建新的对话。
- 点「润色」会把草稿内容发送给你配置的模型提供方；涉及敏感内容时请自行判断。
- 「采用」会**整体替换**当前草稿；若草稿里含有 `@` 文件引用或附件，请先确认是否需要保留。
- 撤销 / 恢复 / 历史只对当前页面有效，刷新或关闭页面后清空；历史最多保留 5 条。
- 「生成三档对比」会连续调用模型 3 次，会产生 3 次用量。
- 结果质量取决于所选模型；在 DSH 0.3.0-rc.1 上实测使用的是 `dp / deepseek-v4.1-flash`，其他模型未做效果验证。`v1.0.1` 在 DSH 0.3.0-rc.2 上只验证了安装、加载与 Host 路由，没有在 rc.2 上重新做真实模型的界面效果验证。`v1.1.0` 没有在 DSH 0.3.0-rc.3 / rc.4 上做任何运行验证，仅扩展了版本声明。`v1.2.1` 在 DSH 0.3.0-rc.5 上验证了安装、加载与 Host 路由；`v1.3.0` 在 DSH 0.4.0-rc.2 上验证了同样的安装、加载与 Host 路由；两者均未重新做真实模型的界面效果验证。
- 配置保存在用户目录的 `storages/dsh-prompt-polish.json`，不写入仓库。

## 权限与实现

- Host 端通过 `webServer` 注册同源 HTTP 路由 `/_dsh/prompt-polish/*`。DSH 的 webServer 分发层本身不做认证，所以本插件自己把关：
  - `Host` 头必须是回环地址（`127.0.0.1`、`localhost`、`[::1]`），且先经 WHATWG `URL` 解析再比对 hostname。早期的 `startsWith('127.0.0.1:')` 前缀匹配会放行 `127.0.0.1:62045@evil.com`（真实目标是 `evil.com`），已修复。
  - 含 `/`、`\`、`?`、`#`、`@` 或空白的 `Host` 一律拒绝，不交给解析器去猜。
  - 带 `Origin` 时必须与 `Host` 的 hostname **和端口**都一致；`Origin: null`（sandbox iframe、`file:` 文档）与 `file://` 等非 http(s) 起源一律拒绝。
- `POST /log` 有速率限制（每滚动 60 秒最多 60 条）与文件上限（512 KB，超出后轮转为 `client.log.1`），避免本机任意进程把这个端点当磁盘写入器。
- 请求体上限 256 KB；超出返回 413，非法 JSON 返回 400。
- **取消**：`POST /polish` 与 `/polish/batch` 会把客户端断开（面板关闭、页面刷新、连接中断）转成 `AbortSignal` 传给 `ctx.llm.stream()`。调用方走后不再继续生成，`/polish/batch` 也不会再发起剩余档位。
- **并发去重**：同一 `(text, provider, model, strength, mode, sessionId)` 的并发请求合并为一次模型调用，两个调用方拿到同一份结果。串行重复请求不去重；任一参数不同也不去重。
- 润色调用走 DSH 的 `ctx.llm.stream()`，使用当前默认或设置里指定的 provider / model。**本插件不自行发起任何网络请求**，也不读取凭据。
- Client 端通过 `conversation.input.right` 插槽注入工具栏按钮，通过 `settings.section` 注入设置页。渲染只用 React 文本节点，不使用 `innerHTML` / `dangerouslySetInnerHTML` / `eval`。
- 错误日志只记录 `where` / `message` / `stack`，**不记录用户草稿内容**。
- 源码文件：`index.js`（Host）、`client.js`（Client）、`cordis.patch.yml`（挂载点）、`locale/*.json`（元数据）、`icon.svg`（图标）。

### 已知边界

- 这些路由没有 token 认证。任何能在本机发 HTTP 请求的进程都可以伪造 `Host: localhost:<port>` 调用它们，从而消耗你配置的模型额度。这是本插件的设计边界，不是缺陷修复项；如果你需要更强的隔离，请只在受信任的单用户机器上启用。
- `body.provider` / `body.model` 由调用方指定，插件不做白名单校验（否则会与用户自定义 provider 冲突）。它只能选择 DSH 已配置的 provider，不会凭空创建凭据。

## 升级、卸载与反馈

升级前先备份自己改过的源码，在插件管理器里更新后刷新或重启 DSH。卸载只移除本插件，不要删除 DSH 的会话或其他插件数据。

反馈请到 [Issues](https://github.com/lxy0714/dsh-prompt-polish/issues)，请附 DSH 版本、插件版本、最小复现和已脱敏的错误信息；不要上传令牌、整个 profile、会话原文或私人项目。

### 版本记录

- **`v1.3.0`** — 兼容 DSH `0.4.0-rc.2`：`engines.dsh` 追加 `0.4.0-rc.2`。核对了 rc.2 SDK 中仍然存在的 `webServer` / `llm` 服务与 `conversation.input.right` / `settings.section` 客户端插槽；在隔离的 `0.4.0-rc.2` profile 中实测源码链接安装、Web Host 启动与 Host 路由（`/_dsh/prompt-polish/config`、`/_dsh/prompt-polish/models` 返回 200，空输入 `POST /_dsh/prompt-polish/polish` 返回 400），24 项单元测试通过。插件运行代码（`index.js`、`client.js`）与 `v1.2.1` 逐字节相同；未调用真实模型、未重做界面效果验证。
- **`v1.2.1`** — 兼容 DSH `0.3.0-rc.5`：`engines.dsh` 追加 `0.3.0-rc.5`。该版 DSH 官方改动仅涉及 `pwsh` 工具参数兼容与后台任务状态显示，本插件依赖的 `webServer` / `llm` 服务与 `conversation.input.right` / `settings.section` 插槽未变；已在隔离的 rc.5 profile 中实测安装、加载与 Host 路由（`/config`、`/models` 返回 200，空输入 `/polish` 返回 400），24 项单元测试通过。插件运行代码（`index.js`、`client.js`）未改。
- **`v1.2.0`** — 传输层行为改进：请求中止信号接到模型流（关掉面板或刷新页面即取消生成，不再空烧 token，三档对比最多省 3 次调用）；同一草稿的并发请求合并为一次计费；`/polish/batch` 在调用方离开后不再发起后续档位。同时把 Host 端的安全与传输行为固化为 24 项自动化测试（`test/host.test.mjs`、`test/transport.test.mjs`），并加入 CI（Node 24.22.3 + 24 双矩阵）。
- **`v1.1.1`** — 安全加固，无功能变更：`Host`/`Origin` 校验改为 URL 解析后精确比对（修复 `127.0.0.1:62045@evil.com` 这类前缀绕过，并在 `Host` 含 `/ \ ? # @` 或空白时直接拒绝）；拒绝 `Origin: null` 与非 http(s) 起源；`Origin` 端口必须与 `Host` 一致；`POST /log` 增加每分钟 60 条限流与 512 KB 文件上限（超出轮转）。插件代码与 `v1.1.0` 功能等价。
- **`v1.1.0`** — 兼容性声明更新：`engines.dsh` 扩展为 `0.3.0-rc.1 || 0.3.0-rc.2 || 0.3.0-rc.3 || 0.3.0-rc.4`，纳入 DSH `0.3.0-rc.3` 与 `0.3.0-rc.4`。**口径说明**：这两个新版本只做了静态核对（`cordis.patch.yml` 引用的宿主服务 `webServer` / `llm`、客户端插槽 `conversation.input.right` / `settings.section` 在该版本仍然存在），**没有**在新版本上重跑界面流程、Host 集成或真实模型调用。插件功能代码与 `v1.0.1` 完全相同，无任何行为变更；本版本只改 `package.json` 的 `engines.dsh` 与本文档。
- **`v1.0.1`** — 兼容 DSH `0.3.0-rc.2`：`engines.dsh` 精确声明 `0.3.0-rc.1 || 0.3.0-rc.2`；`engines.node` 对齐 DSH 0.3.0-rc.2 的 `^24.22.3 || >=26.13.1`。插件功能代码与 `v1.0.0` 相同，无新增模型调用或行为变更。
- **`v1.0.0`** — 首个公开发布：预览对比浮层、5 档强度、6 种玩法、三档对比、历史/撤销/恢复、可配置模型与长期偏好。

[许可证](LICENSE)

## 实测图片

### 1. 输入框工具栏里的「润色」按钮

![输入框工具栏里的润色按钮](docs/images/01-compose-button.png)

图 1：输入草稿后，工具栏右侧显示「✦ 润色」，与模型选择、权限等原生控件处于同一行。文件 `docs/images/01-compose-button.png`，原图 1180×222 px，建议显示宽度 900 px。

### 2. 改动对比浮层

![改动对比浮层](docs/images/02-diff-preview.png)

图 2：点击「润色」后贴着输入框弹出的面板。当前在「改动」标签，原文删除部分为红色划线，新增部分为绿色底；底部可切换玩法、强度（1～5）、模型，并显示用量与耗时。文件 `docs/images/02-diff-preview.png`，原图 812×576 px，建议显示宽度 780 px。

### 3. 结果视图

![结果视图](docs/images/03-result-view.png)

图 3：切换到「结果」标签，可完整阅读润色后的提示词，再决定是否采用。文件 `docs/images/03-result-view.png`，原图 812×552 px，建议显示宽度 780 px。

### 4. 生成三档对比

![生成三档对比](docs/images/04-three-variants.png)

图 4：点击「生成三档对比」后，面板顶部出现「保守 / 标准 / 激进」三个方案，可逐一点选预览，再采用其中一份。文件 `docs/images/04-three-variants.png`，原图 812×480 px，建议显示宽度 780 px。
