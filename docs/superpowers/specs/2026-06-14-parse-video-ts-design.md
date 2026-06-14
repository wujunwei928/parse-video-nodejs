# parse-video TypeScript 版设计文档

- **日期**：2026-06-14
- **状态**：设计已评审通过，待生成实施计划
- **参考项目**：`/code/parse-video`（Go 版视频去水印解析服务）
- **目标产物**：一个可同时部署到 Cloudflare Workers、Vercel、Node 的 TypeScript 解析服务，行为与 Go 版对齐

---

## 1. 背景与目标

Go 版 `parse-video` 是一个纯解析、无状态的视频去水印服务，支持 25+ 国内平台，提供 CLI 与 HTTP API。本设计将其核心解析能力与 HTTP 服务移植到 TypeScript，使其能在边缘平台（Cloudflare Workers、Vercel Edge）与传统 Node 环境部署。

**核心目标**：

- 一套代码，多平台部署（CF Workers / Vercel Edge / Vercel Node / 纯 Node）
- HTTP API 行为、响应格式与 Go 版**字节级对齐**，方便现有调用方零改动迁移
- 覆盖 Go 版全部平台
- 解析器核心保持运行时无关、零运行时依赖，未来可独立拆包

---

## 2. 源项目（Go 版）分析

### 2.1 架构

- **策略 + 工厂模式**：每个平台一个 parser，实现 `videoShareUrlParser` / `videoIdParser` 接口；`videoSourceInfoMapping` 按 source 映射到 parser
- **纯解析、无状态**：每次请求独立处理，无数据库、无缓存
- **入口**：`parser/parser.go`（路由）、`parser/vars.go`（类型 + 接口 + 注册表）、`parser/client.go`（HTTP 客户端工厂 + 代理注入）
- **服务层**：`cmd/`（Gin HTTP server + Cobra CLI + 中间件）

### 2.2 解析逻辑的本质模式

**所有平台都是：`fetch(网页) → 正则提取内嵌 JSON → 字段映射`**，没有任何复杂的 JS 签名/加密。

典型示例：

- 抖音：GET `iesdouyin.com/share/video/{id}` → 正则提 `window._ROUTER_DATA`
- 快手：跟随重定向到 `/fw/photo/` → 正则提 `window.INIT_STATE`
- 小红书：GET 分享链接 → 正则提 `window.__INITIAL_STATE__`
- 抖音图集 API 的 `a_bogus` 是 **64 位随机字符串**（`randSeq(64)`），`web_id` 是 `"75" + 15位随机数字`，**均非真实签名**

### 2.3 关键依赖与替代方案

| Go 依赖 | 作用 | TS 替代 |
|---------|------|---------|
| `go-resty/resty` | HTTP 客户端（可控重定向） | **ky**（常规请求）+ **自研 `fetchWithRedirect`**（精细重定向） |
| `tidwall/gjson` | JSON 路径取值 | **自研轻量 `getPath`** 访问器 |
| `golang.org/x/net/html` | HTML 解析（仅抖音 canonical） | **正则提取**（Workers 无 DOM） |
| `gin-gonic/gin` | Web 框架 | **Hono** |
| `spf13/cobra` | CLI | **不移植**（边缘无文件系统） |
| `golang.org/x/time/rate` | 限流 | **不移植**（边缘无状态，本轮不做限流） |

---

## 3. 技术可行性结论

- ✅ **核心解析 100% 可移植**：fetch + 正则 + JSON 提取全是 Web 标准能力
- ⚠️ **三处需要替换/适配**：gjson 路径语法、内存限流（本轮不做）、HTTP 代理（Edge 降级）
- ❌ **不可移植（本轮不做）**：CLI、文件下载（无文件系统）、内存级 IP 限流（边缘无状态）

---

## 4. 关键决策记录

| 决策点 | 选择 | 理由 |
|--------|------|------|
| 运行时栈 | Hono 一套代码多平台 | 契合「适合多平台部署」诉求；核心运行时无关 |
| 功能范围 | Web UI + Basic Auth + HTTP 代理（不做限流） | 用户明确选择 |
| API 兼容 | 完全对齐 Go 版（v1 + legacy 双套路由） | 现有调用方零改动迁移 |
| 平台覆盖 | 全部平台一次移植 | 工作量大但一步到位，开发分 3 批验收 |
| 项目形态 | 单包内部分层 | 简单直接；`core` 保持零依赖，未来可拆包 |
| HTTP 库 | ky 为主 + 自研重定向工具 | ky 处理常规请求简洁；快手/抖音精细重定向 ky 不覆盖，必须自研 |
| 测试框架 | Vitest | 多运行时友好、快 |
| 包管理器 | pnpm | 默认推荐 |

### 4.1 「多平台 + HTTP 代理」张力的处理

代理只在 Node 运行时可用（CF Workers / Vercel Edge 不支持 socket 级代理）。设计为**运行时能力探测**：core 层暴露 `setDispatcherFactory` 注入点；Node adapter 注入 undici `ProxyAgent`，Edge adapter 探测到配置则 `console.warn` 降级提示。core 不依赖 undici，仅 `adapters/node.ts` 一处依赖。

---

## 5. 架构总览

### 5.1 分层铁律

依赖只能向下游流动：`core` ← `parsers` ← `server` ← `adapters`。

- `core`：运行时无关、零运行时依赖、不 import hono/node
- `parsers`：依赖 `core`
- `server`：依赖 `core` + `parsers` + `hono`
- `adapters`：依赖 `server` + 各运行时特定库

### 5.2 目录结构

```
parse-video-nodejs/
├── src/
│   ├── core/                  # 🟢 运行时无关层（零运行时依赖）
│   │   ├── types.ts           # VideoParseInfo / ImgInfo / PlatformInfo
│   │   ├── http.ts            # ky 封装 + fetchWithRedirect + dispatcher 注入点
│   │   ├── json-path.ts       # 轻量 JSON 路径访问器（替代 gjson）
│   │   ├── url.ts             # URL 正则提取
│   │   ├── errors.ts          # ParseError + 错误码 + classifyParseError
│   │   └── user-agent.ts      # UA 常量（移动端 + 小红书桌面端）
│   ├── parsers/               # 🟡 平台解析器
│   │   ├── registry.ts        # source → {domains, urlParser, idParser}
│   │   ├── index.ts           # ParseVideoShareUrl / ParseVideoId / batch
│   │   └── <platform>.ts      # 每平台一文件，对齐 Go 的 parser/*.go
│   ├── server/                # 🔵 Hono 服务层
│   │   ├── app.ts             # Hono 实例 + 中间件栈 + 路由注册
│   │   ├── config.ts          # 类型化环境变量
│   │   ├── response.ts        # sendSuccess / sendError / sendLegacy
│   │   ├── routes/
│   │   │   ├── v1.ts          # /api/v1/*
│   │   │   ├── legacy.ts      # /video/share/url/parse、/video/id/parse
│   │   │   └── meta.ts        # health / platforms / 根路径 Web UI
│   │   └── middleware/
│   │       ├── cors.ts
│   │       ├── basic-auth.ts
│   │       ├── logger.ts
│   │       └── error.ts       # app.onError 全局兜底
│   ├── adapters/              # 🟣 运行时入口（都 import 同一个 app）
│   │   ├── cf-workers.ts      # export default app
│   │   ├── vercel.ts          # export default app
│   │   └── node.ts            # @hono/node-server 启动 + 注入代理
│   └── web/                   # 前端静态（原样搬自 Go templates/+static/）
│       ├── index.html
│       └── static/{css,js,favicon.png}
├── test/                      # Vitest
│   ├── core/*.test.ts
│   ├── parsers/*.test.ts
│   ├── server/*.test.ts
│   └── fixtures/              # 真实页面快照（mock fetch 用）
├── scripts/
│   └── fetch-fixtures.ts      # 本地抓取真实页面存档
├── wrangler.toml              # CF Workers 配置
├── vercel.json                # Vercel 配置
├── package.json / tsconfig.json / README.md
```

---

## 6. core 运行时无关层

### 6.1 `types.ts`

```ts
export interface Author { uid: string; name: string; avatar: string }
export interface ImgInfo { url: string; live_photo_url: string }
export interface VideoParseInfo {
  author: Author
  title: string
  video_url: string
  music_url: string
  cover_url: string
  images: ImgInfo[]
}
export interface PlatformInfo {
  source: string; name: string; url_parse: boolean; id_parse: boolean
}
```

JSON 字段名保持 snake_case，**响应字节级对齐 Go 版**。

### 6.2 `http.ts` — HTTP 客户端（移植技术风险点）

**两条路径，边界清晰**：

**(a) ky 主客户端** — 处理 22 个常规平台

```ts
import ky from 'ky'
export async function fetchText(url: string, opts: {
  ua?: string; extraHeaders?: Record<string,string>; timeoutMs?: number
}): Promise<{ url: string; status: number; body: string }>
// 内部：ky(url, { headers: {UA}, timeout, redirect: 'follow' }).text()
```

**(b) 自研 `fetchWithRedirect`** — 仅抖音（manual）、快手（predicate）使用

```ts
type RedirectPolicy =
  | 'follow'
  | 'manual'                                    // 对应 resty.NoRedirectPolicy
  | ((req: Request, via: Request[]) => boolean) // 对应 resty.RedirectPolicyFunc

interface HttpResult {
  url: string; status: number
  location: string | null   // manual 模式取的 Location
  body: string; headers: Headers
}
export async function fetchWithRedirect(url: string, opts: {
  ua?: string
  redirect?: RedirectPolicy   // 默认 'follow'
  maxRedirects?: number       // 默认 10，防循环
  extraHeaders?: Record<string,string>
  timeoutMs?: number          // 默认 15000，AbortSignal.timeout
}): Promise<HttpResult>
```

实现：基于原生 fetch `redirect: 'manual'` + 手动跟随循环；每跳根据 `redirect` 策略决定是否继续。

**(c) 代理 dispatcher 注入点**

```ts
let dispatcherFactory: { getDispatcher?: () => unknown } = {}
export function setDispatcherFactory(f: typeof dispatcherFactory) { dispatcherFactory = f }
```

ky 与 `fetchWithRedirect` 调用时统一从 `dispatcherFactory` 取 dispatcher 注入（Node 下为 undici dispatcher）。**core 不依赖 undici**。

### 6.3 `json-path.ts` — 替代 gjson

```ts
export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue }
export function getPath(data: unknown, path: string): JsonValue | undefined
export function getPath<T>(data: unknown, path: string, fallback: T): JsonValue | T
```

**支持的语法**（覆盖 Go 代码中 gjson 的全部用法）：

- `.field` 点号访问：`a.b.c`
- `.0` / `[0]` 数字下标：`video.play_addr.url_list.0`
- `#(field=="value")` 数组过滤取首匹配：`filter_list.#(aweme_id=="xxx")`
- 含特殊字符的字段名：`loaderData.video_(id)/page.videoInfoRes.item_list.0`

**不引入 `jsonpath-plus`**（体积大、Edge 兼容需验证）；现有用法收敛，自研覆盖即可。纯函数，极易单测。

### 6.4 `url.ts`

```ts
// 对齐 Go utils.RegexpMatchUrlFromString
export function matchUrlFromString(str: string): string
// 正则：/https?:\/\/[\w.-]+[\w\/-]*[\w.-:]*\??[\w=&:\-+%.]*\/*/
// 提取失败抛 ParseError(MISSING... / UNSUPPORTED_URL)
```

### 6.5 `errors.ts`

```ts
export const ErrCodes = {
  MissingParameter: 'MISSING_PARAMETER',
  UnsupportedURL: 'UNSUPPORTED_URL',
  UnsupportedSource: 'UNSUPPORTED_SOURCE',
  IDParseNotSupported: 'ID_PARSE_NOT_SUPPORTED',
  ParseFailed: 'PARSE_FAILED',
  Unauthorized: 'UNAUTHORIZED',
  RateLimited: 'RATE_LIMITED',
  Internal: 'INTERNAL_ERROR',
} as const

export class ParseError extends Error {
  constructor(public code: string, message: string, public status = 400) {
    super(message)
  }
}

// 对齐 Go classifyParseError：parser 抛出的任何错一律 422 PARSE_FAILED
export function classifyParseError(err: unknown): { status: number; code: string }
```

---

## 7. parsers 解析器层

### 7.1 契约

```ts
export interface ShareUrlParser {
  parseShareUrl(shareUrl: string): Promise<VideoParseInfo>
}
export interface IdParser {
  parseVideoId(videoId: string): Promise<VideoParseInfo>
}
```

每个平台导出一个实现上述方法（按需）的对象，贴近 Go struct，方便逐行对照移植。

### 7.2 注册表（`registry.ts`）

对齐 Go `videoSourceInfoMapping`：

```ts
export interface PlatformEntry {
  source: string          // 'douyin'
  name: string            // 显示名，整体搬 Go platformNames
  domains: string[]       // 域名匹配列表
  urlParser?: ShareUrlParser
  idParser?: IdParser
}
export const PLATFORMS: PlatformEntry[] = [ /* 全部平台 */ ]
```

### 7.3 入口路由（`index.ts`）

```ts
// 对齐 Go parser.go —— 严格保持匹配语义
export async function parseVideoShareUrl(shareUrl: string): Promise<VideoParseInfo>
  // 遍历 PLATFORMS，domains.some(d => shareUrl.includes(d)) 匹配（对齐 strings.Contains）
export async function parseVideoShareUrlByRegexp(msg: string): Promise<VideoParseInfo>
  // 先 matchUrlFromString 再 parseVideoShareUrl
export async function parseVideoId(source: string, id: string): Promise<VideoParseInfo>
export async function batchParseVideoId(source: string, ids: string[]): Promise<Map<string, { info?: VideoParseInfo; error?: unknown }>>
  // Promise.all 并发（对齐 Go goroutine + semaphore）
```

### 7.4 难点平台实现策略

**① 抖音（`douyin.ts`）— 重定向 + 图集分支**

```
v.douyin.com/xxx ──manual redirect──▶ Location 解析 videoId
iesdouyin.com / douyin.com ──路径解析 videoId (parseVideoIdFromPath)
                      │
        GET iesdouyin.com/share/video/{id}
                      │
       正则提 canonical <link> ──含 /note/ ?──┐
                          是图集                  否视频
                           │                       │
          GET slidesinfo API        正则提 window._ROUTER_DATA
         (a_bogus=randSeq(64),       json-path 取 item_list.0
          web_id="75"+15位随机数)        │
                           └──── 字段映射 ────┘
                  视频 URL 再走 manual redirect 取真实地址 (getRedirectUrl)
```

关键点：
- `a_bogus` / `web_id` **随机生成**，非签名，直接搬 `randSeq` / 随机数字逻辑
- canonical 提取：Workers 无 DOM，改正则 `/<link[^>]*rel=["']canonical["'][^>]*>/i` 后抠 href
- 图集非 webp 图片优先（对齐 `getNoWebpUrl`）

**② 快手（`kuaishou.ts`）— 自定义重定向策略**

```ts
await fetchWithRedirect(shareUrl, {
  redirect: (req) => /^\/short-video\/[^/]+\/?$/.test(new URL(req.url).pathname),
  maxRedirects: 10,
})
// Location 中 /fw/long-video/ → /fw/photo/ 替换后 GET
// 正则提 window.INIT_STATE，遍历找含 result+photo 的节点
```

**③ 小红书（`redbook.ts`）— 图集 + LivePhoto**

- ⚠️ **桌面 UA**（Chrome/129 Edg/129），非移动端
- 正则提 `window.__INITIAL_STATE__`
- 有 video_url → 视频；否则遍历 imageList 拼图集（spectrum/ 前缀判断、notes_pre_post 域名替换、livePhoto 取 stream.h264.masterUrl）

### 7.5 平台清单（对齐 Go `vars.go` 全部 mapping）

| source | 名称 | 解析能力 | Go 源文件 | 备注 |
|--------|------|---------|-----------|------|
| douyin | 抖音 | url+id | douyin.go | 难点：重定向+图集 |
| kuaishou | 快手 | url | kuaishou.go | 难点：自定义重定向 |
| zuiyou | 最右 | url | zuiyou.go | |
| xigua | 西瓜视频 | url+id | xigua.go | |
| pipixia | 皮皮虾 | url+id | pipixia.go | |
| weishi | 微视 | url+id | weishi.go | |
| huoshan | 火山 | url+id | huoshan.go | |
| lishipin | 梨视频 | url+id | lishipin.go | |
| pipigaoxiao | 皮皮搞笑 | url+id | pipigaoxiao.go | |
| quanmin | 度小视 | url+id | quanmin.go | |
| huya | 虎牙 | url+id | huya.go | |
| acfun | AcFun | url+id | acfun.go | |
| weibo | 微博 | url+id | weibo.go | |
| lvzhou | 绿洲 | url+id | lvzhou.go | |
| meipai | 美拍 | url+id | meipai.go | |
| doupai | 逗拍 | url+id | doupai.go | |
| quanminkge | 全民K歌 | url+id | quanminkge.go | |
| sixroom | 六间房 | url+id | sixroom.go | |
| xinpianchang | 新片场 | url | xinpianchang.go | |
| haokan | 好看视频 | url+id | haokan.go | |
| redbook | 小红书 | url | redbook.go | 难点：图集+LivePhoto |
| bilibili | 哔哩哔哩 | url | bilibili.go | |
| twitter | X/Twitter | url+id | twitter.go | 外部 API，单独留意 |
| qqvideo | 腾讯视频 | url+id | qqvideo.go | |
| sohu | 搜狐视频 | url+id | sohu.go | |
| cctv | 央视网 | url+id | cctv.go | |

---

## 8. server 服务层

### 8.1 响应格式（对齐 Go `response.go`）

```ts
// v1 成功
{ "status": "success", "data": <VideoParseInfo | PlatformInfo[] | ...> }
// v1 错误
{ "status": "error", "error": { "code": "PARSE_FAILED", "message": "..." } }
// legacy 成功
{ "code": 200, "msg": "解析成功", "data": <VideoParseInfo> }
// legacy 失败
{ "code": 201, "msg": "<错误信息>" }
```

### 8.2 中间件栈（顺序对齐 Go，去掉限流）

```
app.onError (全局兜底，替代 recovery)
  └─ CORS            Allow-Methods: GET,OPTIONS；origins 来自 CORS_ORIGINS（默认 *）
      └─ Logger      请求耗时日志
          └─ BasicAuth   豁免 /、/api/v1/health、/api/v1/platforms
```

> Basic Auth 仅当 `PARSE_VIDEO_USERNAME` 与 `PARSE_VIDEO_PASSWORD` **同时设置**才启用（对齐 Go）。

### 8.3 路由表（完全对齐 Go）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/` | Web UI（index.html） |
| GET | `/static/*` | 静态资源 |
| GET | `/api/v1/health` | `{status, version, platforms}` |
| GET | `/api/v1/platforms` | 平台列表 |
| GET | `/api/v1/parse?url=` | 分享链接解析 |
| GET | `/api/v1/parse/:source/:video_id` | 按 ID 解析 |
| GET | `/video/share/url/parse?url=` | legacy 兼容 |
| GET | `/video/id/parse?source=&video_id=` | legacy 兼容 |

### 8.4 配置（`config.ts`）

| 环境变量 | 说明 | 默认 |
|----------|------|------|
| `PARSE_VIDEO_USERNAME` / `PARSE_VIDEO_PASSWORD` | Basic Auth（同时设置生效） | 空=不启用 |
| `CORS_ORIGINS` | 允许的 origin（逗号分隔） | `*` |
| `PARSE_VIDEO_PROXY` | 代理（仅 Node 生效，Edge 降级） | 空=不启用 |

> `RATE_LIMIT_RPM` 本轮不读取（架构预留，未来加限流无需改结构）。

### 8.5 代理能力探测

```ts
// adapters/node.ts
import { ProxyAgent } from 'undici'
if (process.env.PARSE_VIDEO_PROXY)
  setDispatcherFactory({ getDispatcher: () => new ProxyAgent(proxy) })

// adapters/cf-workers.ts / vercel.ts
if (env.PARSE_VIDEO_PROXY)
  console.warn('[parse-video] Edge 运行时不支持代理，PARSE_VIDEO_PROXY 将被忽略')
```

---

## 9. 多平台部署适配

三个 adapter 都 `import { app } from '../server/app'`，差异仅在静态资源服务方式与代理注入。

| 运行时 | adapter | 静态资源方案 | 代理 |
|--------|---------|-------------|------|
| Node（容器/VPS/本地） | `node.ts` | `@hono/node-server/serve-static` 读 `src/web/` | undici ProxyAgent 生效 |
| Cloudflare Workers | `cf-workers.ts` | `wrangler [assets]` binding，`ASSETS.fetch` 直服 | 降级提示 |
| Vercel Edge | `vercel.ts` | `public/` 由 Vercel CDN 直服 | 降级提示 |

### 9.1 部署配置示例

```toml
# wrangler.toml
name = "parse-video"
main = "src/adapters/cf-workers.ts"
compatibility_date = "2025-01-01"
[assets]
directory = "./src/web"
binding = "ASSETS"
```

```json
// vercel.json（示意；精确配置在实现时按 Hono 官方 Vercel 模板：
//  入口放 api/[[...route]].ts 并 `export default app`，静态资源放 public/）
{
  "builds": [{ "src": "api/[[...route]].ts", "use": "@vercel/edge" }]
}
```

**静态资源统一来源**：源文件统一放 `src/web/`。Node 用 `serveStatic` 直接读；CF 用 `wrangler assets.directory = "./src/web"` 读；Vercel 在构建步骤把 `src/web/*` 拷贝到 `public/`（由 Vercel CDN 直服，不进 Edge function，避免与 API 路由冲突）。

---

## 10. 错误处理

### 10.1 全局兜底

```ts
app.onError((err, c) => {
  if (err instanceof ParseError)
    return sendError(c, err.status, err.code, err.message)
  return sendError(c, 500, 'INTERNAL_ERROR', '服务器内部错误')
})
```

### 10.2 错误码 → HTTP 映射（对齐 Go handler）

| 场景 | HTTP | code |
|------|------|------|
| url 参数空 | 400 | MISSING_PARAMETER |
| 正则提不出 URL | 400 | UNSUPPORTED_URL |
| URL 不匹配任何平台 | 400 | UNSUPPORTED_URL |
| 未知 source | 400 | UNSUPPORTED_SOURCE |
| 平台不支持 ID 解析 | 400 | ID_PARSE_NOT_SUPPORTED |
| parser 抛任何错（含超时/重定向循环/正则失配） | 422 | PARSE_FAILED |
| Basic Auth 失败 | 401 | UNAUTHORIZED |

### 10.3 边界保护

- 重定向 `maxRedirects: 10` 防循环
- ky `timeout: 15s` 防挂起
- 图集为空且视频为空 → 抛「没有作品」（对齐 douyin）

---

## 11. 测试策略

**核心原则：测试绝不打真实网络**（CLAUDE.md 要求单测 ≤60s，且平台页面会变）。三层测试，全部 mock fetch：

```
① core 单测（毫秒级，纯函数）
   - json-path：点号/下标/过滤/特殊字符字段全覆盖
   - url 正则：各种分享文案（前后缀文字、多链接）
   - errors 分类映射

② parsers 单测（mock fetch + fixture 快照）
   - scripts/fetch-fixtures.ts 本地抓真实页面存到 test/fixtures/<platform>.html
   - vitest mock 全局 fetch，按 URL 返回对应 fixture
   - 断言解析出的 VideoParseInfo 字段
   - 快、稳、可复现；平台改版只更新 fixture

③ server 集成（Hono app.request，注入 mock parser）
   - v1/legacy 响应格式、错误码、CORS、Basic Auth 豁免路径
   - 不触网络、不触真实解析
```

**工具**：Vitest。ky 与 `fetchWithRedirect` 都基于 fetch，**mock 一处 fetch 覆盖全部 HTTP 路径**——这是选 fetch 生态的额外红利。

---

## 12. 分批移植计划

功能不砍（最终交付全部平台），但**开发分 3 批验收**，每批独立可部署：

**批次 1 · 打通全链路（3 个难点平台）**
- 抖音、快手、小红书
- 覆盖所有技术难点（重定向/图集/LivePhoto/自定义重定向策略）
- 在 Node / CF / Vercel 三平台部署成功并解析
- 验收：全链路通 + 三平台部署成功 + 测试通过

**批次 2 · 主流同构平台（7 个）**
- B站、微博、西瓜、皮皮虾、微视、火山、最右
- 纯 `ky.get + 正则 + json-path` 机械搬运

**批次 3 · 长尾平台（剩余）**
- 梨视频、皮皮搞笑、度小视、虎牙、AcFun、逗拍、美拍、全民K歌、六间房、新片场、好看视频、央视网、腾讯视频、搜狐视频、X/Twitter
- 同构搬运；X/Twitter 走外部 API 单独留意

每批流程：移植 → fixture 测试 → 三平台部署验证 → 下一批。

---

## 13. 工程配置

- TypeScript `strict: true`
- pnpm
- Node ≥ 18（原生 fetch）
- prettier + eslint（对齐 Go 版 pre-commit 精神）
- pre-commit：lint + typecheck + test

---

## 14. 非目标（YAGNI）

本轮**明确不做**：

- ❌ CLI（`parse` / `id` 子命令）— 边缘无文件系统
- ❌ 媒体文件下载（`--download`）— 无文件系统
- ❌ 批量从文件/stdin 读取 — 无文件系统
- ❌ 内存级 IP 限流 — 边缘无状态（架构预留 `RATE_LIMIT_RPM`，未来可用 KV/Durable Objects 接回）
- ❌ 把解析器独立发布为 npm 包 — 未来 `core` 可零成本拆出，但本轮不拆

---

## 15. 风险与降级

| 风险 | 应对 |
|------|------|
| 平台反爬/页面改版 | 解析失败返回 `PARSE_FAILED` + 原因，便于排查；更新 fixture 即可 |
| CF Workers 50 子请求/请求 | 单次解析最多 3-4 个请求，安全 |
| Edge CPU 时间限制 | 解析是 IO-bound，CPU 消耗极低 |
| 代理 Edge 不可用 | 已设计降级提示（第 4.1、8.5 节） |
| 快手自定义重定向 ky 不支持 | 自研 `fetchWithRedirect`（第 6.2 节） |

---

## 16. 验收标准

1. 全部 26 个平台（对齐 Go `vars.go` mapping）均实现并通过 fixture 单测
2. HTTP API（v1 + legacy）响应格式与 Go 版字节级一致
3. Node / CF Workers / Vercel 三平台均能成功部署并解析
4. Basic Auth、CORS、错误分类行为对齐 Go 版
5. Web UI 在三平台可访问
6. 测试套件 ≤60s 运行完毕，全部 mock 无真实网络依赖
7. `PARSE_VIDEO_PROXY` 在 Node 生效、在 Edge 优雅降级
