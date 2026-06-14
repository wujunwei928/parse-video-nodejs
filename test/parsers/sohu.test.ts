// test/parsers/sohu.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/sohu'

// base64('us/111/222.shtml') = 'dXMvMTExLzIyMi5zaHRtbA=='
const B64 = 'dXMvMTExLzIyMi5zaHRtbA=='
beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('/v4/video/info'),
      body: JSON.stringify({ status: 200, data: { url_high_mp4: 'https://v.mp4', video_name: '搜狐视频', originalCutCover: 'https://cover.jpg', user: { user_id: 'u1', nickname: '搜狐作者', small_pic: 'https://avatar.jpg' } } }),
      contentType: 'application/json',
    },
  ])
})
describe('sohu', () => {
  it('base64 路径解码后取 vid', async () => {
    const info = await parseVideoShareUrl(`https://tv.sohu.com/v/${B64}.html`)
    expect(info.title).toBe('搜狐视频')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.author.name).toBe('搜狐作者')
  })
})
