// test/parsers/huoshan.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/huoshan' // 副作用注册

beforeEach(() => {
  mockFetch([
    // 短链 → 重定向到 share.huoshan.com/page?item_id=...
    { match: (u) => u.includes('share.huoshan.com/abc'), status: 302, location: 'https://share.huoshan.com/page?item_id=7000' },
    // item/info API
    {
      match: (u) => u.includes('/api/item/info'),
      body: JSON.stringify({ data: { item_info: { url: 'https://v.mp4', cover: 'https://cover.jpg' } } }),
      contentType: 'application/json',
    },
  ])
})

describe('huoshan parseShareUrl', () => {
  it('短链 → 重定向取 item_id → 解析', async () => {
    const info = await parseVideoShareUrl('https://share.huoshan.com/abc')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    // 火山 Go 实现只返回 url/cover，author/title 留空
    expect(info.title).toBe('')
    expect(info.author.name).toBe('')
    expect(info.images).toEqual([])
  })
})
