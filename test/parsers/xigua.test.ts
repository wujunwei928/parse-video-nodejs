// test/parsers/xigua.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/xigua' // 副作用注册

// 西瓜视频 m.ixigua.com 页面 HTML —— 用 JSON.stringify 构造内嵌 JSON
const XG_HTML =
  '<script>window._ROUTER_DATA = ' +
  JSON.stringify({
    loaderData: {
      'video_(id)/page': {
        videoInfoRes: {
          item_list: [
            {
              desc: '西瓜视频',
              author: {
                user_id: 'u1',
                nickname: '西瓜作者',
                avatar_thumb: { url_list: ['https://avatar.jpg'] },
              },
              video: {
                play_addr: { url_list: ['https://v.mp4'] },
                cover: { url_list: ['https://cover.jpg'] },
              },
            },
          ],
        },
      },
    },
  }) +
  '</script>'

beforeEach(() => {
  mockFetch([
    // 短链 → 重定向到 ixigua.com 视频页
    { match: (u) => u.includes('v.ixigua.com/abc'), status: 302, location: 'https://www.ixigua.com/video/7000000000000' },
    // m.ixigua.com：返回含 _ROUTER_DATA 的 HTML
    { match: (u) => u.includes('m.ixigua.com'), body: XG_HTML, contentType: 'text/html' },
  ])
})

describe('xigua parseShareUrl', () => {
  it('短链 → 重定向取 location → 去 video/ 得 videoId → 解析', async () => {
    const info = await parseVideoShareUrl('https://v.ixigua.com/abc')
    expect(info.title).toBe('西瓜视频')
    expect(info.author.name).toBe('西瓜作者')
    expect(info.author.uid).toBe('u1')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.images).toEqual([])
  })
})
