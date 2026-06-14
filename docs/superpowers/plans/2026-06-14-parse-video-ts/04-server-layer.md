# 04 · server 层（Hono app + 路由 + 中间件）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行。步骤用 `- [ ]` 跟踪。

**Goal:** 实现完整 Hono 服务——config、响应封装、中间件（CORS/BasicAuth/Logger/onError）、v1+legacy+meta 路由、app 组装。集成测试用 mock parser。

**Architecture:** Hono 单 app，模块级导出；adapter 共用。中间件栈：onError → CORS → Logger → BasicAuth。响应格式对齐 Go（v1 `{status,data}` / `{status,error}`；legacy `{code,msg,data}`）。

**Tech Stack:** Hono v4

**依赖:** 03 完成

---

### Task 1: config.ts

**Files:**
- Create: `src/server/config.ts`

- [ ] **Step 1: 写实现**

```ts
// src/server/config.ts

export interface AppConfig {
  username: string
  password: string
  corsOrigins: string
  proxy: string
  version: string
}

export const APP_VERSION = '0.1.0'

let cfg: AppConfig = readConfig({})

/** 从 env 对象读取配置（对齐 Go 环境变量名） */
export function readConfig(env: Record<string, string | undefined>): AppConfig {
  return {
    username: env.PARSE_VIDEO_USERNAME ?? '',
    password: env.PARSE_VIDEO_PASSWORD ?? '',
    corsOrigins: env.CORS_ORIGINS ?? '*',
    proxy: env.PARSE_VIDEO_PROXY ?? '',
    version: APP_VERSION,
  }
}

/** adapter 启动时调用注入实际 env（Node=process.env, CF=c.env, Vercel=process.env） */
export function configure(env: Record<string, string | undefined>): void {
  cfg = readConfig(env)
}

export function getConfig(): AppConfig {
  return cfg
}

/** Basic Auth 是否启用（两个变量同时设置） */
export function basicAuthEnabled(): boolean {
  return cfg.username !== '' && cfg.password !== ''
}
```

- [ ] **Step 2: 类型检查 + 提交**

```bash
pnpm typecheck
git add src/server/config.ts
git commit -m "feat(server): add config (env-driven, multi-runtime)"
```

---

### Task 2: response.ts（TDD）

**Files:**
- Create: `src/server/response.ts`
- Test: `test/server/response.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
// test/server/response.test.ts
import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { sendSuccess, sendError, sendLegacy } from '../../src/server/response'

function call(fn: (c: never) => unknown) {
  const app = new Hono()
  app.get('/', (c) => fn(c as never) as never)
  return app.request('/')
}

describe('response', () => {
  it('sendSuccess → v1 success 格式', async () => {
    const res = await call((c) => sendSuccess(c, { a: 1 }))
    const json = await res.json()
    expect(json).toEqual({ status: 'success', data: { a: 1 } })
  })

  it('sendError → v1 error 格式 + 状态码', async () => {
    const res = await call((c) => sendError(c, 422, 'PARSE_FAILED', '失败'))
    expect(res.status).toBe(422)
    const json = await res.json()
    expect(json).toEqual({ status: 'error', error: { code: 'PARSE_FAILED', message: '失败' } })
  })

  it('sendLegacy 成功', async () => {
    const res = await call((c) => sendLegacy(c, { a: 1 } as never, undefined))
    const json = await res.json()
    expect(json).toEqual({ code: 200, msg: '解析成功', data: { a: 1 } })
  })

  it('sendLegacy 失败', async () => {
    const res = await call((c) => sendLegacy(c, undefined, new Error('炸了')))
    const json = await res.json()
    expect(json).toEqual({ code: 201, msg: '炸了' })
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/server/response.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现（对齐 Go response.go）**

```ts
// src/server/response.ts
import type { Context } from 'hono'

/** v1 成功：{ status:"success", data } （对齐 Go sendSuccess） */
export function sendSuccess(c: Context, data: unknown, status = 200) {
  return c.json({ status: 'success', data }, status)
}

/** v1 错误：{ status:"error", error:{code,message} } （对齐 Go sendError） */
export function sendError(c: Context, httpStatus: number, code: string, message: string) {
  return c.json({ status: 'error', error: { code, message } }, httpStatus)
}

/** legacy：{ code:200|201, msg, data } （对齐 Go sendLegacyResponse） */
export function sendLegacy(c: Context, data: unknown, err: unknown) {
  if (err) {
    return c.json({ code: 201, msg: (err as Error)?.message ?? String(err) })
  }
  return c.json({ code: 200, msg: '解析成功', data })
}
```

- [ ] **Step 4: 运行测试，确认通过 + 提交**

```bash
pnpm test test/server/response.test.ts
git add src/server/response.ts test/server/response.test.ts
git commit -m "feat(server): add unified response helpers (v1 + legacy)"
```

---

### Task 3: CORS 中间件

**Files:**
- Create: `src/server/middleware/cors.ts`

- [ ] **Step 1: 写实现（对齐 Go corsMiddleware）**

```ts
// src/server/middleware/cors.ts
import type { MiddlewareHandler } from 'hono'

function parseOrigins(s: string): string[] {
  return s
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
}

/** CORS 中间件（对齐 Go：Allow-Methods GET,OPTIONS；origins 逗号分隔，默认 *） */
export function corsMiddleware(allowedOrigins: string): MiddlewareHandler {
  const origins = parseOrigins(allowedOrigins)
  const allowAll = origins.length === 1 && origins[0] === '*'
  return async (c, next) => {
    const origin = c.req.header('Origin') ?? ''
    if (allowAll) {
      c.header('Access-Control-Allow-Origin', '*')
    } else if (origin && origins.includes(origin)) {
      c.header('Access-Control-Allow-Origin', origin)
    }
    c.header('Access-Control-Allow-Methods', 'GET, OPTIONS')
    c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204)
    }
    await next()
  }
}
```

- [ ] **Step 2: 提交**

```bash
git add src/server/middleware/cors.ts
git commit -m "feat(server): add CORS middleware"
```

---

### Task 4: Basic Auth 中间件（TDD）

**Files:**
- Create: `src/server/middleware/basic-auth.ts`
- Test: `test/server/basic-auth.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
// test/server/basic-auth.test.ts
import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { basicAuthMiddleware } from '../../src/server/middleware/basic-auth'

function appWith(user: string, pass: string, exempt: string[] = []) {
  const app = new Hono()
  app.use('*', basicAuthMiddleware(user, pass, new Set(exempt)))
  app.get('/api/x', (c) => c.text('ok'))
  app.get('/', (c) => c.text('home'))
  return app
}

describe('basicAuthMiddleware', () => {
  it('未配置用户名密码时直接放行', async () => {
    const res = await appWith('', '', '/').request('/api/x')
    expect(res.status).toBe(200)
  })

  it('豁免路径放行', async () => {
    const res = await appWith('u', 'p', ['/']).request('/')
    expect(res.status).toBe(200)
  })

  it('无凭证返回 401', async () => {
    const res = await appWith('u', 'p').request('/api/x')
    expect(res.status).toBe(401)
  })

  it('错误凭证返回 401', async () => {
    const res = await appWith('u', 'p').request('/api/x', {
      headers: { Authorization: 'Basic ' + btoa('bad:bad') },
    })
    expect(res.status).toBe(401)
  })

  it('正确凭证放行', async () => {
    const res = await appWith('u', 'p').request('/api/x', {
      headers: { Authorization: 'Basic ' + btoa('u:p') },
    })
    expect(res.status).toBe(200)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/server/basic-auth.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现（对齐 Go basicAuthMiddleware）**

```ts
// src/server/middleware/basic-auth.ts
import type { MiddlewareHandler } from 'hono'
import { sendError } from '../response'
import { ErrCodes } from '../../core/errors'

/**
 * Basic Auth（对齐 Go）：username/password 同时非空才启用；豁免路径放行。
 */
export function basicAuthMiddleware(username: string, password: string, exemptPaths: Set<string>): MiddlewareHandler {
  if (!username || !password) {
    return async (_, next) => await next()
  }
  return async (c, next) => {
    if (exemptPaths.has(new URL(c.req.url).pathname)) {
      await next()
      return
    }
    const auth = c.req.header('Authorization')
    if (!auth?.startsWith('Basic ')) {
      c.header('WWW-Authenticate', 'Basic realm="parse-video"')
      return sendError(c, 401, ErrCodes.Unauthorized, '认证失败')
    }
    const [u, p] = atob(auth.slice(6)).split(':')
    if (u !== username || p !== password) {
      c.header('WWW-Authenticate', 'Basic realm="parse-video"')
      return sendError(c, 401, ErrCodes.Unauthorized, '认证失败')
    }
    await next()
  }
}
```

- [ ] **Step 4: 运行测试，确认通过 + 提交**

```bash
pnpm test test/server/basic-auth.test.ts
git add src/server/middleware/basic-auth.ts test/server/basic-auth.test.ts
git commit -m "feat(server): add basic auth middleware"
```

---

### Task 5: Logger + meta 路由（health/platforms）

**Files:**
- Create: `src/server/middleware/logger.ts`
- Create: `src/server/routes/meta.ts`

- [ ] **Step 1: 写 logger（对齐 Go requestLogMiddleware）**

```ts
// src/server/middleware/logger.ts
import type { MiddlewareHandler } from 'hono'

export function loggerMiddleware(): MiddlewareHandler {
  return async (c, next) => {
    const start = Date.now()
    await next()
    const ms = Date.now() - start
    console.log(`${c.req.method} ${new URL(c.req.url).pathname} ${c.res.status} ${ms}ms`)
  }
}
```

> `Date.now()` 在运行时（非 workflow 脚本）可用；本文件是应用代码，不是 Workflow 脚本。

- [ ] **Step 2: 写 meta 路由（health + platforms，对齐 Go handlers.go）**

```ts
// src/server/routes/meta.ts
import { Hono } from 'hono'
import { PLATFORMS } from '../../parsers/registry'
import { sendSuccess } from '../response'
import { getConfig } from '../config'

export const meta = new Hono()

meta.get('/health', (c) =>
  c.json({ status: 'ok', version: getConfig().version, platforms: PLATFORMS.length }),
)

meta.get('/platforms', (c) => {
  const list = PLATFORMS.map((p) => ({
    source: p.source,
    name: p.name,
    url_parse: p.supportsUrl,
    id_parse: p.supportsId,
  })).sort((a, b) => a.source.localeCompare(b.source))
  return sendSuccess(c, list)
})
```

- [ ] **Step 3: 类型检查 + 提交**

```bash
pnpm typecheck
git add src/server/middleware/logger.ts src/server/routes/meta.ts
git commit -m "feat(server): add logger middleware and meta routes (health/platforms)"
```

---

### Task 6: v1 + legacy 路由（TDD）

**Files:**
- Create: `src/server/routes/v1.ts`
- Create: `src/server/routes/legacy.ts`
- Test: `test/server/routes.test.ts`

- [ ] **Step 1: 写 v1 路由（对齐 Go v1ParseURLHandler / v1ParseIDHandler）**

```ts
// src/server/routes/v1.ts
import { Hono } from 'hono'
import { matchUrlFromString, ErrCodes, classifyParseError } from '../../core'
import { parseVideoShareUrlByRegexp, parseVideoId, getEntryBySource, PLATFORMS } from '../../parsers'
import { sendSuccess, sendError } from '../response'

export const v1 = new Hono()

/** 域名匹配预验证（对齐 Go matchPlatform，hostname + 后缀匹配） */
function matchPlatform(rawUrl: string): boolean {
  let host: string
  try {
    host = new URL(rawUrl).hostname.toLowerCase()
  } catch {
    return false
  }
  for (const p of PLATFORMS) {
    for (const d of p.domains) {
      const dl = d.toLowerCase()
      if (host === dl || host.endsWith('.' + dl)) return true
    }
  }
  return false
}

v1.get('/parse', async (c) => {
  const rawUrl = c.req.query('url') ?? ''
  if (!rawUrl) return sendError(c, 400, ErrCodes.MissingParameter, 'url 参数缺失')
  let extracted: string
  try {
    extracted = matchUrlFromString(rawUrl)
  } catch {
    return sendError(c, 400, ErrCodes.UnsupportedURL, '无法从输入中提取有效链接')
  }
  if (!matchPlatform(extracted)) {
    return sendError(c, 400, ErrCodes.UnsupportedURL, '该链接无法识别对应平台')
  }
  try {
    const info = await parseVideoShareUrlByRegexp(rawUrl)
    return sendSuccess(c, info)
  } catch (e) {
    const { status, code } = classifyParseError(e)
    return sendError(c, status, code, (e as Error).message)
  }
})

v1.get('/parse/:source/:video_id', async (c) => {
  const source = c.req.param('source')
  const videoId = c.req.param('video_id')
  const entry = getEntryBySource(source)
  if (!entry) return sendError(c, 400, ErrCodes.UnsupportedSource, `未知的平台: ${source}`)
  if (!entry.supportsId) return sendError(c, 400, ErrCodes.IDParseNotSupported, '该平台暂不支持视频 ID 解析')
  try {
    const info = await parseVideoId(source, videoId)
    return sendSuccess(c, info)
  } catch (e) {
    const { status, code } = classifyParseError(e)
    return sendError(c, status, code, (e as Error).message)
  }
})
```

- [ ] **Step 2: 写 legacy 路由（对齐 Go legacyParseURLHandler / legacyParseIDHandler）**

```ts
// src/server/routes/legacy.ts
import { Hono } from 'hono'
import { parseVideoShareUrlByRegexp, parseVideoId } from '../../parsers'
import { sendLegacy } from '../response'

export const legacy = new Hono()

legacy.get('/share/url/parse', async (c) => {
  const rawUrl = c.req.query('url') ?? ''
  try {
    const info = await parseVideoShareUrlByRegexp(rawUrl)
    return sendLegacy(c, info, undefined)
  } catch (e) {
    return sendLegacy(c, undefined, e)
  }
})

legacy.get('/id/parse', async (c) => {
  const source = c.req.query('source') ?? ''
  const videoId = c.req.query('video_id') ?? ''
  try {
    const info = await parseVideoId(source, videoId)
    return sendLegacy(c, info, undefined)
  } catch (e) {
    return sendLegacy(c, undefined, e)
  }
})
```

- [ ] **Step 3: 写集成测试（mock parser 注入 registry）**

```ts
// test/server/routes.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { Hono } from 'hono'
import { v1 } from '../../src/server/routes/v1'
import { legacy } from '../../src/server/routes/legacy'
import { registerParser } from '../../src/parsers/registry'
import type { VideoParseInfo } from '../../src/core/types'

const ok: VideoParseInfo = {
  author: { uid: 'u', name: 'n', avatar: 'a' },
  title: 't',
  video_url: 'vu',
  music_url: '',
  cover_url: 'c',
  images: [],
}

beforeEach(() => {
  registerParser('douyin', {
    urlParser: { parseShareUrl: async () => ok },
    idParser: { parseVideoId: async () => ok },
  })
})

const app = new Hono().route('/api/v1', v1).route('/video', legacy)

describe('v1 /parse', () => {
  it('缺失 url → 400 MISSING_PARAMETER', async () => {
    const res = await app.request('/api/v1/parse')
    const j = await res.json()
    expect(res.status).toBe(400)
    expect(j.error.code).toBe('MISSING_PARAMETER')
  })

  it('无法识别平台 → 400 UNSUPPORTED_URL', async () => {
    const res = await app.request('/api/v1/parse?url=https://example.com/x')
    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe('UNSUPPORTED_URL')
  })

  it('解析成功 → v1 success', async () => {
    const res = await app.request('/api/v1/parse?url=https://v.douyin.com/abc')
    const j = await res.json()
    expect(j.status).toBe('success')
    expect(j.data.title).toBe('t')
  })
})

describe('v1 /parse/:source/:video_id', () => {
  it('未知 source → 400', async () => {
    const res = await app.request('/api/v1/parse/unknown/123')
    expect((await res.json()).error.code).toBe('UNSUPPORTED_SOURCE')
  })

  it('不支持 ID 解析 → 400', async () => {
    const res = await app.request('/api/v1/parse/redbook/123')
    expect((await res.json()).error.code).toBe('ID_PARSE_NOT_SUPPORTED')
  })

  it('解析成功', async () => {
    const res = await app.request('/api/v1/parse/douyin/123')
    expect((await res.json()).data.title).toBe('t')
  })
})

describe('legacy', () => {
  it('share/url/parse 成功 → code 200', async () => {
    const res = await app.request('/video/share/url/parse?url=https://v.douyin.com/abc')
    const j = await res.json()
    expect(j.code).toBe(200)
    expect(j.data.title).toBe('t')
  })

  it('share/url/parse 失败 → code 201', async () => {
    const res = await app.request('/video/share/url/parse?url=https://example.com/x')
    expect((await res.json()).code).toBe(201)
  })
})
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/server/routes.test.ts
```

Expected: 全部通过。

> `matchPlatform` 用 hostname + 后缀匹配（对齐 Go matchPlatform），数据复用 registry 的 `PLATFORMS`。

- [ ] **Step 5: 提交**

```bash
git add src/server/routes/v1.ts src/server/routes/legacy.ts test/server/routes.test.ts
git commit -m "feat(server): add v1 and legacy parse routes"
```

---

### Task 7: app 组装（中间件栈 + 路由挂载 + onError）

**Files:**
- Create: `src/server/app.ts`
- Test: `test/server/app.test.ts`

- [ ] **Step 1: 写实现（对齐 Go serve.go 中间件栈顺序，去掉限流）**

```ts
// src/server/app.ts
import { Hono } from 'hono'
import { corsMiddleware } from './middleware/cors'
import { basicAuthMiddleware } from './middleware/basic-auth'
import { loggerMiddleware } from './middleware/logger'
import { sendError } from './response'
import { ErrCodes } from '../core/errors'
import { getConfig, basicAuthEnabled } from './config'
import { meta } from './routes/meta'
import { v1 } from './routes/v1'
import { legacy } from './routes/legacy'

/**
 * 创建 Hono app。中间件栈（对齐 Go）：
 *   onError → CORS → Logger → BasicAuth → 路由
 * BasicAuth 豁免：/、/api/v1/health、/api/v1/platforms
 */
export function createApp(): Hono {
  const app = new Hono()
  const cfg = getConfig()

  // 全局错误兜底（替代 Go recoveryMiddleware）
  app.onError((err, c) => {
    console.error(err)
    return sendError(c, 500, ErrCodes.Internal, '服务器内部错误')
  })

  app.use('*', corsMiddleware(cfg.corsOrigins))
  app.use('*', loggerMiddleware())
  app.use(
    '*',
    basicAuthMiddleware(cfg.username, cfg.password, new Set(['/', '/api/v1/health', '/api/v1/platforms'])),
  )

  // 路由
  app.route('/api/v1', meta)
  app.route('/api/v1', v1)
  app.route('/video', legacy)

  return app
}

/** 模块级单例（adapter 共用） */
export const app = createApp()
```

- [ ] **Step 2: 写 app 集成测试（CORS + 错误兜底）**

```ts
// test/server/app.test.ts
import { describe, it, expect } from 'vitest'
import { configure } from '../../src/server/config'
import { createApp } from '../../src/server/app'

describe('createApp', () => {
  it('CORS 默认允许 *', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/health', { headers: { Origin: 'https://x.com' } })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('OPTIONS 预检返回 204', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/health', { method: 'OPTIONS' })
    expect(res.status).toBe(204)
  })

  it('health 返回状态与平台数', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/health')
    const j = await res.json()
    expect(j.status).toBe('ok')
    expect(j.platforms).toBe(26)
  })

  it('platforms 返回排序列表', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/platforms')
    const j = await res.json()
    expect(j.status).toBe('success')
    expect(j.data[0].source).toBe('acfun')
  })
})
```

- [ ] **Step 3: 运行测试，确认通过 + 全量回归**

```bash
pnpm test
pnpm typecheck
```

Expected: 全部通过。

- [ ] **Step 4: 提交**

```bash
git add src/server/app.ts test/server/app.test.ts
git commit -m "feat(server): assemble Hono app with middleware stack and onError"
```

---

✅ **04 完成标志**：server 全套实现，集成测试全绿（mock parser）；`createApp()` 产出完整 Hono app，待 adapter 接入运行时。
