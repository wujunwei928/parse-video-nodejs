// test/parsers/huya.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/huya'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('getMomentContent'),
      body: JSON.stringify({
        data: {
          moment: {
            videoInfo: {
              videoTitle: '虎牙视频',
              definitions: [{ url: 'https://v.mp4' }],
              videoCover: 'https://cover.jpg',
              uid: 'u1',
              actorAvatarUrl: 'https://avatar.jpg',
              actorNick: '虎牙主播',
            },
          },
        },
      }),
      contentType: 'application/json',
    },
  ])
})
describe('huya', () => {
  it('/数字.html 解析', async () => {
    const info = await parseVideoShareUrl('https://v.huya.com/page/12345.html')
    expect(info.title).toBe('虎牙视频')
    expect(info.author.name).toBe('虎牙主播')
    expect(info.video_url).toBe('https://v.mp4')
  })
})
