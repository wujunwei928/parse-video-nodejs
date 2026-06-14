// test/parsers/kuaishou.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/kuaishou'

// 快手页面 HTML（含 INIT_STATE）—— 用 JSON.stringify 构造避免括号配平错误
const KS_HTML =
  '<script>window.INIT_STATE = ' +
  JSON.stringify({
    pageKey: {
      result: 1,
      photo: {
        headUrl: 'https://avatar.jpg',
        userName: '快手作者',
        caption: '快手标题',
        mainMvUrls: [{ url: 'https://v.kuaishou.com/mv.mp4' }],
        coverUrls: [{ url: 'https://cover.jpg' }],
        ext_params: {
          atlas: {
            cdn: ['atlas-cdn.kscampus.com'],
            list: ['img1.jpg', 'img2.jpg'],
          },
        },
      },
    },
  }) +
  '</script>'

beforeEach(() => {
  mockFetch([
    // 初始短链（v.kuaishou.com 但非 /short-video/、非 fw/photo）→ 302 到 /short-video/
    {
      match: (u) => u.includes('v.kuaishou.com/') && !u.includes('/short-video/') && !u.includes('fw/photo'),
      status: 302,
      location: 'https://www.kuaishou.com/short-video/abc',
    },
    // /short-video/abc → 302 到 /fw/photo/（predicate 判定 /fw/photo 不匹配，停止跟随）
    {
      match: (u) => u.includes('/short-video/abc'),
      status: 302,
      location: 'https://www.kuaishou.com/fw/photo/def',
    },
    // 最终页返回 HTML
    {
      match: (u) => u.includes('fw/photo/def'),
      body: KS_HTML,
      contentType: 'text/html',
    },
  ])
})

describe('kuaishou parseShareUrl', () => {
  it('跟随自定义重定向策略后解析', async () => {
    const info = await parseVideoShareUrl('https://v.kuaishou.com/xyz')
    expect(info.title).toBe('快手标题')
    expect(info.author.name).toBe('快手作者')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    expect(info.video_url).toBe('https://v.kuaishou.com/mv.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.images.map((i) => i.url)).toEqual([
      'https://atlas-cdn.kscampus.com/img1.jpg',
      'https://atlas-cdn.kscampus.com/img2.jpg',
    ])
  })
})
