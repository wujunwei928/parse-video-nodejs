// test/parsers/lishipin.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/lishipin'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('videoStatus.jsp'),
      body: JSON.stringify({
        // 真实 API：srcUrl 内含独立的 systemTime 片段（如 short/{time}/cont-123-{time}），
        // ReplaceAll(systemTime, 'cont-123') 把所有出现处替换。此处构造仅含 1 处的简洁样例。
        videoInfo: { videos: { srcUrl: 'https://v.pearvideo.com/path/1520000000000.mp4' }, video_image: 'https://cover.jpg' },
        systemTime: '1520000000000',
      }),
      contentType: 'application/json',
    },
  ])
})
describe('lishipin', () => {
  it('时间戳替换得真实地址', async () => {
    const info = await parseVideoShareUrl('https://www.pearvideo.com/detail_123')
    expect(info.video_url).toBe('https://v.pearvideo.com/path/cont-123.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
  })
})
