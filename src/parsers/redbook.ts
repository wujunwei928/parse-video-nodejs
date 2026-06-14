// src/parsers/redbook.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_REDBOOK } from '../core/user-agent'
import { registerParser } from './registry'

/** 按分享链接解析 —— 对齐 Go redBook.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  // 小红书用桌面 UA（Go 原文 Chrome/129 Edg/129）
  const res = await fetchText(shareUrl, { ua: UA_REDBOOK })
  const m = res.body.match(/window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)<\/script>/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const root: any = JSON.parse((m[1] ?? '').trim())

  const nodeId: string = (getPath(root, 'note.currentNoteId') as string) ?? ''
  const data: any = getPath(root, `note.noteDetailMap.${nodeId}.note`)
  const videoUrl: string = (getPath(data, 'video.media.stream.h264.0.masterUrl') as string) ?? ''

  // 图集仅在无 video_url 时处理（对齐 Go: if len(videoUrl) <= 0）
  const imagesObjArr: any[] = (getPath(data, 'imageList') as any[]) ?? []
  const images: ImgInfo[] = []
  if (!videoUrl) {
    for (const item of imagesObjArr) {
      const imageUrl: string = (getPath(item, 'urlDefault') as string) ?? ''
      if (!imageUrl) continue
      // 取最后一个 / 之后、! 之前的部分作为 imgId
      const slash = imageUrl.lastIndexOf('/')
      const imgId = imageUrl.slice(slash + 1).split('!')[0] ?? ''
      // 链接含 spectrum 时拼接需带 spectrum/ 前缀
      const spectrum = imageUrl.includes('spectrum') ? 'spectrum/' : ''
      let newUrl = `https://ci.xiaohongshu.com/notes_pre_post/${spectrum}${imgId}?imageView2/format/jpg`
      // 原 URL 不含 notes_pre_post 时不支持替换域名，保留原 URL
      if (!imageUrl.includes('notes_pre_post')) newUrl = imageUrl
      const img: ImgInfo = { url: newUrl, live_photo_url: '' }
      // livePhoto：遍历 stream.h264 取非空 masterUrl（对齐 Go：不 break，最后一个非空胜出）
      if (getPath(item, 'livePhoto') === true) {
        const h264: any[] = (getPath(item, 'stream.h264') as any[]) ?? []
        for (const lp of h264) {
          const lpUrl = getPath(lp, 'masterUrl') as string | undefined
          if (lpUrl) img.live_photo_url = lpUrl
        }
      }
      images.push(img)
    }
  }

  return {
    author: {
      uid: (getPath(data, 'user.userId') as string) ?? '',
      name: (getPath(data, 'user.nickname') as string) ?? '',
      avatar: (getPath(data, 'user.avatar') as string) ?? '',
    },
    title: (getPath(data, 'title') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(data, 'imageList.0.urlDefault') as string) ?? '',
    images,
  }
}

registerParser('redbook', { urlParser: { parseShareUrl } })
