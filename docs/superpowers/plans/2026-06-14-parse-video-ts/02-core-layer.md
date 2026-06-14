# 02 · core 运行时无关层

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行。步骤用 `- [ ]` 跟踪。

**Goal:** 实现 `src/core/` 全部模块——运行时无关、零运行时依赖，提供类型、UA、URL 正则、错误体系、JSON 路径访问器、HTTP 客户端（ky + 自研重定向 + 代理注入点）。

**Architecture:** 纯 TS + Web 标准（fetch/URL/AbortController）；不 import hono/node；`setDispatcherFactory` 注入点让 Node 注入代理、Edge 不注入。

**Tech Stack:** TypeScript · ky

**依赖:** 01 完成

---

### Task 1: types.ts

**Files:**
- Create: `src/core/types.ts`

- [ ] **Step 1: 写实现（无独立测试，类型被后续 task 验证）**

```ts
// src/core/types.ts

/** 作者信息 */
export interface Author {
  uid: string
  name: string
  avatar: string
}

/** 图集单图 */
export interface ImgInfo {
  url: string
  live_photo_url: string
}

/** 视频解析结果 —— JSON 字段名对齐 Go 版 VideoParseInfo（snake_case） */
export interface VideoParseInfo {
  author: Author
  title: string
  video_url: string
  music_url: string
  cover_url: string
  images: ImgInfo[]
}

/** 平台元信息（/api/v1/platforms 返回项） */
export interface PlatformInfo {
  source: string
  name: string
  url_parse: boolean
  id_parse: boolean
}

/** 批量解析单项 */
export interface BatchParseItem {
  info?: VideoParseInfo
  error?: unknown
}
```

- [ ] **Step 2: 类型检查 + 提交**

```bash
pnpm typecheck
git add src/core/types.ts
git commit -m "feat(core): add VideoParseInfo types"
```

---

### Task 2: user-agent.ts

**Files:**
- Create: `src/core/user-agent.ts`

- [ ] **Step 1: 写实现**

```ts
// src/core/user-agent.ts

/** 默认移动端 UA（对齐 Go parser/vars.go DefaultUserAgent） */
export const UA_MOBILE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'

/** 小红书桌面 UA */
export const UA_REDBOOK =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0'

/** B站 UA */
export const UA_BILIBILI =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.0.0 Safari/537.36'
```

- [ ] **Step 2: 提交**

```bash
git add src/core/user-agent.ts
git commit -m "feat(core): add user-agent constants"
```

---

### Task 3: url.ts（TDD）

**Files:**
- Create: `src/core/url.ts`
- Test: `test/core/url.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
// test/core/url.test.ts
import { describe, it, expect } from 'vitest'
import { matchUrlFromString } from '../../src/core/url'

describe('matchUrlFromString', () => {
  it('从纯链接提取', () => {
    expect(matchUrlFromString('https://v.douyin.com/abc123/')).toBe('https://v.douyin.com/abc123/')
  })

  it('从分享文案提取链接', () => {
    const msg = '7.87 Pjm:/ 复制打开抖音 https://v.douyin.com/xyz789/'
    expect(matchUrlFromString(msg)).toBe('https://v.douyin.com/xyz789/')
  })

  it('提取带查询参数的链接', () => {
    const url = 'https://weibo.com/show?fid=123'
    expect(matchUrlFromString(`看这个 ${url}`)).toBe(url)
  })

  it('无链接时抛错', () => {
    expect(() => matchUrlFromString('没有链接的文字')).toThrow()
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/core/url.test.ts
```

Expected: FAIL（`matchUrlFromString` 未定义）。

- [ ] **Step 3: 写实现**

```ts
// src/core/url.ts
import { ParseError } from './errors'

const URL_RE = /https?:\/\/[\w.-]+[\w/-]*[\w.-:]*\??[\w=&:\-+%.]*\/*/

/** 从字符串中正则提取首个 URL（对齐 Go utils.RegexpMatchUrlFromString） */
export function matchUrlFromString(str: string): string {
  const found = URL_RE.exec(str)?.[0]
  if (!found) {
    throw new ParseError('UNSUPPORTED_URL', '无法从输入中提取有效链接', 400)
  }
  return found
}
```

> 注意：这里 import 了 `errors.ts` 的 `ParseError`，需先完成 Task 5（errors.ts）。若按编号顺序，请先做 Task 5 再回填此 import；或此处临时抛 `new Error`，Task 5 后改为 `ParseError`。**推荐：先做 Task 5 errors.ts，再做本 Task。**

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/core/url.test.ts
```

Expected: 4 个测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/url.ts test/core/url.test.ts
git commit -m "feat(core): add URL regex extraction"
```

---

### Task 4（调整顺序）: errors.ts（TDD）— 实际先做

> **执行顺序提示**：先做本 Task 再做 Task 3 url.ts（url 依赖 ParseError）。

**Files:**
- Create: `src/core/errors.ts`
- Test: `test/core/errors.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
// test/core/errors.test.ts
import { describe, it, expect } from 'vitest'
import { ParseError, ErrCodes, classifyParseError } from '../../src/core/errors'

describe('ParseError', () => {
  it('携带 code/message/status', () => {
    const e = new ParseError(ErrCodes.UnsupportedSource, '未知平台', 400)
    expect(e.code).toBe('UNSUPPORTED_SOURCE')
    expect(e.message).toBe('未知平台')
    expect(e.status).toBe(400)
    expect(e instanceof Error).toBe(true)
  })
})

describe('classifyParseError', () => {
  it('ParseError 原样返回', () => {
    const e = new ParseError('PARSE_FAILED', 'x', 422)
    expect(classifyParseError(e)).toEqual({ status: 422, code: 'PARSE_FAILED' })
  })

  it('普通 Error 一律归类为 PARSE_FAILED 422（对齐 Go classifyParseError）', () => {
    expect(classifyParseError(new Error('网络超时'))).toEqual({ status: 422, code: 'PARSE_FAILED' })
    expect(classifyParseError(new TypeError('boom'))).toEqual({ status: 422, code: 'PARSE_FAILED' })
  })

  it('非 Error 值也归类 PARSE_FAILED', () => {
    expect(classifyParseError('str')).toEqual({ status: 422, code: 'PARSE_FAILED' })
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/core/errors.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现**

```ts
// src/core/errors.ts

/** 错误码常量（对齐 Go response.go ErrXxx） */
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

export type ErrCode = (typeof ErrCodes)[keyof typeof ErrCodes]

/** 解析错误，携带 code 与 HTTP status */
export class ParseError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message)
    this.name = 'ParseError'
  }
}

/**
 * 将任意错误归类为 HTTP status + code。
 * ParseError 用其自身值；其余一律 PARSE_FAILED 422（对齐 Go classifyParseError）。
 */
export function classifyParseError(err: unknown): { status: number; code: string } {
  if (err instanceof ParseError) {
    return { status: err.status, code: err.code }
  }
  return { status: 422, code: ErrCodes.ParseFailed }
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/core/errors.test.ts
```

Expected: 全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/errors.ts test/core/errors.test.ts
git commit -m "feat(core): add ParseError and classifyParseError"
```

---

### Task 5: json-path.ts（TDD）— 替代 gjson

**Files:**
- Create: `src/core/json-path.ts`
- Test: `test/core/json-path.test.ts`

- [ ] **Step 1: 写失败测试（覆盖 Go 代码中 gjson 全部用法模式）**

```ts
// test/core/json-path.test.ts
import { describe, it, expect } from 'vitest'
import { getPath } from '../../src/core/json-path'

const data = {
  aweme_details: [{ id: 'a1' }],
  loaderData: {
    'video_(id)/page': {
      videoInfoRes: {
        item_list: [{ desc: 'hello' }],
        filter_list: [{ aweme_id: '111', filter_reason: '风控' }, { aweme_id: '222' }],
      },
    },
  },
  video: { play_addr: { url_list: ['u0', 'u1'] } },
}

describe('getPath', () => {
  it('点号访问', () => {
    expect(getPath(data, 'video.play_addr.url_list.0')).toBe('u0')
  })

  it('数字下标', () => {
    expect(getPath(data, 'aweme_details.0.id')).toBe('a1')
  })

  it('含特殊字符的字段名（Go 实际 key）', () => {
    expect(getPath(data, 'loaderData.video_(id)/page.videoInfoRes.item_list.0.desc')).toBe('hello')
  })

  it('数组过滤 #() 取首个匹配', () => {
    expect(getPath(data, 'loaderData.video_(id)/page.videoInfoRes.filter_list.#(aweme_id=="222")')).toEqual({
      aweme_id: '222',
    })
  })

  it('路径不存在返回 undefined', () => {
    expect(getPath(data, 'not.exist')).toBeUndefined()
  })

  it('fallback 参数', () => {
    expect(getPath(data, 'not.exist', 'fb')).toBe('fb')
  })

  it('过滤无匹配返回 undefined', () => {
    expect(getPath(data, 'loaderData.video_(id)/page.videoInfoRes.filter_list.#(aweme_id=="nope")')).toBeUndefined()
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/core/json-path.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现**

```ts
// src/core/json-path.ts

export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue }

/**
 * 轻量 JSON 路径访问器（替代 Go gjson）。支持：
 *   - 点号访问：a.b.c
 *   - 数字下标：a.0 或 a[0]
 *   - 数组过滤取首匹配：a.#(field=="value")
 * 不支持 gjson 的修饰符语法（@reverse、@valid 等）—— 当前 Go 代码未使用。
 */
export function getPath<T = JsonValue | undefined>(data: unknown, path: string, fallback?: T): JsonValue | T {
  const tokens = tokenize(path)
  let cur: unknown = data
  for (const t of tokens) {
    if (cur == null) return fallback as T
    if (t.kind === 'index') {
      cur = Array.isArray(cur) ? cur[t.value] : undefined
    } else if (t.kind === 'filter') {
      cur = pickMatch(Array.isArray(cur) ? cur : [], t.field, t.value)
    } else {
      cur = (cur as Record<string, unknown>)[t.value]
    }
    if (cur === undefined) return fallback as T
  }
  return (cur as JsonValue) ?? (fallback as T)
}

type Token =
  | { kind: 'key'; value: string }
  | { kind: 'index'; value: number }
  | { kind: 'filter'; field: string; value: string }

/** 切分路径：按 . 分段，但 #(...) 整体不分割；[n] 后缀转 index */
function tokenize(path: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < path.length) {
    if (path[i] === '.') {
      i++
      continue
    }
    // 过滤段 #(field=="value")
    if (path[i] === '#' && path[i + 1] === '(') {
      const end = path.indexOf(')', i)
      if (end === -1) break
      const expr = path.slice(i + 2, end) // field=="value"
      const m = expr.match(/^\s*([\w.]+)\s*==\s*"([^"]*)"\s*$/)
      if (m) tokens.push({ kind: 'filter', field: m[1] as string, value: m[2] as string })
      i = end + 1
      continue
    }
    // 普通段（直到下一个 .）
    let j = i
    while (j < path.length && path[j] !== '.') j++
    const seg = path.slice(i, j)
    // 段可能是 key、纯数字下标、或 key[n] 形式
    const bracket = seg.indexOf('[')
    if (bracket !== -1) {
      const key = seg.slice(0, bracket)
      const idx = seg.slice(bracket + 1, seg.indexOf(']', bracket))
      if (key) tokens.push({ kind: 'key', value: key })
      tokens.push({ kind: 'index', value: Number(idx) })
    } else if (/^\d+$/.test(seg)) {
      tokens.push({ kind: 'index', value: Number(seg) })
    } else {
      tokens.push({ kind: 'key', value: seg })
    }
    i = j
  }
  return tokens
}

/** 在数组中取首个 field==value 的元素（不支持嵌套 field，Go 用法均为顶层字段） */
function pickMatch(arr: unknown[], field: string, value: string): unknown {
  return arr.find((it) => String((it as Record<string, unknown>)?.[field]) === value)
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/core/json-path.test.ts
```

Expected: 7 个测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/json-path.ts test/core/json-path.test.ts
git commit -m "feat(core): add json-path accessor (gjson replacement)"
```

---

### Task 6: http.ts — 代理注入点 + fetchText（ky）+ fetchWithRedirect（TDD）

**Files:**
- Create: `src/core/http.ts`
- Test: `test/core/http.test.ts`

- [ ] **Step 1: 写失败测试（mock 全局 fetch）**

```ts
// test/core/http.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchText, fetchWithRedirect, setDispatcherFactory } from '../../src/core/http'

beforeEach(() => {
  vi.unstubAllGlobals()
  setDispatcherFactory({})
})

describe('fetchText', () => {
  it('GET 文本并返回 url/status/body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response('<html>ok</html>', { status: 200, headers: { location: '' } }),
    ))
    const res = await fetchText('https://x.com/a', { ua: 'UA' })
    expect(res.status).toBe(200)
    expect(res.body).toBe('<html>ok</html>')
    expect(fetch).toHaveBeenCalledWith(
      'https://x.com/a',
      expect.objectContaining({ headers: { 'User-Agent': 'UA' } }),
    )
  })
})

describe('fetchWithRedirect', () => {
  it('manual 模式返回首个 3xx 的 location', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://t.com/b' } })),
    )
    const res = await fetchWithRedirect('https://x.com/a', { redirect: 'manual', ua: 'UA' })
    expect(res.status).toBe(302)
    expect(res.location).toBe('https://t.com/b')
  })

  it('follow 模式跟随重定向到最终页', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      if (calls === 1) return new Response(null, { status: 302, headers: { location: 'https://t.com/b' } })
      return new Response('final', { status: 200 })
    })
    const res = await fetchWithRedirect('https://x.com/a', { redirect: 'follow', ua: 'UA' })
    expect(res.status).toBe(200)
    expect(res.body).toBe('final')
    expect(res.url).toBe('https://t.com/b')
  })

  it('predicate 模式：谓词为 false 时停止跟随', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      if (calls === 1) return new Response(null, { status: 302, headers: { location: 'https://t.com/other' } })
      return new Response('final', { status: 200 })
    })
    const res = await fetchWithRedirect('https://x.com/a', {
      redirect: () => false,
      ua: 'UA',
    })
    expect(res.status).toBe(302)
    expect(res.location).toBe('https://t.com/other')
    expect(calls).toBe(1)
  })

  it('predicate 模式：谓词为 true 时继续跟随', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      if (calls === 1) return new Response(null, { status: 302, headers: { location: 'https://t.com/short-video/abc' } })
      return new Response('final', { status: 200 })
    })
    const res = await fetchWithRedirect('https://x.com/a', {
      redirect: (req) => /\/short-video\//.test(new URL(req.url).pathname),
      ua: 'UA',
    })
    expect(res.status).toBe(200)
    expect(res.body).toBe('final')
    expect(calls).toBe(2)
  })

  it('超过 maxRedirects 抛错', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 302, headers: { location: 'https://x.com/a' } }))
    await expect(
      fetchWithRedirect('https://x.com/a', { redirect: 'follow', maxRedirects: 2, ua: 'UA' }),
    ).rejects.toThrow()
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/core/http.test.ts
```

Expected: FAIL（模块未实现）。

- [ ] **Step 3: 写实现**

```ts
// src/core/http.ts
import ky from 'ky'
import { UA_MOBILE } from './user-agent'

/** 代理 dispatcher 注入点：Node 注入 undici dispatcher，Edge 不注入 */
export interface DispatcherFactory {
  getDispatcher?: () => unknown
}

let dispatcherFactory: DispatcherFactory = {}

/** 由 adapter 在启动时注入（仅 node.ts 注入真实 ProxyAgent） */
export function setDispatcherFactory(f: DispatcherFactory): void {
  dispatcherFactory = f
}

/** 从注入点取 dispatcher（供 ky/fetch 的 dispatcher 选项使用） */
function getDispatcherOpt(): Record<string, unknown> {
  const d = dispatcherFactory.getDispatcher?.()
  return d ? { dispatcher: d } : {}
}

/** 常规 GET 文本（ky 跟随重定向）—— 用于 22 个同构平台 */
export interface FetchTextOpts {
  ua?: string
  extraHeaders?: Record<string, string>
  timeoutMs?: number
}
export interface FetchTextResult {
  url: string
  status: number
  body: string
  headers: Headers
}
export async function fetchText(url: string, opts: FetchTextOpts = {}): Promise<FetchTextResult> {
  const headers: Record<string, string> = { 'User-Agent': opts.ua ?? UA_MOBILE, ...(opts.extraHeaders ?? {}) }
  const res = await ky(url, {
    method: 'GET',
    headers,
    timeout: opts.timeoutMs ?? 15_000,
    redirect: 'follow',
    throwHttpErrors: false,
    ...getDispatcherOpt(),
  })
  const body = await res.text()
  return { url: res.url, status: res.status, body, headers: res.headers }
}

/** 重定向策略 */
export type RedirectPolicy =
  | 'follow'
  | 'manual' // 对应 resty.NoRedirectPolicy
  | ((req: Request, via: Request[]) => boolean) // 对应 resty.RedirectPolicyFunc

export interface FetchRedirectOpts {
  ua?: string
  redirect?: RedirectPolicy
  maxRedirects?: number
  extraHeaders?: Record<string, string>
  timeoutMs?: number
}
export interface HttpResult {
  url: string
  status: number
  location: string | null
  body: string
  headers: Headers
}

/**
 * 可控重定向 HTTP 客户端，用于抖音(manual)、快手(predicate) 等精细场景。
 * 基于原生 fetch(redirect:'manual') + 手动跟随循环实现。
 */
export async function fetchWithRedirect(url: string, opts: FetchRedirectOpts = {}): Promise<HttpResult> {
  const policy = opts.redirect ?? 'follow'
  const maxRedirects = opts.maxRedirects ?? 10
  const headers: Record<string, string> = { 'User-Agent': opts.ua ?? UA_MOBILE, ...(opts.extraHeaders ?? {}) }
  const via: Request[] = []

  let curUrl = url
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const req = new Request(curUrl, { headers })
    const res = await fetch(req, {
      redirect: 'manual',
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      ...getDispatcherOpt(),
    })
    const status = res.status
    const location = res.headers.get('location')

    if (status >= 300 && status < 400 && location) {
      // 是重定向
      if (policy === 'manual') {
        return { url: curUrl, status, location, body: '', headers: res.headers }
      }
      if (typeof policy === 'function') {
        via.push(req)
        const next = new Request(new URL(location, curUrl).toString(), { headers })
        if (!policy(next, via)) {
          return { url: curUrl, status, location, body: '', headers: res.headers }
        }
        curUrl = next.url
        continue
      }
      // follow
      via.push(req)
      curUrl = new URL(location, curUrl).toString()
      continue
    }

    // 非重定向：最终响应
    const body = await res.text()
    return { url: curUrl, status, location: null, body, headers: res.headers }
  }
  throw new Error(`重定向次数超过上限 ${maxRedirects}`)
}

/** 便捷方法：POST（微博/最右/皮皮搞笑用） */
export async function postText(
  url: string,
  body: string | Record<string, unknown>,
  opts: FetchTextOpts & { contentType?: string } = {},
): Promise<FetchTextResult> {
  const headers: Record<string, string> = {
    'User-Agent': opts.ua ?? UA_MOBILE,
    'Content-Type': opts.contentType ?? 'application/json',
    ...(opts.extraHeaders ?? {}),
  }
  const res = await ky(url, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
    timeout: opts.timeoutMs ?? 15_000,
    redirect: 'follow',
    throwHttpErrors: false,
    ...getDispatcherOpt(),
  })
  return { url: res.url, status: res.status, body: await res.text(), headers: res.headers }
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/core/http.test.ts
```

Expected: 全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/http.ts test/core/http.test.ts
git commit -m "feat(core): add http client (ky + fetchWithRedirect + dispatcher injection)"
```

---

### Task 7: core 桶导出 + 全量回归

**Files:**
- Create: `src/core/index.ts`

- [ ] **Step 1: 写 barrel**

```ts
// src/core/index.ts
export * from './types'
export * from './errors'
export * from './url'
export * from './json-path'
export * from './http'
export * from './user-agent'
```

- [ ] **Step 2: 全量测试 + 类型检查**

```bash
pnpm test
pnpm typecheck
```

Expected: core 全部单测通过、类型无错。

- [ ] **Step 3: 提交**

```bash
git add src/core/index.ts
git commit -m "feat(core): add barrel export"
```

---

✅ **02 完成标志**：`src/core/` 6 个模块全部实现，单测全绿；core 零运行时依赖（仅 ky）；不 import hono/node。
