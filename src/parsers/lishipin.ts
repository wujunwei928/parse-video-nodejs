// src/parsers/lishipin.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.169 Safari/537.36'

/** 按 videoId 解析 —— 对齐 Go lishipin.parseVideoID（systemTime → cont-{id} 替换） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://www.pearvideo.com/videoStatus.jsp?contId=${videoId}&mrd=${Date.now()}`, {
    ua: UA,
    extraHeaders: { Referer: `https://www.pearvideo.com/detail_${videoId}` },
  })
  const root = JSON.parse(res.body)
  const data = getPath(root, 'videoInfo')
  const srcUrl: string = (getPath(data, 'videos.srcUrl') as string) ?? ''
  const timer: string = (getPath(root, 'systemTime') as string) ?? ''
  return {
    author: { uid: '', name: '', avatar: '' },
    title: '',
    video_url: srcUrl.replace(timer, 'cont-' + videoId),
    music_url: '',
    cover_url: (getPath(data, 'video_image') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go lishipin.parseShareUrl（path /detail_{id}） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const videoId = new URL(shareUrl).pathname.replace('/detail_', '')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video_id from share url fail')
  return parseVideoId(videoId)
}

registerParser('lishipin', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
