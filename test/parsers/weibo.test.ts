// test/parsers/weibo.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoId, parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/weibo' // 副作用注册

const COMPONENT_JSON = JSON.stringify({
  data: {
    Component_Play_Playinfo: {
      title: '<a>微博视频</a>', // cleanText 需去掉 <a></a>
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
  it('parseVideoId → POST 解析视频（cleanText 去 HTML 标签、urls 取第一个）', async () => {
    const info = await parseVideoId('weibo', '5000:123')
    expect(info.title).toBe('微博视频')
    expect(info.author.name).toBe('博主')
    expect(info.author.avatar).toBe('https://avatar.weibo.com/a.jpg')
    // urls 第一个值 + 补 https:
    expect(info.video_url).toBe('https://video.weibo.com/v.mp4')
    expect(info.cover_url).toBe('https://cover.weibo.com/c.jpg')
    expect(info.images).toEqual([])
  })

  it('show?fid= → parseShareUrl → parseVideoId', async () => {
    const info = await parseVideoShareUrl('https://weibo.com/show?fid=5000:123')
    expect(info.title).toBe('微博视频')
    expect(info.video_url).toBe('https://video.weibo.com/v.mp4')
  })
})
