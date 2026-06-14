# 07 · 解析器批次 2 · 主流平台（7 个）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行。步骤用 `- [ ]` 跟踪。

**Goal:** 实现并注册 B站、微博、西瓜、皮皮虾、微视、火山、最右 7 个主流平台。

**约定（所有 task 通用）：**
- 每平台一个文件，`registerParser` 副作用注册
- 测试用 `test/helpers/mock-fetch.ts`（06 Task 1 已建）+ 内联最小 fixture，自包含
- 实现完每个 task：`pnpm test test/parsers/<source>.test.ts` 通过后提交
- 提交信息：`feat(parsers): implement <source>`
- 每个文件顶部 `/* eslint-disable @typescript-eslint/no-explicit-any */`（解析动态 JSON）

**依赖:** 06 完成（含 mock-fetch helper）

---

### Task 1: B站 bilibili

**Files:** `src/parsers/bilibili.ts` · `test/parsers/bilibili.test.ts` · 对齐 `/code/parse-video/parser/bilibili.go`

- [ ] **Step 1: 写测试**

```ts
// test/parsers/bilibili.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/bilibili'

const VIEW_JSON = JSON.stringify({
  code: 0,
  data: {
    title: 'B站视频', pic: 'https://cover.jpg',
    owner: { mid: 12345, name: 'UP主', face: 'https://face.jpg' },
    pages: [{ cid: 67890 }],
  },
})
const PLAY_JSON = JSON.stringify({
  code: 0,
  data: { durl: [{ url: 'https://video.mp4' }] },
})

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('b23.tv/abc'), status: 302, location: 'https://www.bilibili.com/video/BV1xxx' },
    { match: (u) => u.includes('/view?'), body: VIEW_JSON, contentType: 'application/json' },
    { match: (u) => u.includes('/playurl'), body: PLAY_JSON, contentType: 'application/json' },
  ])
})

describe('bilibili', () => {
  it('b23.tv 短链 → 解析视频', async () => {
    const info = await parseVideoShareUrl('https://b23.tv/abc')
    expect(info.title).toBe('B站视频')
    expect(info.author.name).toBe('UP主')
    expect(info.author.uid).toBe('12345')
    expect(info.video_url).toBe('https://video.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
  })
})
```

- [ ] **Step 2: 运行确认失败，写实现**

```bash
pnpm test test/parsers/bilibili.test.ts
```

```ts
// src/parsers/bilibili.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, fetchWithRedirect, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_BILIBILI } from '../core/user-agent'
import { registerParser } from './registry'

/** 从 URL 取 BVID —— 对齐 Go getBvidFromURL */
async function getBvid(rawURL: string): Promise<string> {
  const u = new URL(rawURL)
  if (u.host.includes('b23.tv')) {
    const r = await fetchWithRedirect(rawURL, { redirect: 'manual', ua: UA_BILIBILI })
    if (!r.location) throw new ParseError('PARSE_FAILED', '无法从b23.tv获取重定向链接')
    return getBvid(r.location)
  }
  if (u.host.includes('bilibili.com')) {
    const parts = u.pathname.replace(/^\/|\/$/g, '').split('/')
    if (parts.length >= 2 && parts[0] === 'video' && parts[1].startsWith('BV')) return parts[1]!
  }
  throw new ParseError('PARSE_FAILED', '不是有效的B站视频链接')
}

async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const bvid = await getBvid(shareUrl)
  const viewRes = await fetchText(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, {
    ua: UA_BILIBILI,
    extraHeaders: { Referer: 'https://www.bilibili.com/' },
  })
  const view: any = JSON.parse(viewRes.body)
  if (view.code !== 0) throw new ParseError('PARSE_FAILED', `B站API返回错误: ${view.message}`)
  const cid = getPath(view, 'data.pages.0.cid')
  if (cid === undefined) throw new ParseError('PARSE_FAILED', '视频没有可用的分页数据')

  const playRes = await fetchText(
    `https://api.bilibili.com/x/player/playurl?otype=json&fnver=0&fnval=0&qn=80&bvid=${bvid}&cid=${cid}&platform=html5`,
    { ua: UA_BILIBILI, extraHeaders: { Referer: 'https://www.bilibili.com/' } },
  )
  const play: any = JSON.parse(playRes.body)
  if (play.code !== 0) throw new ParseError('PARSE_FAILED', `B站API返回错误: ${play.message}`)
  const videoUrl = getPath(play, 'data.durl.0.url') as string | undefined
  if (!videoUrl) throw new ParseError('PARSE_FAILED', '无法获取该视频')

  return {
    author: {
      uid: String(getPath(view, 'data.owner.mid') ?? ''),
      name: (getPath(view, 'data.owner.name') as string) ?? '',
      avatar: (getPath(view, 'data.owner.face') as string) ?? '',
    },
    title: (getPath(view, 'data.title') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(view, 'data.pic') as string) ?? '',
    images: [],
  }
}

registerParser('bilibili', { urlParser: { parseShareUrl } })
```

- [ ] **Step 3: 通过后提交**

```bash
pnpm test test/parsers/bilibili.test.ts && git add src/parsers/bilibili.ts test/parsers/bilibili.test.ts && git commit -m "feat(parsers): implement bilibili"
```

---

### Task 2: 微博 weibo

**Files:** `src/parsers/weibo.ts` · `test/parsers/weibo.test.ts` · 对齐 `/code/parse-video/parser/weibo.go`

- [ ] **Step 1: 写测试**

```ts
// test/parsers/weibo.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoId, parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/weibo'

const COMPONENT_JSON = JSON.stringify({
  data: {
    Component_Play_Playinfo: {
      title: '<a>微博视频</a>',
      urls: { mp4_720p: '//video.weibo.com/v.mp4' },
      cover_image: '//cover.weibo.com/c.jpg',
      author: '博主',
      avatar: '//avatar.weibo.com/a.jpg',
    },
  },
})

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('/api/component'), body: COMPONENT_JSON, contentType: 'application/json' },
  ])
})

describe('weibo', () => {
  it('parseVideoId → 解析视频（去 HTML 标签）', async () => {
    const info = await parseVideoId('weibo', '5000:123')
    expect(info.title).toBe('微博视频') // cleanText 去掉 <a></a>
    expect(info.author.name).toBe('博主')
    expect(info.video_url).toBe('https://video.weibo.com/v.mp4')
    expect(info.cover_url).toBe('https://cover.weibo.com/c.jpg')
  })

  it('show?fid= → parseVideoId', async () => {
    const info = await parseVideoShareUrl('https://weibo.com/show?fid=5000:123')
    expect(info.title).toBe('微博视频')
  })
})
```

- [ ] **Step 2: 运行确认失败，写实现**

```ts
// src/parsers/weibo.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { postText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

// 硬编码 Cookie（对齐 Go weibo.go，用于提高视频清晰度）
const WEIBO_COOKIE =
  'login_sid_t=6b652c77c1a4bc50cb9d06b24923210d; cross_origin_proto=SSL; WBStorage=2ceabba76d81138d|undefined; SUB=_2AkMXuScYf8NxqwJRmf8RzmnhaoxwzwDEieKh5dbDJRMxHRl-yT9jqhALtRB6PDkJ9w8OaqJAbsgjdEWtIcilcZxHG7rw; SUBP=0033WrSXqPxfM72-Ws9jqgMF55529P9D9W5Qx3Mf.RCfFAKC3smW0px0'

/** 去 HTML 标签 */
function cleanText(s: string): string {
  return s.replace(/<[^>]*>/g, '').trim()
}

/** 从 pics 取最大图 URL */
function pickPicUrls(pics: any[]): ImgInfo[] {
  const out: ImgInfo[] = []
  for (const pic of pics) {
    const url =
      getPath(pic, 'large.url') ?? getPath(pic, 'original.url') ?? getPath(pic, 'bmiddle.url') ?? getPath(pic, 'url')
    if (url) out.push({ url: url as string, live_photo_url: '' })
  }
  return out
}

async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await postText(
    `https://h5.video.weibo.com/api/component?page=/show/${videoId}`,
    `data={"Component_Play_Playinfo":{"oid":"${videoId}"}}`,
    {
      contentType: 'application/x-www-form-urlencoded',
      ua: UA_MOBILE,
      extraHeaders: {
        Cookie: WEIBO_COOKIE,
        Referer: `https://h5.video.weibo.com/show/${videoId}`,
      },
    },
  )
  const data = getPath(JSON.parse(res.body), 'data.Component_Play_Playinfo')
  // urls 取第一个（码率最高）
  let videoUrl = ''
  const urls = getPath(data, 'urls') as Record<string, string> | undefined
  if (urls) {
    for (const v of Object.values(urls)) {
      if (v) {
        videoUrl = 'https:' + v
        break
      }
    }
  }
  return {
    author: {
      uid: '',
      name: (getPath(data, 'author') as string) ?? '',
      avatar: 'https:' + ((getPath(data, 'avatar') as string) ?? ''),
    },
    title: cleanText((getPath(data, 'title') as string) ?? ''),
    video_url: videoUrl,
    music_url: '',
    cover_url: 'https:' + ((getPath(data, 'cover_image') as string) ?? ''),
    images: [],
  }
}

async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const u = new URL(shareUrl)
  if (shareUrl.includes('show?fid=')) {
    const fid = u.searchParams.getAll('fid')[0]
    if (!fid) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
    return parseVideoId(fid)
  }
  if (shareUrl.includes('/tv/show/')) {
    return parseVideoId(u.pathname.replace('/tv/show/', ''))
  }
  // 图集场景走 mobile API（本批次聚焦视频；图集 fallback 留待完善，先返回视频解析路径）
  const parts = u.pathname.replace(/^\/|\/$/g, '').split('/')
  if (parts.length >= 2) return parseVideoId(parts[parts.length - 1]!)
  throw new ParseError('PARSE_FAILED', 'unsupported weibo url format')
}

registerParser('weibo', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
```

- [ ] **Step 3: 通过后提交**

```bash
pnpm test test/parsers/weibo.test.ts && git add src/parsers/weibo.ts test/parsers/weibo.test.ts && git commit -m "feat(parsers): implement weibo"
```

---

### Task 3: 西瓜 xigua

**Files:** `src/parsers/xigua.ts` · `test/parsers/xigua.test.ts` · 对齐 `/code/parse-video/parser/xigua.go`

- [ ] **Step 1: 写测试**

```ts
// test/parsers/xigua.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/xigua'

const XG_HTML = `
<script>window._ROUTER_DATA = {"loaderData":{"video_(id)/page":{"videoInfoRes":{"item_list":[{"desc":"西瓜视频","author":{"user_id":"u1","nickname":"西瓜作者","avatar_thumb":{"url_list":["https://avatar.jpg"]}},"video":{"play_addr":{"url_list":["https://v.mp4"]},"cover":{"url_list":["https://cover.jpg"]}}}]}}}}}</script>
`

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('v.ixigua.com/abc'), status: 302, location: 'https://www.ixigua.com/video/7000000000000' },
    { match: (u) => u.includes('m.ixigua.com'), body: XG_HTML, contentType: 'text/html' },
  ])
})

describe('xigua', () => {
  it('短链 → 解析', async () => {
    const info = await parseVideoShareUrl('https://v.ixigua.com/abc')
    expect(info.title).toBe('西瓜视频')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
  })
})
```

- [ ] **Step 2: 运行确认失败，写实现**

```ts
// src/parsers/xigua.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.88 Safari/537.36'
const COOKIE =
  'MONITOR_WEB_ID=7892c49b-296e-4499-8704-e47c1b150c18; ixigua-a-s=1; ttcid=af99669b6304453480454f150701d5c226; ttwid=1%7CcIsVF_3vqSIk4XErhPB0H2VaTxT0tdsTMRbMjrJOPN8%7C1624806049%7C08ce7dd6f7d20506a41ba0a331ef96a6505d96731e6ad9f6c8c709f53f227ab1'

async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const reqUrl = `https://m.ixigua.com/douyin/share/video/${videoId}?aweme_type=107&schema_type=1&utm_source=copy&utm_campaign=client_share&utm_medium=android&app=aweme`
  const res = await fetchText(reqUrl, { ua: UA, extraHeaders: { Cookie: COOKIE } })
  const m = res.body.match(/window\._ROUTER_DATA\s*=\s*([\s\S]*?)<\/script>/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const data = getPath(JSON.parse(m[1].trim()), 'loaderData.video_(id)/page.videoInfoRes.item_list.0')
  if (!data) throw new ParseError('PARSE_FAILED', 'get video info fail')
  return {
    author: {
      uid: (getPath(data, 'author.user_id') as string) ?? '',
      name: (getPath(data, 'author.nickname') as string) ?? '',
      avatar: (getPath(data, 'author.avatar_thumb.url_list.0') as string) ?? '',
    },
    title: (getPath(data, 'desc') as string) ?? '',
    video_url: (getPath(data, 'video.play_addr.url_list.0') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'video.cover.url_list.0') as string) ?? '',
    images: [],
  }
}

async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA })
  if (!r.location) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  const videoId = new URL(r.location).pathname.replace(/^\/|\/$/g, '').replace('video/', '')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  return parseVideoId(videoId)
}

registerParser('xigua', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
```

- [ ] **Step 3: 通过后提交**

```bash
pnpm test test/parsers/xigua.test.ts && git add src/parsers/xigua.ts test/parsers/xigua.test.ts && git commit -m "feat(parsers): implement xigua"
```

---

### Task 4: 皮皮虾 pipixia

**Files:** `src/parsers/pipixia.ts` · `test/parsers/pipixia.test.ts` · 对齐 `/code/parse-video/parser/pipixia.go`

- [ ] **Step 1: 写测试**

```ts
// test/parsers/pipixia.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/pipixia'

const JSON_BODY = JSON.stringify({
  data: {
    cell_comments: [
      {
        comment_info: {
          item: {
            author: { id: 'aid', name: '皮皮虾作者', avatar: { download_list: [{ url: 'https://avatar.jpg' }] } },
            content: '皮皮虾内容',
            cover: { url_list: [{ url: 'https://cover.jpg' }] },
            video: { video_high: { url_list: [{ url: 'https://v.mp4' }] } },
            note: { multi_image: [{ url_list: [{ url: 'https://img.jpg' }] }] },
            comments: [],
          },
        },
      },
    ],
  },
})

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('h5.pipix.com/abc'), status: 302, location: 'https://h5.pipix.com/item/123' },
    { match: (u) => u.includes('/cell_comment'), body: JSON_BODY, contentType: 'application/json' },
  ])
})

describe('pipixia', () => {
  it('短链 → 解析（图集+备用视频）', async () => {
    const info = await parseVideoShareUrl('https://h5.pipix.com/abc')
    expect(info.title).toBe('皮皮虾内容')
    expect(info.author.name).toBe('皮皮虾作者')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.images[0].url).toBe('https://img.jpg')
  })
})
```

- [ ] **Step 2: 运行确认失败，写实现**

```ts
// src/parsers/pipixia.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const reqUrl = `https://api.pipix.com/bds/cell/cell_comment/?offset=0&cell_type=1&api_version=1&cell_id=${videoId}&ac=wifi&channel=huawei_1319_64&aid=1319&app_name=super`
  const res = await fetchText(reqUrl, { ua: UA_MOBILE })
  const data = getPath(JSON.parse(res.body), 'data.cell_comments.0.comment_info.item')
  if (!data) throw new ParseError('PARSE_FAILED', 'get video info fail')
  const authorId = getPath(data, 'author.id') as string

  // 图集
  const imagesObjArr: any[] = (getPath(data, 'note.multi_image') as any[]) ?? []
  const images: ImgInfo[] = []
  for (const it of imagesObjArr) {
    const u = getPath(it, 'url_list.0.url') as string | undefined
    if (u) images.push({ url: u, live_photo_url: '' })
  }

  // 备用视频（可能有水印），comments 中找无水印
  let videoUrl = (getPath(data, 'video.video_high.url_list.0.url') as string) ?? ''
  for (const c of (getPath(data, 'comments') as any[]) ?? []) {
    const cv = getPath(c, 'item.video.video_high.url_list.0.url') as string | undefined
    if (getPath(c, 'item.author.id') === authorId && cv) {
      videoUrl = cv
      break
    }
  }

  return {
    author: {
      uid: '',
      name: (getPath(data, 'author.name') as string) ?? '',
      avatar: (getPath(data, 'author.avatar.download_list.0.url') as string) ?? '',
    },
    title: (getPath(data, 'content') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(data, 'cover.url_list.0.url') as string) ?? '',
    images,
  }
}

async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA_MOBILE })
  if (!r.location) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  const videoId = new URL(r.location).pathname.replace(/^\/|\/$/g, '').replace('item/', '')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  return parseVideoId(videoId)
}

registerParser('pipixia', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
```

- [ ] **Step 3: 通过后提交**

```bash
pnpm test test/parsers/pipixia.test.ts && git add src/parsers/pipixia.ts test/parsers/pipixia.test.ts && git commit -m "feat(parsers): implement pipixia"
```

---

### Task 5: 微视 weishi

**Files:** `src/parsers/weishi.ts` · `test/parsers/weishi.test.ts` · 对齐 `/code/parse-video/parser/weishi.go`

- [ ] **Step 1: 写测试**

```ts
// test/parsers/weishi.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/weishi'

const BODY = JSON.stringify({ ret: 0, data: { feeds: [{ poster: { nick: '微视作者', avatar: 'https://avatar.jpg' }, feed_desc_withat: '微视描述', video_url: 'https://v.mp4', images: [{ url: 'https://cover.jpg' }] }] } })

beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('WSH5GetPlayPage'), body: BODY, contentType: 'application/json' }])
})

describe('weishi', () => {
  it('?id= → 解析', async () => {
    const info = await parseVideoShareUrl('https://isee.weishi.qq.com/app/?id=feed123')
    expect(info.title).toBe('微视描述')
    expect(info.author.name).toBe('微视作者')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
  })
})
```

- [ ] **Step 2: 运行确认失败，写实现**

```ts
// src/parsers/weishi.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://h5.weishi.qq.com/webapp/json/weishi/WSH5GetPlayPage?feedid=${videoId}`, {
    ua: UA_MOBILE,
  })
  const root: any = JSON.parse(res.body)
  if (Number(getPath(root, 'ret')) !== 0) throw new ParseError('PARSE_FAILED', (getPath(root, 'msg') as string) ?? 'err')
  const errMsg = getPath(root, 'data.errmsg') as string | undefined
  if (errMsg) throw new ParseError('PARSE_FAILED', errMsg)
  const data = getPath(root, 'data.feeds.0')
  if (!data) throw new ParseError('PARSE_FAILED', 'no feed')
  return {
    author: {
      uid: '',
      name: (getPath(data, 'poster.nick') as string) ?? '',
      avatar: (getPath(data, 'poster.avatar') as string) ?? '',
    },
    title: (getPath(data, 'feed_desc_withat') as string) ?? '',
    video_url: (getPath(data, 'video_url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'images.0.url') as string) ?? '',
    images: [],
  }
}

async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const id = new URL(shareUrl).searchParams.get('id')
  if (!id) throw new ParseError('PARSE_FAILED', 'parse video_id from share url fail')
  return parseVideoId(id)
}

registerParser('weishi', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
```

- [ ] **Step 3: 通过后提交**

```bash
pnpm test test/parsers/weishi.test.ts && git add src/parsers/weishi.ts test/parsers/weishi.test.ts && git commit -m "feat(parsers): implement weishi"
```

---

### Task 6: 火山 huoshan

**Files:** `src/parsers/huoshan.ts` · `test/parsers/huoshan.test.ts` · 对齐 `/code/parse-video/parser/huoshan.go`

- [ ] **Step 1: 写测试**

```ts
// test/parsers/huoshan.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/huoshan'

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('share.huoshan.com/abc'), status: 302, location: 'https://share.huoshan.com/page?item_id=7000' },
    { match: (u) => u.includes('/api/item/info'), body: JSON.stringify({ data: { item_info: { url: 'https://v.mp4', cover: 'https://cover.jpg' } } }), contentType: 'application/json' },
  ])
})

describe('huoshan', () => {
  it('短链 → 解析', async () => {
    const info = await parseVideoShareUrl('https://share.huoshan.com/abc')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
  })
})
```

- [ ] **Step 2: 运行确认失败，写实现**

```ts
// src/parsers/huoshan.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://share.huoshan.com/api/item/info?item_id=${videoId}`, { ua: UA_MOBILE })
  const data = getPath(JSON.parse(res.body), 'data.item_info')
  if (!data) throw new ParseError('PARSE_FAILED', 'get video info fail')
  return {
    author: { uid: '', name: '', avatar: '' },
    title: '',
    video_url: (getPath(data, 'url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'cover') as string) ?? '',
    images: [],
  }
}

async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA_MOBILE })
  if (!r.location) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  const videoId = new URL(r.location).searchParams.get('item_id')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  return parseVideoId(videoId)
}

registerParser('huoshan', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
```

- [ ] **Step 3: 通过后提交**

```bash
pnpm test test/parsers/huoshan.test.ts && git add src/parsers/huoshan.ts test/parsers/huoshan.test.ts && git commit -m "feat(parsers): implement huoshan"
```

---

### Task 7: 最右 zuiyou

**Files:** `src/parsers/zuiyou.ts` · `test/parsers/zuiyou.test.ts` · 对齐 `/code/parse-video/parser/zuiyou.go`

- [ ] **Step 1: 写测试**

```ts
// test/parsers/zuiyou.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/zuiyou'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('post/detail_h5'),
      body: JSON.stringify({
        data: {
          post: {
            content: '最右内容',
            imgs: [{ id: 'vidkey' }],
            videos: { vidkey: { url: 'https://v.mp4', cover_urls: ['https://cover.jpg'] } },
            member: { name: '最右用户', avatar_urls: { origin: { urls: ['https://avatar.jpg'] } } },
          },
        },
      }),
      contentType: 'application/json',
    },
  ])
})

describe('zuiyou', () => {
  it('?pid= → POST 解析', async () => {
    const info = await parseVideoShareUrl('https://share.xiaochuankeji.cn/planck/share/post?pid=12345')
    expect(info.title).toBe('最右内容')
    expect(info.author.name).toBe('最右用户')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
  })
})
```

- [ ] **Step 2: 运行确认失败，写实现**

```ts
// src/parsers/zuiyou.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { postText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const pid = new URL(shareUrl).searchParams.getAll('pid')[0]
  if (!pid) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
  const res = await postText(
    'https://share.xiaochuankeji.cn/planck/share/post/detail_h5',
    { h_av: '5.2.13.011', pid: Number(pid) },
    { ua: UA_MOBILE },
  )
  const data = getPath(JSON.parse(res.body), 'data.post')
  if (!data) throw new ParseError('PARSE_FAILED', 'get post fail')
  const videoKey = (getPath(data, 'imgs.0.id') as string) ?? ''
  return {
    author: {
      uid: '',
      name: (getPath(data, 'member.name') as string) ?? '',
      avatar: (getPath(data, 'member.avatar_urls.origin.urls.0') as string) ?? '',
    },
    title: (getPath(data, 'content') as string) ?? '',
    video_url: (getPath(data, `videos.${videoKey}.url`) as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, `videos.${videoKey}.cover_urls.0`) as string) ?? '',
    images: [],
  }
}

registerParser('zuiyou', { urlParser: { parseShareUrl } })
```

- [ ] **Step 3: 通过后提交**

```bash
pnpm test test/parsers/zuiyou.test.ts && git add src/parsers/zuiyou.ts test/parsers/zuiyou.test.ts && git commit -m "feat(parsers): implement zuiyou"
```

---

### Task 8: 接入 app + 全量回归

- [ ] **Step 1: 在 `src/server/app.ts` 追加副作用 import**

```ts
import '../parsers/bilibili'
import '../parsers/weibo'
import '../parsers/xigua'
import '../parsers/pipixia'
import '../parsers/weishi'
import '../parsers/huoshan'
import '../parsers/zuiyou'
```

- [ ] **Step 2: 全量测试**

```bash
pnpm test
pnpm typecheck
```

Expected: 全绿。

- [ ] **Step 3: 提交**

```bash
git add src/server/app.ts
git commit -m "feat(server): wire up batch2 parsers"
```

---

✅ **07 完成标志**：7 个主流平台实现并注册，单测全绿。累计 10 平台可用。
