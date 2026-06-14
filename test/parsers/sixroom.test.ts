// test/parsers/sixroom.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/sixroom'

beforeEach(() => {
  mockFetch([
    {
      match: (u) => u.includes('watchVideo'),
      body: JSON.stringify({ content: { title: '六间房标题', playurl: 'https://v.mp4', picurl: 'https://cover.jpg', alias: '六间房主播', picuser: 'https://avatar.jpg' } }),
      contentType: 'application/json',
    },
  ])
})
describe('sixroom', () => {
  it('/v/{id} 解析', async () => {
    const info = await parseVideoShareUrl('https://6.cn/v/abc123')
    expect(info.title).toBe('六间房标题')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.author.name).toBe('六间房主播')
  })
})
