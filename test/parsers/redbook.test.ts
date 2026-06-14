// test/parsers/redbook.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/redbook'

// 小红书视频页 HTML —— 用 JSON.stringify 构造避免括号配平错误
const RB_VIDEO_HTML =
  '<script>window.__INITIAL_STATE__ = ' +
  JSON.stringify({
    note: {
      currentNoteId: 'note-1',
      noteDetailMap: {
        'note-1': {
          note: {
            title: '小红书视频',
            user: { userId: 'u1', nickname: '小红书博主', avatar: 'https://avatar.jpg' },
            video: { media: { stream: { h264: [{ masterUrl: 'https://video.mp4' }] } } },
            imageList: [{ urlDefault: 'https://cover.jpg' }],
          },
        },
      },
    },
  }) +
  '</script>'

// 小红书图集页 HTML（含 livePhoto）
const RB_ALBUM_HTML =
  '<script>window.__INITIAL_STATE__ = ' +
  JSON.stringify({
    note: {
      currentNoteId: 'note-2',
      noteDetailMap: {
        'note-2': {
          note: {
            title: '小红书图集',
            user: { userId: 'u2', nickname: '图集作者', avatar: 'https://avatar2.jpg' },
            imageList: [
              {
                urlDefault: 'https://ci.xiaohongshu.com/notes_pre_post/abc!hw',
                livePhoto: true,
                stream: { h264: [{ masterUrl: 'https://livephoto.mp4' }] },
              },
            ],
          },
        },
      },
    },
  }) +
  '</script>'

beforeEach(() => {
  mockFetch([
    { match: (u) => u.includes('/video-note'), body: RB_VIDEO_HTML, contentType: 'text/html' },
    { match: (u) => u.includes('/album-note'), body: RB_ALBUM_HTML, contentType: 'text/html' },
  ])
})

describe('redbook parseShareUrl', () => {
  it('解析视频', async () => {
    const info = await parseVideoShareUrl('https://www.xiaohongshu.com/video-note/xxx')
    expect(info.title).toBe('小红书视频')
    expect(info.author.name).toBe('小红书博主')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    expect(info.video_url).toBe('https://video.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    // 有 video_url 时不处理图集
    expect(info.images).toEqual([])
  })

  it('解析图集（含 livePhoto）', async () => {
    const info = await parseVideoShareUrl('https://www.xiaohongshu.com/album-note/yyy')
    expect(info.title).toBe('小红书图集')
    expect(info.video_url).toBe('')
    // abc!hw → 取 abc，拼 notes_pre_post（原 URL 已含 notes_pre_post，保持新 URL）
    expect(info.images[0]!.url).toBe('https://ci.xiaohongshu.com/notes_pre_post/abc?imageView2/format/jpg')
    expect(info.images[0]!.live_photo_url).toBe('https://livephoto.mp4')
  })
})
