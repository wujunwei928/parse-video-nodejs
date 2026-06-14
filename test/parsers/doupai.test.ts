// test/parsers/doupai.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/doupai'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('topic/'),
      body: JSON.stringify({ data: { name: '逗拍标题', videoUrl: 'https://v.mp4', imageUrl: 'https://cover.jpg', userId: { id: 'u1', name: '逗拍作者', avatar: 'https://avatar.jpg' } } }),
      contentType: 'application/json',
    },
  ])
})
describe('doupai', () => {
  it('?id= 解析', async () => {
    const info = await parseVideoShareUrl('https://doupai.cc/topic/?id=123')
    expect(info.title).toBe('逗拍标题')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.author.name).toBe('逗拍作者')
  })
})
