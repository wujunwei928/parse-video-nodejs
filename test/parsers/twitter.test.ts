// test/parsers/twitter.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/twitter'

const BODY = JSON.stringify({
  text: '推文内容',
  user: { name: 'Twitter User', screen_name: 'user', profile_image_url_https: 'https://avatar.jpg', id_str: '100' },
  mediaDetails: [
    {
      type: 'video',
      media_url_https: 'https://cover.jpg',
      video_info: {
        variants: [
          { content_type: 'video/mp4', bitrate: 832000, url: 'https://v.mp4?tag=1' },
          { content_type: 'video/mp4', bitrate: 2160000, url: 'https://v2.mp4?tag=1' },
        ],
      },
    },
  ],
})

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('t.co/abc'), status: 302, location: 'https://x.com/user/status/1234567890' },
    { match: (u) => u.includes('syndication.twimg.com'), body: BODY, contentType: 'application/json' },
  ])
})
describe('twitter', () => {
  it('t.co 短链 → 取最高码率 mp4', async () => {
    const info = await parseVideoShareUrl('https://t.co/abc')
    expect(info.title).toBe('推文内容')
    expect(info.video_url).toBe('https://v2.mp4?tag=1')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.author.name).toBe('Twitter User')
  })
})
