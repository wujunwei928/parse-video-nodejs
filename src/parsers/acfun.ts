// src/parsers/acfun.ts
import { fetchText, getPath } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 11_0 like Mac OS X) AppleWebKit/604.1.38 (KHTML, like Gecko) Version/11.0 Mobile/15A372 Safari/604.1'

/**
 * 按分享链接解析 —— 对齐 Go acfun.parseShareUrl（页面里两个 var：videoInfo + playInfo）。
 * videoInfo 取 title/cover，playInfo 取 streams.0.playUrls.0 作 video_url。
 */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const res = await fetchText(shareUrl, { ua: UA })
  const body = res.body
  const info: VideoParseInfo = {
    author: { uid: '', name: '', avatar: '' },
    title: '',
    video_url: '',
    music_url: '',
    cover_url: '',
    images: [],
  }
  const vi = body.match(/var videoInfo =\s*([\s\S]*?);/)
  if (vi) {
    const j = JSON.parse(vi[1]!.trim())
    info.title = (getPath(j, 'title') as string) ?? ''
    info.cover_url = (getPath(j, 'cover') as string) ?? ''
  }
  const pi = body.match(/var playInfo =\s*([\s\S]*?);/)
  if (pi) {
    const j = JSON.parse(pi[1]!.trim())
    info.video_url = (getPath(j, 'streams.0.playUrls.0') as string) ?? ''
  }
  return info
}

/** 按 videoId 解析 —— 对齐 Go acfun.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  return parseShareUrl(`https://www.acfun.cn/v/${videoId}`)
}

registerParser('acfun', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
