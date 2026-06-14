// test/parsers/pipigaoxiao.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/pipigaoxiao'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('fetch_content'),
      body: JSON.stringify({ data: { post: { content: '皮皮搞笑内容', imgs: [{ id: 'img1' }], videos: { img1: { url: 'https://v.mp4' } } } } }),
      contentType: 'application/json',
    },
  ])
})
describe('pipigaoxiao', () => {
  it('解析', async () => {
    const info = await parseVideoShareUrl('https://h5.pipigx.com/pp/post/456')
    expect(info.title).toBe('皮皮搞笑内容')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://file.ippzone.com/img/view/id/img1')
  })
})
