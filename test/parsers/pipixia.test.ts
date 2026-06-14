// test/parsers/pipixia.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/pipixia' // 副作用注册

const JSON_BODY = JSON.stringify({
  data: {
    cell_comments: [
      {
        comment_info: {
          item: {
            author: {
              id: 'aid',
              name: '皮皮虾作者',
              avatar: { download_list: [{ url: 'https://avatar.jpg' }] },
            },
            content: '皮皮虾内容',
            cover: { url_list: [{ url: 'https://cover.jpg' }] },
            // 备用视频（可能有水印）
            video: { video_high: { url_list: [{ url: 'https://v-with-mark.mp4' }] } },
            // 图集
            note: { multi_image: [{ url_list: [{ url: 'https://img.jpg' }] }] },
            // comments 中含同 author 的无水印视频（优先取这个）
            comments: [
              {
                item: {
                  author: { id: 'aid' },
                  video: { video_high: { url_list: [{ url: 'https://v.mp4' }] } },
                },
              },
            ],
          },
        },
      },
    ],
  },
})

beforeEach(() => {
  mockFetch([
    // 短链 → 重定向到 h5.pipix.com/item/{id}
    { match: (u) => u.includes('h5.pipix.com/abc'), status: 302, location: 'https://h5.pipix.com/item/123' },
    // cell_comment API
    { match: (u) => u.includes('/cell_comment'), body: JSON_BODY, contentType: 'application/json' },
  ])
})

describe('pipixia parseShareUrl', () => {
  it('短链 → 解析（图集 + comments 中取同 author 无水印视频）', async () => {
    const info = await parseVideoShareUrl('https://h5.pipix.com/abc')
    expect(info.title).toBe('皮皮虾内容')
    expect(info.author.name).toBe('皮皮虾作者')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    // comments 中同 author 的无水印视频优先于 video.video_high
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    // 图集
    expect(info.images).toHaveLength(1)
    expect(info.images[0]!.url).toBe('https://img.jpg')
  })
})
