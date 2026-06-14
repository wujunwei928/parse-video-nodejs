// test/parsers/bilibili.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/bilibili' // 副作用注册

const VIEW_JSON = JSON.stringify({
  code: 0,
  data: {
    title: 'B站视频',
    pic: 'https://cover.jpg',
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
    // b23.tv 短链 → 重定向到 bilibili.com 视频页
    { match: (u) => u.includes('b23.tv/abc'), status: 302, location: 'https://www.bilibili.com/video/BV1xxx' },
    // view API：取 cid 与标题/作者/封面
    { match: (u) => u.includes('/view?'), body: VIEW_JSON, contentType: 'application/json' },
    // playurl API：取 durl
    { match: (u) => u.includes('/playurl'), body: PLAY_JSON, contentType: 'application/json' },
  ])
})

describe('bilibili parseShareUrl', () => {
  it('b23.tv 短链 → 递归取 BVID → 解析视频', async () => {
    const info = await parseVideoShareUrl('https://b23.tv/abc')
    expect(info.title).toBe('B站视频')
    expect(info.author.name).toBe('UP主')
    // mid 数字 → 字符串化
    expect(info.author.uid).toBe('12345')
    expect(info.author.avatar).toBe('https://face.jpg')
    expect(info.video_url).toBe('https://video.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.images).toEqual([])
  })
})
