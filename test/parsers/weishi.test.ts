// test/parsers/weishi.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/weishi' // 副作用注册

const BODY = JSON.stringify({
  ret: 0,
  data: {
    feeds: [
      {
        poster: { nick: '微视作者', avatar: 'https://avatar.jpg' },
        feed_desc_withat: '微视描述',
        video_url: 'https://v.mp4',
        images: [{ url: 'https://cover.jpg' }],
      },
    ],
  },
})

beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('WSH5GetPlayPage'), body: BODY, contentType: 'application/json' }])
})

describe('weishi parseShareUrl', () => {
  it('?id= → GET WSH5GetPlayPage → 解析', async () => {
    const info = await parseVideoShareUrl('https://isee.weishi.qq.com/app/?id=feed123')
    expect(info.title).toBe('微视描述')
    expect(info.author.name).toBe('微视作者')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    expect(info.video_url).toBe('https://v.mp4')
    // cover 取 images.0.url
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.images).toEqual([])
  })

  it('ret != 0 时抛错', async () => {
    mockFetch([
      { match: (u) => u.includes('WSH5GetPlayPage'), body: JSON.stringify({ ret: -1, msg: 'fail' }), contentType: 'application/json' },
    ])
    await expect(parseVideoShareUrl('https://isee.weishi.qq.com/app/?id=bad')).rejects.toThrow('fail')
  })

  it('errmsg 非空时抛错', async () => {
    mockFetch([
      { match: (u) => u.includes('WSH5GetPlayPage'), body: JSON.stringify({ ret: 0, data: { errmsg: '视频不存在' } }), contentType: 'application/json' },
    ])
    await expect(parseVideoShareUrl('https://isee.weishi.qq.com/app/?id=gone')).rejects.toThrow('视频不存在')
  })
})
