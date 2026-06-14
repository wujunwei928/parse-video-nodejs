// test/parsers/qqvideo.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/qqvideo'

// JSONP 响应：QZOutputJson= 前缀 + ; 尾
const BODY = `QZOutputJson={"em":0,"vl":{"vi":[{"vid":"v123","fn":"v123.mp4","fvkey":"key123","ul":{"ui":[{"url":"https://cdn.qq.com/"}]}}]}};`

beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('getinfo'), body: BODY, contentType: 'application/json' }])
})
describe('qqvideo', () => {
  it('page 链接 → 解析（去 JSONP 包装）', async () => {
    const info = await parseVideoShareUrl('https://v.qq.com/x/page/v123.html')
    expect(info.video_url).toBe('https://cdn.qq.com/v123.mp4?vkey=key123')
    expect(info.title).toBe('') // vi.ti 未在 fixture 给出
  })
})
