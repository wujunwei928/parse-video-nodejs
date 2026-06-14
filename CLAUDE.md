# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目性质

这是 Go 版 `parse-video`（视频去水印解析服务，源码在 `/code/parse-video`）的 **TypeScript 移植**。一套代码部署到 Cloudflare Workers / Vercel Edge / Node。HTTP API（v1 + legacy 双套路由）与 Go 版**字节级对齐**——修改解析逻辑或响应格式时，务必对照 Go 源码 `/code/parse-video/parser/<name>.go` 与 `/code/parse-video/cmd/`。

## 常用命令

```bash
pnpm install
pnpm dev                    # Node 本地启动（默认 8080，PORT=9090 pnpm dev 可改）
pnpm test                   # 全量测试（vitest run）
pnpm test test/parsers/douyin.test.ts   # 单文件
pnpm test -t "图集"          # 按测试名过滤
pnpm typecheck              # tsc --noEmit（strict + noUncheckedIndexedAccess）
pnpm lint                   # eslint
pnpm build                  # tsc → dist/

pnpm deploy:cf:dev          # CF Workers 本地预览（8787）
pnpm deploy:cf              # CF Workers 部署（需 wrangler login）
# Vercel：vercel / vercel --prod（需 vercel CLI + login）
# 采集真实页面 fixture：pnpm tsx scripts/fetch-fixtures.ts <source> <url>（真实网络，仅本地手动）
```

测试**全程 mock fetch 不触网络**（见「测试策略」），单测须 ≤60s。

## 架构（big picture）

### 分层铁律：依赖单向 `core ← parsers ← server ← adapters`

- **`src/core/`** 运行时无关层。**仅依赖 `ky`，禁止 import `hono` 或 `node:*`**（改 core 后用 `grep -rE "from ['\"]hono['\"]|from ['\"]node:" src/core/` 自查，必须无输出）。提供：`fetchText`/`fetchWithRedirect`/`postText`（HTTP）、`getPath`（替代 gjson 的轻量 JSON 路径访问器）、`ParseError`/`ErrCodes`/`classifyParseError`、`matchUrlFromString`、UA 常量、类型。
- **`src/parsers/`** 26 个平台解析器 + 契约（`contract.ts`）+ 注册表（`registry.ts`）+ 入口路由（`index.ts`）。
- **`src/server/`** Hono 服务：`createApp()`（`app.ts`）组装中间件栈 + 路由；`config.ts` 全局 `configure(env)`/`getConfig()` 适配多运行时 env 来源。
- **`src/adapters/`** 三平台入口，都 `import { createApp }` 共用同一 app：`node.ts`（`@hono/node-server` + undici 代理 + serveStatic）、`cf-workers.ts`、`vercel.ts`。

### 平台解析器的注册机制（关键）

每个 `src/parsers/<name>.ts` 文件末尾调用 `registerParser('<source>', { urlParser, idParser })` 作为**模块加载副作用**。这些副作用由 `src/server/app.ts` 顶部的 `import '../parsers/<name>'` 触发——**新增平台必须同时：(1) 写 parser 文件 + registerParser；(2) 在 app.ts 顶部加 import；(3) 在 registry.ts 加 PlatformEntry 元数据**，缺一不可（漏 import 则该平台运行时未注册，解析会抛「parser 尚未注册」）。

### 解析模式（所有平台统一）

`fetch(网页/API) → 正则提取内嵌 JSON（window._ROUTER_DATA / __INITIAL_STATE__ 等）→ getPath() 取字段 → 组装 VideoParseInfo`。对照 Go 源逐字段映射。HTTP 三件套：
- `fetchText`（ky，跟随重定向）——绝大多数平台
- `fetchWithRedirect(policy)`——抖音/快手/B站/西瓜/皮皮虾/火山/Twitter 等需精细重定向控制，支持 `'manual'`（取首个 302 location）、`'follow'`、`predicate`（按路径决定是否跟随，仅快手用）
- `postText`——微博、最右、皮皮搞笑

### 多运行时适配的差异点

- **静态资源**：Node 用 `serveStatic`、CF 用 `wrangler [assets]` binding（`ASSETS.fetch`）、Vercel 构建时 `build:web` 拷到 `public/` 由 CDN 直服。
- **env**：Node/Vercel 启动时 `configure(process.env)`；CF Workers 的 env 每次 request 才到，故 `cf-workers.ts` 在 `fetch` 内 `configure(env)` 后**重新 `createApp()`**。
- **代理**：仅 Node 生效（`node.ts` 动态 `import('undici')` 创建 ProxyAgent 注入 `setDispatcherFactory`）；CF/Vercel 探测到 `PARSE_VIDEO_PROXY` 仅 `console.warn` 降级。

### 响应格式与错误分类（对齐 Go）

- v1：`{status:"success",data}` / `{status:"error",error:{code,message}}`
- legacy：`{code:200,msg:"解析成功",data}` / `{code:201,msg}`
- **`classifyParseError` 一律返回 422 PARSE_FAILED**（对齐 Go `cmd/response.go`）——结构化错误码（UNSUPPORTED_URL 等）在路由层预检时直接返回，不经过该函数。

## 测试策略

`test/helpers/mock-fetch.ts` 的 `mockFetch(routes)` 用 `vi.stubGlobal('fetch')` 全局替换 fetch，按 URL 匹配返回响应（含 302+location）。ky 与 fetchWithRedirect 都基于 fetch，**mock 一处覆盖全部 HTTP**。每个 parser 测试用**内联最小 fixture**（`JSON.stringify` 构造，避免手写 JSON 括号配平错误）验证字段映射，自包含、不触网络。

## 移植/解析的关键约束（踩坑点）

- **移动端 UA 必须**（`UA_MOBILE`）——桌面 UA 会导致多数平台解析失败。例外见 `src/core/user-agent.ts`：小红书/B站/Twitter 用桌面或专用 UA。
- **抖音 `a_bogus` 是 64 位随机串、`web_id` 是 `"75"+15位随机数字`——不是签名算法**，直接随机生成，切勿实现加密。
- **canonical 提取用正则**（`src/parsers/douyin.ts` 的 `extractCanonical`）——Workers/Vercel Edge 无 DOM，不能用 goquery/DOMParser。
- **美拍** 有 base64 自定义解码算法（`getHex`/`getDec`/`subStr`/`getPos`，见 `meipai.ts`，已导出 `getDec` 单测）；**绿洲/新片场** 原用 goquery，TS 改正则提取。
- **腾讯视频**响应是 JSONP（`QZOutputJson=` 前缀 + `;` 尾，需去壳）；**搜狐** vid 经 base64 编码在路径里；**梨视频** srcUrl 含 systemTime 占位需替换。
- `getPath` 支持点号/数字下标/`[n]`/含特殊字符字段（如 `video_(id)/page`）/数组过滤 `#(field=="value")`；数字段对数组取下标、对对象取数字 key（gjson 兼容，如度小视 `clarityUrl.1`）。

## 新增平台流程

1. 在 `src/parsers/registry.ts` 的 `PLATFORMS` 数组加 `PlatformEntry`（source/name/domains/supportsUrl/supportsId，对齐 Go `vars.go`）。
2. 对照 Go `/code/parse-video/parser/<name>.go` 写 `src/parsers/<name>.ts`：实现 `parseShareUrl`/`parseVideoId`，末尾 `registerParser`。
3. 在 `src/server/app.ts` 顶部加 `import '../parsers/<name>'`。
4. 写 `test/parsers/<name>.test.ts`：内联 fixture + `mockFetch`，断言具体字段值。
5. `pnpm test test/parsers/<name>.test.ts && pnpm typecheck` 验证。

## 文档

- 设计文档：`docs/superpowers/specs/2026-06-14-parse-video-ts-design.md`
- 实施计划：`docs/superpowers/plans/2026-06-14-parse-video-ts/00-INDEX.md`
- Go 源项目（移植对照）：`/code/parse-video`
