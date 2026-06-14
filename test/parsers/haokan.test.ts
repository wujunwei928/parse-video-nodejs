// test/parsers/haokan.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/haokan'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('haokan.baidu.com/v'),
      body: JSON.stringify({ errno: 0, data: { apiData: { curVideoMeta: { title: '好看标题', playurl: 'https://v.mp4', poster: 'https://cover.jpg', mth: { mthid: 'u1', author_name: '好看作者', author_photo: 'https://avatar.jpg' } } } } }),
      contentType: 'application/json',
    },
  ])
})
describe('haokan', () => {
  it('?vid= 解析', async () => {
    const info = await parseVideoShareUrl('https://haokan.baidu.com/v?vid=v123')
    expect(info.title).toBe('好看标题')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.author.name).toBe('好看作者')
  })
})
