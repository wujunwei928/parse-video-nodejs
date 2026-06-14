// test/parsers/zuiyou.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/zuiyou' // 副作用注册

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('post/detail_h5'),
      body: JSON.stringify({
        data: {
          post: {
            content: '最右内容',
            // imgs.0.id 作为 videoKey
            imgs: [{ id: 'vidkey' }],
            // videos.{key}.url / cover_urls
            videos: {
              vidkey: { url: 'https://v.mp4', cover_urls: ['https://cover.jpg'] },
            },
            member: {
              name: '最右用户',
              avatar_urls: { origin: { urls: ['https://avatar.jpg'] } },
            },
          },
        },
      }),
      contentType: 'application/json',
    },
  ])
})

describe('zuiyou parseShareUrl', () => {
  it('?pid= → POST JSON {h_av, pid:Number(pid)} → 解析', async () => {
    const info = await parseVideoShareUrl('https://share.xiaochuankeji.cn/planck/share/post?pid=12345')
    expect(info.title).toBe('最右内容')
    expect(info.author.name).toBe('最右用户')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    // imgs.0.id 作 videoKey → videos.{key}.url
    expect(info.video_url).toBe('https://v.mp4')
    // cover 取 videos.{key}.cover_urls.0
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.images).toEqual([])
  })
})
