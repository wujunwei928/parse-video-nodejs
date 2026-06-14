# 06 · 解析器批次 1 · 核心难点平台（抖音/快手/小红书）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行。步骤用 `- [ ]` 跟踪。

**Goal:** 实现并注册抖音、快手、小红书三个难点平台，打通 core→parser→server→adapter 全链路端到端解析。

**Architecture:** 每平台一个文件，副作用 import 即注册（`registerParser`）。测试用 **内联最小 fixture**（手写结构正确的 HTML/JSON）+ `mockFetch` helper，自包含、不依赖网络、不依赖 05 的采集脚本。

**关键提醒：**
- 抖音 `a_bogus` 是 **64 位随机串、非签名**，直接 `randSeq(64)`，勿实现签名算法
- canonical 提取用**正则**（Workers 无 DOM）
- 抖音 App 分享若重定向到 `ixigua.com`，运行时委托 xigua（07 接入后生效；06 阶段该罕见分支会抛错，正常抖音 URL 不受影响）

**Tech Stack:** core（fetchText/fetchWithRedirect/getPath）

**依赖:** 02, 03, 05 完成

---

### Task 1: mock fetch 测试 helper

**Files:**
- Create: `test/helpers/mock-fetch.ts`

- [ ] **Step 1: 写 helper**

```ts
// test/helpers/mock-fetch.ts
import { vi } from 'vitest'

export interface MockRoute {
  match: (url: string) => boolean
  status?: number
  body?: string
  location?: string
  contentType?: string
}

/**
 * mock 全局 fetch，按 routes 顺序匹配 URL。
 * ky 与 fetchWithRedirect 都基于 fetch，mock 一处覆盖全部 HTTP 路径。
 */
export function mockFetch(routes: MockRoute[]): void {
  const fn = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : (input as Request).url
    for (const r of routes) {
      if (r.match(url)) {
        const headers = new Headers()
        if (r.location) headers.set('location', r.location)
        if (r.contentType) headers.set('content-type', r.contentType)
        return new Response(r.body ?? '', { status: r.status ?? 200, headers })
      }
    }
    return new Response('', { status: 404 })
  }
  vi.stubGlobal('fetch', vi.fn(fn))
}
```

- [ ] **Step 2: 提交**

```bash
git add test/helpers/mock-fetch.ts
git commit -m "test: add mockFetch helper"
```

---

### Task 2: 抖音 douyin（TDD）

**Files:**
- Create: `src/parsers/douyin.ts`
- Test: `test/parsers/douyin.test.ts`
- 对齐源文件: `/code/parse-video/parser/douyin.go`

- [ ] **Step 1: 写失败测试（内联 fixture，自包含）**

```ts
// test/parsers/douyin.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/douyin' // 副作用注册

// 最小但结构正确的抖音视频页 HTML（含 _ROUTER_DATA）
const DOUYIN_VIDEO_HTML = `
<link rel="canonical" href="https://www.iesdouyin.com/share/video/7000000000000000000" />
<script>window._ROUTER_DATA = {"loaderData":{"video_(id)/page":{"videoInfoRes":{"item_list":[{"desc":"视频标题","author":{"sec_uid":"uid-1","nickname":"作者名","avatar_thumb":{"url_list":["https://avatar.jpg"]}},"video":{"play_addr":{"url_list":["https://v.douyin.com/playwm"],"uri":"https://music.mp3"},"cover":{"url_list":["https://cover.jpg"]}}}]}}}}}</script>
`

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('v.douyin.com/abc'), status: 302, location: 'https://www.iesdouyin.com/share/video/7000000000000000000' },
    { match: (u) => u.includes('iesdouyin.com/share/video'), body: DOUYIN_VIDEO_HTML, contentType: 'text/html' },
    { match: (u) => u.includes('playwm') || u.includes('/play'), status: 302, location: 'https://realvideo.douyincdn.com/v.mp4' },
  ])
})

describe('douyin parseShareUrl', () => {
  it('App 短链 → 解析视频', async () => {
    const info = await parseVideoShareUrl('https://v.douyin.com/abc')
    expect(info.title).toBe('视频标题')
    expect(info.author.name).toBe('作者名')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    expect(info.cover_url).toBe('https://cover.jpg')
    // playwm→play + 取 302 真实地址
    expect(info.video_url).toBe('https://realvideo.douyincdn.com/v.mp4')
    // 视频场景 music 置空（对齐 Go）
    expect(info.music_url).toBe('')
  })

  it('PC 链接 → 解析视频', async () => {
    const info = await parseVideoShareUrl('https://www.iesdouyin.com/share/video/7000000000000000000')
    expect(info.title).toBe('视频标题')
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/parsers/douyin.test.ts
```

Expected: FAIL（`douyin.ts` 未注册）。

- [ ] **Step 3: 写实现**

```ts
// src/parsers/douyin.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, fetchWithRedirect, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser, getEntryBySource } from './registry'

const UA = UA_MOBILE

/** 随机字母数字串（a_bogus 是随机串，非签名）—— 对齐 Go randSeq */
function randSeq(n: number): string {
  const letters = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
  let s = ''
  for (let i = 0; i < n; i++) s += letters[Math.floor(Math.random() * letters.length)]
  return s
}

/** 固定位数随机数字（前导零）—— 对齐 Go generateFixedLengthNumericID */
function randomNumericId(length: number): string {
  let s = ''
  for (let i = 0; i < length; i++) s += Math.floor(Math.random() * 10)
  return s
}

/** 正则提取 canonical link（无 DOM 环境）—— 对齐 Go getCanonicalFromHTML */
function extractCanonical(html: string): string {
  const tag = html.match(/<link[^>]*\brel=["']canonical["'][^>]*>/i)
  if (!tag) return ''
  const href = tag[0].match(/\bhref=["']([^"']+)["']/i)
  return href ? href[1] : ''
}

/** 优先非 webp 图片 URL —— 对齐 Go getNoWebpUrl */
function pickNonWebp(urls: string[]): string {
  const found = urls.find((u) => !u.includes('.webp'))
  return found ?? urls[0] ?? ''
}

/** 从 URL 路径解析 videoId —— 对齐 Go parseVideoIdFromPath */
function parseVideoIdFromPath(urlPath: string): string {
  const u = new URL(urlPath)
  const modalId = u.searchParams.get('modal_id')
  if (modalId) return modalId
  const parts = u.pathname.replace(/^\/|\/$/g, '').split('/')
  return parts.length > 0 ? (parts[parts.length - 1] ?? '') : ''
}

/** 按视频 ID 解析 —— 对齐 Go douYin.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const reqUrl = `https://www.iesdouyin.com/share/video/${videoId}`
  const res = await fetchText(reqUrl, { ua: UA })
  const body = res.body

  let isNote = false
  const canonical = extractCanonical(body)
  if (canonical.includes('/note/')) isNote = true

  let jsonStr = ''
  let data: any

  if (isNote) {
    const webId = '75' + randomNumericId(15)
    const aBogus = randSeq(64)
    const slideUrl = `https://www.iesdouyin.com/web/api/v2/aweme/slidesinfo/?reflow_source=reflow_page&web_id=${webId}&device_id=${webId}&aweme_ids=%5B${videoId}%5D&request_source=200&a_bogus=${aBogus}`
    const slideRes = await fetchText(slideUrl, { ua: UA })
    jsonStr = slideRes.body
    data = getPath(JSON.parse(jsonStr), 'aweme_details.0')
    if (!data) isNote = false
  }

  if (!isNote) {
    const m = body.match(/window\._ROUTER_DATA\s*=\s*([\s\S]*?)<\/script>/)
    if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
    jsonStr = m[1].trim()
    data = getPath(JSON.parse(jsonStr), 'loaderData.video_(id)/page.videoInfoRes.item_list.0')
  }

  if (!data) {
    const filterObj = getPath(JSON.parse(jsonStr), `loaderData.video_(id)/page.videoInfoRes.filter_list.#(aweme_id=="${videoId}")`)
    throw new ParseError(
      'PARSE_FAILED',
      `get video info fail: ${getPath(filterObj, 'filter_reason') ?? ''} - ${getPath(filterObj, 'detail_msg') ?? ''}`,
    )
  }

  // 图集
  const imagesObjArr: any[] = (getPath(data, 'images') as any[]) ?? []
  const images: ImgInfo[] = []
  for (const item of imagesObjArr) {
    const urlList: string[] = (getPath(item, 'url_list') as string[]) ?? []
    const imageUrl = pickNonWebp(urlList)
    if (imageUrl) {
      images.push({ url: imageUrl, live_photo_url: (getPath(item, 'video.play_addr.url_list.0') as string) ?? '' })
    }
  }

  let videoUrl = ''
  if (!isNote) {
    videoUrl = ((getPath(data, 'video.play_addr.url_list.0') as string) ?? '').replace(/playwm/g, 'play')
  }
  let musicUrl = (getPath(data, 'video.play_addr.uri') as string) ?? ''
  if (images.length > 0) videoUrl = ''
  else musicUrl = ''

  const coverList: string[] = (getPath(data, 'video.cover.url_list') as string[]) ?? []
  const coverUrl = pickNonWebp(coverList)

  const info: VideoParseInfo = {
    author: {
      uid: (getPath(data, 'author.sec_uid') as string) ?? '',
      name: (getPath(data, 'author.nickname') as string) ?? '',
      avatar: (getPath(data, 'author.avatar_thumb.url_list.0') as string) ?? '',
    },
    title: (getPath(data, 'desc') as string) ?? '',
    video_url: videoUrl,
    music_url: musicUrl,
    cover_url: coverUrl,
    images,
  }

  // 视频 URL 取 302 真实地址 —— 对齐 Go getRedirectUrl
  if (info.video_url) {
    const r = await fetchWithRedirect(info.video_url, { redirect: 'manual', ua: UA })
    if (r.location) info.video_url = r.location
  }

  if (!info.video_url && info.images.length === 0) {
    throw new ParseError('PARSE_FAILED', '没有作品')
  }
  return info
}

/** 按分享链接解析 —— 对齐 Go douYin.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const host = new URL(shareUrl).host
  if (host === 'www.iesdouyin.com' || host === 'www.douyin.com') {
    return parseVideoId(parseVideoIdFromPath(shareUrl))
  }
  if (host === 'v.douyin.com') {
    const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA })
    const location = r.location
    if (!location) throw new ParseError('PARSE_FAILED', '无法获取抖音重定向地址')
    const videoId = parseVideoIdFromPath(location)
    if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
    // 重定向到西瓜 → 委托 xigua（07 接入后生效）
    if (location.includes('ixigua.com')) {
      const xigua = getEntryBySource('xigua')?.idParser
      if (xigua) return xigua.parseVideoId(videoId)
      throw new ParseError('PARSE_FAILED', 'xigua parser 尚未注册')
    }
    return parseVideoId(videoId)
  }
  throw new ParseError('PARSE_FAILED', `douyin not support this host: ${host}`)
}

registerParser('douyin', {
  urlParser: { parseShareUrl },
  idParser: { parseVideoId },
})
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/parsers/douyin.test.ts
```

Expected: 2 个测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/parsers/douyin.ts test/parsers/douyin.test.ts
git commit -m "feat(parsers): implement douyin (video + redirect)"
```

---

### Task 3: 快手 kuaishou（TDD）

**Files:**
- Create: `src/parsers/kuaishou.ts`
- Test: `test/parsers/kuaishou.test.ts`
- 对齐源文件: `/code/parse-video/parser/kuaishou.go`

- [ ] **Step 1: 写失败测试**

```ts
// test/parsers/kuaishou.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/kuaishou'

const KS_HTML = `
<script>window.INIT_STATE = {"pageKey":{"result":1,"photo":{"headUrl":"https://avatar.jpg","userName":"快手作者","caption":"快手标题","mainMvUrls":[{"url":"https://v.kuaishou.com/mv.mp4"}],"coverUrls":[{"url":"https://cover.jpg"}],"ext_params":{"atlas":{"cdn":["atlas-cdn.kscampus.com"],"list":["img1.jpg","img2.jpg"]}}}}}</script>
`

beforeEach(() => {
  mockFetch([
    // 初始短链 → 302 到 /short-video/（predicate 匹配，继续跟随）
    { match: (u) => u.includes('v.kuaishou.com/short'), status: 302, location: 'https://www.kuaishou.com/short-video/abc' },
    { match: (u) => u.endsWith('/abc') || u.includes('v.kuaishou.com/') && !u.includes('fw/photo'), status: 302, location: 'https://www.kuaishou.com/short-video/abc' },
    // /short-video/abc → 302 到 /fw/photo/（predicate 不匹配，停止）
    { match: (u) => u.includes('/short-video/abc'), status: 302, location: 'https://www.kuaishou.com/fw/photo/def' },
    // 最终页返回 HTML
    { match: (u) => u.includes('fw/photo/def'), body: KS_HTML, contentType: 'text/html' },
  ])
})

describe('kuaishou parseShareUrl', () => {
  it('跟随自定义重定向策略后解析', async () => {
    const info = await parseVideoShareUrl('https://v.kuaishou.com/xyz')
    expect(info.title).toBe('快手标题')
    expect(info.author.name).toBe('快手作者')
    expect(info.video_url).toBe('https://v.kuaishou.com/mv.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.images.map((i) => i.url)).toEqual([
      'https://atlas-cdn.kscampus.com/img1.jpg',
      'https://atlas-cdn.kscampus.com/img2.jpg',
    ])
  })
})
```

> mockFetch routes 的匹配顺序敏感：把更具体的 `/short-video/abc` 放在宽泛的 `v.kuaishou.com/` 之前。实现时按 URL 实际跳转链调整 route 的 match 条件，确保最终命中 `fw/photo/def` 返回 HTML。

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/parsers/kuaishou.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现**

```ts
// src/parsers/kuaishou.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

const ACCEPT = 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7'

/** 按分享链接解析 —— 对齐 Go kuaiShou.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  // 自定义重定向策略：路径匹配 /short-video/{id} 才继续跟随
  const shareRes = await fetchWithRedirect(shareUrl, {
    ua: UA_MOBILE,
    redirect: (req) => /^\/short-video\/[^/]+\/?$/.test(new URL(req.url).pathname),
    extraHeaders: { Accept: ACCEPT },
  })
  let locationUrl = (shareRes.location ?? shareUrl).replace('/fw/long-video/', '/fw/photo/')

  const res = await fetchText(locationUrl, { ua: UA_MOBILE, extraHeaders: { Accept: ACCEPT } })
  const m = res.body.match(/window\.INIT_STATE\s*=\s*([\s\S]*?)<\/script>/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const root: Record<string, any> = JSON.parse(m[1].trim())

  let videoRes: any
  for (const v of Object.values(root)) {
    if (v && typeof v === 'object' && 'result' in (v as object) && 'photo' in (v as object)) {
      videoRes = v
      break
    }
  }
  if (!videoRes) throw new ParseError('PARSE_FAILED', 'parse video json fail')
  if (Number(getPath(videoRes, 'result')) !== 1) {
    throw new ParseError('PARSE_FAILED', `获取作品信息失败:result=${getPath(videoRes, 'result')}`)
  }

  const data: any = getPath(videoRes, 'photo')
  const imageCdnHost: string = (getPath(data, 'ext_params.atlas.cdn.0') as string) ?? ''
  const imagesObjArr: string[] = (getPath(data, 'ext_params.atlas.list') as string[]) ?? []
  const images: ImgInfo[] = []
  if (imageCdnHost && imagesObjArr.length) {
    for (const item of imagesObjArr) {
      images.push({ url: `https://${imageCdnHost}/${item}`, live_photo_url: '' })
    }
  }

  return {
    author: {
      uid: '',
      name: (getPath(data, 'userName') as string) ?? '',
      avatar: (getPath(data, 'headUrl') as string) ?? '',
    },
    title: (getPath(data, 'caption') as string) ?? '',
    video_url: (getPath(data, 'mainMvUrls.0.url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'coverUrls.0.url') as string) ?? '',
    images,
  }
}

registerParser('kuaishou', { urlParser: { parseShareUrl } })
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/parsers/kuaishou.test.ts
```

Expected: 通过。

- [ ] **Step 5: 提交**

```bash
git add src/parsers/kuaishou.ts test/parsers/kuaishou.test.ts
git commit -m "feat(parsers): implement kuaishou (custom redirect policy)"
```

---

### Task 4: 小红书 redbook（TDD）

**Files:**
- Create: `src/parsers/redbook.ts`
- Test: `test/parsers/redbook.test.ts`
- 对齐源文件: `/code/parse-video/parser/redbook.go`

- [ ] **Step 1: 写失败测试（含视频 + 图集两种）**

```ts
// test/parsers/redbook.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/redbook'

const RB_VIDEO_HTML = `
<script>window.__INITIAL_STATE__ = {"note":{"currentNoteId":"note-1","noteDetailMap":{"note-1":{"note":{"title":"小红书视频","user":{"userId":"u1","nickname":"小红书博主","avatar":"https://avatar.jpg"},"video":{"media":{"stream":{"h264":[{"masterUrl":"https://video.mp4"}]}}},"imageList":[{"urlDefault":"https://cover.jpg"}]}}}}}</script>
`

const RB_ALBUM_HTML = `
<script>window.__INITIAL_STATE__ = {"note":{"currentNoteId":"note-2","noteDetailMap":{"note-2":{"note":{"title":"小红书图集","user":{"userId":"u2","nickname":"图集作者","avatar":"https://avatar2.jpg"},"imageList":[{"urlDefault":"https://ci.xiaohongshu.com/notes_pre_post/abc!hw","livePhoto":true,"stream":{"h264":[{"masterUrl":"https://livephoto.mp4"}]}}]}}}}}</script>
`

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('/video-note'), body: RB_VIDEO_HTML, contentType: 'text/html' },
    { match: (u) => u.includes('/album-note'), body: RB_ALBUM_HTML, contentType: 'text/html' },
  ])
})

describe('redbook parseShareUrl', () => {
  it('解析视频', async () => {
    const info = await parseVideoShareUrl('https://www.xiaohongshu.com/video-note/xxx')
    expect(info.title).toBe('小红书视频')
    expect(info.author.name).toBe('小红书博主')
    expect(info.video_url).toBe('https://video.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.images).toEqual([])
  })

  it('解析图集（含 livePhoto）', async () => {
    const info = await parseVideoShareUrl('https://www.xiaohongshu.com/album-note/yyy')
    expect(info.title).toBe('小红书图集')
    expect(info.video_url).toBe('')
    // abc!hw → 取 abc，拼 notes_pre_post
    expect(info.images[0].url).toBe('https://ci.xiaohongshu.com/notes_pre_post/abc?imageView2/format/jpg')
    expect(info.images[0].live_photo_url).toBe('https://livephoto.mp4')
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
pnpm test test/parsers/redbook.test.ts
```

Expected: FAIL。

- [ ] **Step 3: 写实现**

```ts
// src/parsers/redbook.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_REDBOOK } from '../core/user-agent'
import { registerParser } from './registry'

/** 按分享链接解析 —— 对齐 Go redBook.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const res = await fetchText(shareUrl, { ua: UA_REDBOOK })
  const m = res.body.match(/window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)<\/script>/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const root: any = JSON.parse(m[1].trim())

  const nodeId: string = (getPath(root, 'note.currentNoteId') as string) ?? ''
  const data: any = getPath(root, `note.noteDetailMap.${nodeId}.note`)
  const videoUrl: string = (getPath(data, 'video.media.stream.h264.0.masterUrl') as string) ?? ''

  const imagesObjArr: any[] = (getPath(data, 'imageList') as any[]) ?? []
  const images: ImgInfo[] = []
  if (!videoUrl) {
    for (const item of imagesObjArr) {
      const imageUrl: string = (getPath(item, 'urlDefault') as string) ?? ''
      if (!imageUrl) continue
      const slash = imageUrl.lastIndexOf('/')
      const imgId = imageUrl.slice(slash + 1).split('!')[0]
      const spectrum = imageUrl.includes('spectrum') ? 'spectrum/' : ''
      let newUrl = `https://ci.xiaohongshu.com/notes_pre_post/${spectrum}${imgId}?imageView2/format/jpg`
      if (!imageUrl.includes('notes_pre_post')) newUrl = imageUrl
      const img: ImgInfo = { url: newUrl, live_photo_url: '' }
      if (getPath(item, 'livePhoto') === true) {
        const h264: any[] = (getPath(item, 'stream.h264') as any[]) ?? []
        for (const lp of h264) {
          const lpUrl = getPath(lp, 'masterUrl') as string | undefined
          if (lpUrl) {
            img.live_photo_url = lpUrl
            break
          }
        }
      }
      images.push(img)
    }
  }

  return {
    author: {
      uid: (getPath(data, 'user.userId') as string) ?? '',
      name: (getPath(data, 'user.nickname') as string) ?? '',
      avatar: (getPath(data, 'user.avatar') as string) ?? '',
    },
    title: (getPath(data, 'title') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(data, 'imageList.0.urlDefault') as string) ?? '',
    images,
  }
}

registerParser('redbook', { urlParser: { parseShareUrl } })
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
pnpm test test/parsers/redbook.test.ts
```

Expected: 2 个测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/parsers/redbook.ts test/parsers/redbook.test.ts
git commit -m "feat(parsers): implement redbook (video + album + livephoto)"
```

---

### Task 5: 确保三个 parser 在 app 启动时被加载

**Files:**
- Modify: `src/server/app.ts`（在 `createApp` 开头 import 三个 parser 触发注册）
- Modify: `src/parsers/index.ts`（或单独 import）

- [ ] **Step 1: 在 app.ts 顶部增加副作用 import**

在 `src/server/app.ts` 的 import 区追加：

```ts
import '../parsers/douyin'
import '../parsers/kuaishou'
import '../parsers/redbook'
```

> 这些 import 仅触发 `registerParser` 副作用，确保 app 启动时抖音/快手/小红书已注册。07/08 的平台同样在此追加。

- [ ] **Step 2: 全量回归**

```bash
pnpm test
pnpm typecheck
```

Expected: 全绿。

- [ ] **Step 3: 提交**

```bash
git add src/server/app.ts
git commit -m "feat(server): wire up batch1 parsers (douyin/kuaishou/redbook)"
```

---

### Task 6: 三平台端到端冒烟（可选，真实 URL）

> 此 task 需真实网络，仅本地手动验证，不进 CI。

- [ ] **Step 1: 启动 Node 服务**

```bash
pnpm dev
```

- [ ] **Step 2: 用真实分享链接验证**

```bash
curl 'http://localhost:8080/api/v1/parse?url=<抖音分享链接>' | jq
curl 'http://localhost:8080/api/v1/parse?url=<快手分享链接>' | jq
curl 'http://localhost:8080/api/v1/parse?url=<小红书分享链接>' | jq
```

Expected: 返回 `{"status":"success","data":{"title":...,"video_url":...}}`。

> 若某平台返回 PARSE_FAILED，说明平台页面结构已变——用 `pnpm tsx scripts/fetch-fixtures.ts <source> <url>` 抓取最新页面，对照调整正则/字段路径。

---

✅ **06 完成标志**：抖音、快手、小红书三平台实现并注册，内联 fixture 单测全绿；Node/CF/Vercel 三平台端到端解析真实链接成功（冒烟）。此时已是**完整可用的 3 平台解析服务**。
