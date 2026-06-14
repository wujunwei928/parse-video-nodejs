// src/parsers/huya.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/85.0.4183.102 Safari/537.36'

/** 按 videoId 解析 —— 对齐 Go huya.parseVideoID（getMomentContent API） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://liveapi.huya.com/moment/getMomentContent?videoId=${videoId}`, {
    ua: UA,
    extraHeaders: { Referer: 'https://v.huya.com/' },
  })
  const data = getPath(JSON.parse(res.body), 'data.moment.videoInfo')
  if (!data) throw new ParseError('PARSE_FAILED', 'get video info fail')
  return {
    author: {
      uid: (getPath(data, 'uid') as string) ?? '',
      name: (getPath(data, 'actorNick') as string) ?? '',
      avatar: (getPath(data, 'actorAvatarUrl') as string) ?? '',
    },
    title: (getPath(data, 'videoTitle') as string) ?? '',
    video_url: (getPath(data, 'definitions.0.url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'videoCover') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go huya.parseShareUrl（/数字.html） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const m = shareUrl.match(/\/(\d+)\.html/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video from share url fail')
  return parseVideoId(m[1]!)
}

registerParser('huya', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
