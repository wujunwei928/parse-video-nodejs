// test/parsers/quanmin.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/quanmin'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('/immerse'),
      body: JSON.stringify({
        errno: 0,
        data: {
          author: { id: 'aid', name: '度小视作者', icon: 'https://avatar.jpg' },
          meta: { video_info: { clarityUrl: { 1: { url: 'https://v.mp4' } } }, image: 'https://cover.jpg', title: '度小视标题' },
        },
      }),
      contentType: 'application/json',
    },
  ])
})
describe('quanmin', () => {
  it('?vid= 解析', async () => {
    const info = await parseVideoShareUrl('https://xspshare.baidu.com/?vid=v123')
    expect(info.title).toBe('度小视标题')
    expect(info.author.name).toBe('度小视作者')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
  })
})
