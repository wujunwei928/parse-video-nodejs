# 03 · parser 框架（契约 + 注册表 + 入口路由）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行。步骤用 `- [ ]` 跟踪。

**Goal:** 实现 parser 契约接口、26 平台静态元数据注册表、入口路由（`parseVideoShareUrl` / `parseVideoId` / `batch`）。本计划不实现任何平台解析逻辑（06-08 接入），但框架可被 server 层和测试立即使用。

**Architecture:** 注册表分离「静态元数据」与「运行时 parser 实现」——元数据（source/name/domains/supportsUrl/supportsId）一次性录入；parser 通过 `registerParser` 增量注入。`/api/v1/platforms` 返回静态能力（对齐 Go），解析时检查 parser 是否已注册。

**Tech Stack:** TypeScript（仅依赖 core）

**依赖:** 02 完成

---

### Task 1: 契约接口

**Files:**
- Create: `src/parsers/contract.ts`

- [ ] **Step 1: 写实现**

```ts
// src/parsers/contract.ts
import type { VideoParseInfo } from '../core/types'

/** 按 分享链接 解析（对齐 Go videoShareUrlParser） */
export interface ShareUrlParser {
  parseShareUrl(shareUrl: string): Promise<VideoParseInfo>
}

/** 按 视频 ID 解析（对齐 Go videoIdParser） */
export interface IdParser {
  parseVideoId(videoId: string): Promise<VideoParseInfo>
}

/** 一个平台可同时实现两者（按需） */
export interface PlatformParsers {
  urlParser?: ShareUrlParser
  idParser?: IdParser
}
```

- [ ] **Step 2: 类型检查 + 提交**

```bash
pnpm typecheck
git add src/parsers/contract.ts
git commit -m "feat(parsers): add platform parser contracts"
```

---

### Task 2: 注册表（26 平台静态元数据）

**Files:**
- Create: `src/parsers/registry.ts`
- Test: `test/parsers/registry.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
// test/parsers/registry.test.ts
import { describe, it, expect } from 'vitest'
import { getEntryBySource, findEntryByDomain, registerParser, PLATFORMS } from '../../src/parsers/registry'

describe('registry', () => {
  it('包含 26 个平台', () => {
    expect(PLATFORMS.length).toBe(26)
  })

  it('抖音元数据正确', () => {
    const e = getEntryBySource('douyin')!
    expect(e.name).toBe('抖音')
    expect(e.domains).toContain('v.douyin.com')
    expect(e.supportsUrl).toBe(true)
    expect(e.supportsId).toBe(true)
  })

  it('按域名查找（strings.Contains 语义）', () => {
    expect(findEntryByDomain('https://v.douyin.com/abc')?.source).toBe('douyin')
    expect(findEntryByDomain('https://b23.tv/xxx')?.source).toBe('bilibili')
  })

  it('未知域名返回 undefined', () => {
    expect(findEntryByDomain('https://example.com')).toBeUndefined()
  })

  it('registerParser 注入 parser 实现', () => {
    const fake = { parseShareUrl: async () => ({}) as never }
    registerParser('douyin', { urlParser: fake })
    expect(getEntryBySource('douyin')?.urlParser).toBe(fake)
  })

  it('小红书只支持 url 解析', () => {
    const e = getEntryBySource('redbook')!
    expect(e.supportsUrl).toBe(true)
    expect(e.supportsId).toBe(false)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/parsers/registry.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现**

```ts
// src/parsers/registry.ts
import type { ShareUrlParser, IdParser, PlatformParsers } from './contract'

/** 平台静态元数据（对齐 Go vars.go videoSourceInfoMapping） */
export interface PlatformMeta {
  source: string
  name: string
  domains: string[]
  supportsUrl: boolean
  supportsId: boolean
}

/** 运行时条目 = 元数据 + 可选 parser 实现 */
export interface PlatformEntry extends PlatformMeta {
  urlParser?: ShareUrlParser
  idParser?: IdParser
}

// 26 平台元数据（domains / supportsUrl / supportsId 严格对齐 Go vars.go）
export const PLATFORMS: PlatformEntry[] = [
  { source: 'douyin', name: '抖音', domains: ['v.douyin.com', 'www.iesdouyin.com', 'www.douyin.com'], supportsUrl: true, supportsId: true },
  { source: 'kuaishou', name: '快手', domains: ['v.kuaishou.com', 'www.kuaishou.com'], supportsUrl: true, supportsId: false },
  { source: 'zuiyou', name: '最右', domains: ['share.xiaochuankeji.cn'], supportsUrl: true, supportsId: false },
  { source: 'xigua', name: '西瓜视频', domains: ['v.ixigua.com'], supportsUrl: true, supportsId: true },
  { source: 'pipixia', name: '皮皮虾', domains: ['h5.pipix.com'], supportsUrl: true, supportsId: true },
  { source: 'weishi', name: '微视', domains: ['isee.weishi.qq.com'], supportsUrl: true, supportsId: true },
  { source: 'huoshan', name: '火山', domains: ['share.huoshan.com'], supportsUrl: true, supportsId: true },
  { source: 'lishipin', name: '梨视频', domains: ['www.pearvideo.com'], supportsUrl: true, supportsId: true },
  { source: 'pipigaoxiao', name: '皮皮搞笑', domains: ['h5.pipigx.com'], supportsUrl: true, supportsId: true },
  { source: 'quanmin', name: '度小视', domains: ['xspshare.baidu.com'], supportsUrl: true, supportsId: true },
  { source: 'huya', name: '虎牙', domains: ['v.huya.com'], supportsUrl: true, supportsId: true },
  { source: 'acfun', name: 'AcFun', domains: ['www.acfun.cn'], supportsUrl: true, supportsId: true },
  { source: 'weibo', name: '微博', domains: ['weibo.com'], supportsUrl: true, supportsId: true },
  { source: 'lvzhou', name: '绿洲', domains: ['weibo.cn'], supportsUrl: true, supportsId: true },
  { source: 'meipai', name: '美拍', domains: ['meipai.com'], supportsUrl: true, supportsId: true },
  { source: 'doupai', name: '逗拍', domains: ['doupai.cc'], supportsUrl: true, supportsId: true },
  { source: 'quanminkge', name: '全民K歌', domains: ['kg.qq.com'], supportsUrl: true, supportsId: true },
  { source: 'sixroom', name: '六间房', domains: ['6.cn'], supportsUrl: true, supportsId: true },
  { source: 'xinpianchang', name: '新片场', domains: ['xinpianchang.com'], supportsUrl: true, supportsId: false },
  { source: 'haokan', name: '好看视频', domains: ['haokan.baidu.com', 'haokan.hao123.com'], supportsUrl: true, supportsId: true },
  { source: 'redbook', name: '小红书', domains: ['www.xiaohongshu.com', 'xhslink.com'], supportsUrl: true, supportsId: false },
  { source: 'bilibili', name: '哔哩哔哩', domains: ['bilibili.com', 'b23.tv'], supportsUrl: true, supportsId: false },
  { source: 'twitter', name: 'X/Twitter', domains: ['x.com', 'twitter.com', 't.co'], supportsUrl: true, supportsId: true },
  { source: 'qqvideo', name: '腾讯视频', domains: ['v.qq.com'], supportsUrl: true, supportsId: true },
  { source: 'sohu', name: '搜狐视频', domains: ['tv.sohu.com', 'my.tv.sohu.com'], supportsUrl: true, supportsId: true },
  { source: 'cctv', name: '央视网', domains: ['tv.cctv.cn', 'tv.cctv.com'], supportsUrl: true, supportsId: true },
]

const bySource = new Map(PLATFORMS.map((p) => [p.source, p]))

/** 按 source 取条目 */
export function getEntryBySource(source: string): PlatformEntry | undefined {
  return bySource.get(source)
}

/** 按域名查找（strings.Contains 语义，对齐 Go parseVideoShareUrl 路由） */
export function findEntryByDomain(shareUrl: string): PlatformEntry | undefined {
  for (const entry of PLATFORMS) {
    if (entry.domains.some((d) => shareUrl.includes(d))) return entry
  }
  return undefined
}

/** 注入平台 parser 实现（06-08 每个 task 调用） */
export function registerParser(source: string, parsers: PlatformParsers): void {
  const entry = bySource.get(source)
  if (!entry) throw new Error(`未知平台 source: ${source}`)
  if (parsers.urlParser) entry.urlParser = parsers.urlParser
  if (parsers.idParser) entry.idParser = parsers.idParser
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/parsers/registry.test.ts
```

Expected: 全部通过。

- [ ] **Step 5: 提交**

```bash
git add src/parsers/registry.ts test/parsers/registry.test.ts
git commit -m "feat(parsers): add 26-platform registry and registerParser"
```

---

### Task 3: 入口路由（TDD）

**Files:**
- Create: `src/parsers/index.ts`
- Test: `test/parsers/index.test.ts`

- [ ] **Step 1: 写失败测试（用 stub parser）**

```ts
// test/parsers/index.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  parseVideoShareUrl,
  parseVideoShareUrlByRegexp,
  parseVideoId,
  batchParseVideoId,
} from '../../src/parsers'
import { registerParser, getEntryBySource } from '../../src/parsers/registry'
import type { VideoParseInfo } from '../../src/core/types'

const stub = (over: Partial<VideoParseInfo> = {}): VideoParseInfo => ({
  author: { uid: 'u', name: 'n', avatar: 'a' },
  title: 't',
  video_url: 'vu',
  music_url: '',
  cover_url: 'c',
  images: [],
  ...over,
})

beforeEach(() => {
  // 为 douyin 注册 stub parser（仅测试用）
  registerParser('douyin', {
    urlParser: { parseShareUrl: async () => stub({ title: 'from-url' }) },
    idParser: { parseVideoId: async () => stub({ title: 'from-id' }) },
  })
})

describe('parseVideoShareUrl', () => {
  it('按域名路由到对应平台 urlParser', async () => {
    const r = await parseVideoShareUrl('https://v.douyin.com/abc')
    expect(r.title).toBe('from-url')
  })

  it('未知域名抛错', async () => {
    await expect(parseVideoShareUrl('https://unknown.com/x')).rejects.toThrow()
  })

  it('平台未注册 parser 抛错', async () => {
    // kuaishou 元数据存在但 parser 未注册
    await expect(parseVideoShareUrl('https://v.kuaishou.com/x')).rejects.toThrow()
  })
})

describe('parseVideoShareUrlByRegexp', () => {
  it('从分享文案提取 URL 后解析', async () => {
    const r = await parseVideoShareUrlByRegexp('文案 https://v.douyin.com/abc 结尾')
    expect(r.title).toBe('from-url')
  })
})

describe('parseVideoId', () => {
  it('按 source 调 idParser', async () => {
    const r = await parseVideoId('douyin', '123')
    expect(r.title).toBe('from-id')
  })

  it('平台不支持 ID 解析抛错', async () => {
    await expect(parseVideoId('redbook', '123')).rejects.toThrow()
  })
})

describe('batchParseVideoId', () => {
  it('并发解析，返回每条结果', async () => {
    const m = await batchParseVideoId('douyin', ['1', '2'])
    expect(m.get('1')?.info?.title).toBe('from-id')
    expect(m.get('2')?.info?.title).toBe('from-id')
  })

  it('单条失败不影响其他', async () => {
    registerParser('douyin', {
      idParser: {
        parseVideoId: async (id) => {
          if (id === 'bad') throw new Error('boom')
          return stub()
        },
      },
    })
    const m = await batchParseVideoId('douyin', ['ok', 'bad'])
    expect(m.get('ok')?.info).toBeDefined()
    expect(m.get('bad')?.error).toBeDefined()
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/parsers/index.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现**

```ts
// src/parsers/index.ts
import { matchUrlFromString, ParseError, ErrCodes } from '../core'
import type { VideoParseInfo, BatchParseItem } from '../core/types'
import { findEntryByDomain, getEntryBySource } from './registry'

/**
 * 按分享链接解析（对齐 Go parser.go ParseVideoShareUrl）
 * 域名匹配用 includes 语义。
 */
export async function parseVideoShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const entry = findEntryByDomain(shareUrl)
  if (!entry) {
    throw new ParseError(ErrCodes.UnsupportedURL, `share url [${shareUrl}] not have source config`)
  }
  if (!entry.urlParser) {
    throw new ParseError(ErrCodes.ParseFailed, `source ${entry.source} parser 尚未注册`)
  }
  return entry.urlParser.parseShareUrl(shareUrl)
}

/** 从分享文案正则提取 URL 后解析（对齐 Go ParseVideoShareUrlByRegexp） */
export async function parseVideoShareUrlByRegexp(shareMsg: string): Promise<VideoParseInfo> {
  const url = matchUrlFromString(shareMsg)
  return parseVideoShareUrl(url)
}

/** 按 source + videoId 解析（对齐 Go ParseVideoId） */
export async function parseVideoId(source: string, videoId: string): Promise<VideoParseInfo> {
  if (!videoId || !source) throw new ParseError(ErrCodes.MissingParameter, 'video id or source is empty')
  const entry = getEntryBySource(source)
  if (!entry) throw new ParseError(ErrCodes.UnsupportedSource, `未知的平台: ${source}`)
  if (!entry.supportsId) throw new ParseError(ErrCodes.IDParseNotSupported, '该平台暂不支持视频 ID 解析')
  if (!entry.idParser) throw new ParseError(ErrCodes.ParseFailed, `source ${source} parser 尚未注册`)
  return entry.idParser.parseVideoId(videoId)
}

/** 批量按 ID 解析（对齐 Go BatchParseVideoId，Promise.all 并发） */
export async function batchParseVideoId(
  source: string,
  videoIds: string[],
): Promise<Map<string, BatchParseItem>> {
  const results = await Promise.all(
    videoIds.map(async (id): Promise<[string, BatchParseItem]> => {
      try {
        const info = await parseVideoId(source, id)
        return [id, { info }]
      } catch (e) {
        return [id, { error: e }]
      }
    }),
  )
  return new Map(results)
}

// 桶导出 registry（供 server / 各平台注册使用）
export * from './registry'
export * from './contract'
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/parsers/index.test.ts
```

Expected: 全部通过。

- [ ] **Step 5: 全量回归 + 提交**

```bash
pnpm test
pnpm typecheck
git add src/parsers/index.ts test/parsers/index.test.ts
git commit -m "feat(parsers): add parse entry routes (shareUrl/id/batch)"
```

---

✅ **03 完成标志**：parser 契约 + 26 平台注册表 + 入口路由就绪，单测全绿；server 层可立即消费。
