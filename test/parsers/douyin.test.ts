// test/parsers/douyin.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/douyin' // 副作用注册

// 抖音视频页 HTML（含 canonical + _ROUTER_DATA）
// _ROUTER_DATA 末尾括号配平：cover} video} item} ] videoInfoRes} video_(id)/page} loaderData} root}
const DOUYIN_VIDEO_HTML =
  '<link rel="canonical" href="https://www.iesdouyin.com/share/video/7000000000000000000" />' +
  '<script>window._ROUTER_DATA = ' +
  JSON.stringify({
    loaderData: {
      'video_(id)/page': {
        videoInfoRes: {
          item_list: [
            {
              desc: '视频标题',
              author: {
                sec_uid: 'uid-1',
                nickname: '作者名',
                avatar_thumb: { url_list: ['https://avatar.jpg'] },
              },
              video: {
                play_addr: { url_list: ['https://v.douyin.com/playwm'], uri: 'https://music.mp3' },
                cover: { url_list: ['https://cover.jpg'] },
              },
            },
          ],
        },
      },
    },
  }) +
  '</script>'

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('v.douyin.com/abc'), status: 302, location: 'https://www.iesdouyin.com/share/video/7000000000000000000' },
    { match: (u) => u.includes('iesdouyin.com/share/video'), body: DOUYIN_VIDEO_HTML, contentType: 'text/html' },
    // playwm→play 后的 URL 取 302 真实地址
    { match: (u) => u.includes('playwm') || u.includes('/play'), status: 302, location: 'https://realvideo.douyincdn.com/v.mp4' },
  ])
})

describe('douyin parseShareUrl', () => {
  it('App 短链 → 解析视频', async () => {
    const info = await parseVideoShareUrl('https://v.douyin.com/abc')
    expect(info.title).toBe('视频标题')
    expect(info.author.name).toBe('作者名')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    expect(info.cover_url).toBe('https://cover.jpg')
    // playwm→play + 取 302 真实地址
    expect(info.video_url).toBe('https://realvideo.douyincdn.com/v.mp4')
    // 视频场景 music 置空（对齐 Go）
    expect(info.music_url).toBe('')
    expect(info.images).toEqual([])
  })

  it('PC 链接 → 解析视频', async () => {
    const info = await parseVideoShareUrl('https://www.iesdouyin.com/share/video/7000000000000000000')
    expect(info.title).toBe('视频标题')
    expect(info.video_url).toBe('https://realvideo.douyincdn.com/v.mp4')
  })
})

// 抖音图集页（canonical 含 /note/ → isNote 走 slidesinfo API）
const DOUYIN_NOTE_HTML =
  '<link rel="canonical" href="https://www.iesdouyin.com/share/note/7111111111111111111" />' +
  '<script>window._ROUTER_DATA = {}</script>'

const DOUYIN_SLIDESINFO_JSON = JSON.stringify({
  aweme_details: [
    {
      desc: '图集标题',
      author: {
        sec_uid: 'note-uid',
        nickname: '图集作者',
        avatar_thumb: { url_list: ['https://note-avatar.jpg'] },
      },
      images: [
        { url_list: ['https://note-img1.jpg'], video: { play_addr: { url_list: ['https://livephoto1.mp4'] } } },
        { url_list: ['https://note-img2.jpg'], video: { play_addr: { url_list: ['https://livephoto2.mp4'] } } },
      ],
      video: { play_addr: { uri: 'https://note-music.mp3' }, cover: { url_list: ['https://note-cover.jpg'] } },
    },
  ],
})

describe('douyin parseShareUrl 图集分支', () => {
  beforeEach(() => {
    mockFetch([
      { match: (u) => u.includes('v.douyin.com/note'), status: 302, location: 'https://www.iesdouyin.com/share/video/7111111111111111111' },
      { match: (u) => u.includes('iesdouyin.com/share/video/7111'), body: DOUYIN_NOTE_HTML, contentType: 'text/html' },
      { match: (u) => u.includes('slidesinfo'), body: DOUYIN_SLIDESINFO_JSON, contentType: 'application/json' },
    ])
  })

  it('isNote → 解析图集，保留 music、置空 video_url', async () => {
    const info = await parseVideoShareUrl('https://v.douyin.com/note-abc')
    expect(info.title).toBe('图集标题')
    expect(info.author.name).toBe('图集作者')
    expect(info.author.avatar).toBe('https://note-avatar.jpg')
    expect(info.cover_url).toBe('https://note-cover.jpg')
    // 图集：video_url 置空（对齐 Go douyin.go:121-122）
    expect(info.video_url).toBe('')
    // 图集保留 music（play_addr.uri，对齐 Go douyin.go:116-125）
    expect(info.music_url).toBe('https://note-music.mp3')
    // 图集遍历 + live_photo_url（对齐 Go douyin.go:91-103）
    expect(info.images).toHaveLength(2)
    expect(info.images[0]!.url).toBe('https://note-img1.jpg')
    expect(info.images[0]!.live_photo_url).toBe('https://livephoto1.mp4')
    expect(info.images[1]!.live_photo_url).toBe('https://livephoto2.mp4')
  })
})
