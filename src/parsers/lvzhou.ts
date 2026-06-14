// src/parsers/lvzhou.ts
import { fetchText, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 从 HTML 中按正则取首个捕获组（trim），无匹配返回空串 */
function matchAttr(html: string, re: RegExp): string {
  return html.match(re)?.[1]?.trim() ?? ''
}

/**
 * 按分享链接解析 —— 对齐 Go lvzhou.parseShareUrl（goquery DOM → 此处用正则等价提取）。
 * 字段：video[src]、a.avatar img[src]、div.video-cover 背景图、.status-title / .nickname 文本。
 */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const res = await fetchText(shareUrl, { ua: UA_MOBILE })
  const body = res.body
  const videoUrl = matchAttr(body, /<video[^>]*\bsrc=["']([^"']+)/i)
  if (!videoUrl) throw new ParseError('PARSE_FAILED', 'parse video url from html fail')
  // a.avatar img[src]
  const avatar = matchAttr(body, /class=["']avatar["'][^>]*>[\s\S]*?<img[^>]*\bsrc=["']([^"']+)/i)
  // div.video-cover style background-image:url(...)
  const coverUrl = matchAttr(body, /class=["']video-cover["'][^>]*\bstyle=["'][^"]*background-image:url\(([^)]+)\)/i)
  // .status-title 文本
  const title = matchAttr(body, /class=["']status-title["'][^>]*>([^<]*)/)
  // .nickname 文本
  const nickname = matchAttr(body, /class=["']nickname["'][^>]*>([^<]*)/)
  return {
    author: { uid: '', name: nickname, avatar },
    title,
    video_url: videoUrl,
    music_url: '',
    cover_url: coverUrl,
    images: [],
  }
}

/** 按 videoId 解析 —— 对齐 Go lvzhou.parseVideoID（sid 参数） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  return parseShareUrl(`https://m.oasis.weibo.cn/v1/h5/share?sid=${videoId}`)
}

registerParser('lvzhou', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
