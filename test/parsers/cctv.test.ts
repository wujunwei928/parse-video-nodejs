// test/parsers/cctv.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/cctv'

const PAGE_HTML = `<script>var guid = "GUID123";</script>`
const API_JSON = JSON.stringify({ status: '001', hls_url: 'https://v.m3u8', title: '央视网视频', image: 'https://cover.jpg', play_channel: 'CCTV-1' })

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('tv.cctv.com') && !u.includes('getHttpVideoInfo'), body: PAGE_HTML, contentType: 'text/html' },
    { match: (u) => u.includes('getHttpVideoInfo'), body: API_JSON, contentType: 'application/json' },
  ])
})
describe('cctv', () => {
  it('页面提 GUID → API 解析', async () => {
    const info = await parseVideoShareUrl('https://tv.cctv.com/2024/01/01/VIDE123.shtml')
    expect(info.title).toBe('央视网视频')
    expect(info.video_url).toBe('https://v.m3u8')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.author.name).toBe('CCTV-1')
  })
})
