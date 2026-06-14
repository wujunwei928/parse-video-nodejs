// src/parsers/sixroom.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按 videoId 解析 —— 对齐 Go sixroom.parseVideoID（watchVideo API） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(
    `https://v.6.cn/coop/mobile/index.php?padapi=minivideo-watchVideo.php&av=3.0&encpass=&logiuid=&isnew=1&from=0&vid=${videoId}`,
    { ua: UA_MOBILE, extraHeaders: { Referer: `https://m.6.cn/v/${videoId}` } },
  )
  const data = getPath(JSON.parse(res.body), 'content')
  return {
    author: {
      uid: '',
      name: (getPath(data, 'alias') as string) ?? '',
      avatar: (getPath(data, 'picuser') as string) ?? '',
    },
    title: (getPath(data, 'title') as string) ?? '',
    video_url: (getPath(data, 'playurl') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'picurl') as string) ?? '',
    images: [],
  }
}

/**
 * 按分享链接解析 —— 对齐 Go sixroom.parseShareUrl。
 * 兼容两种形式：watchMini.php?vid= 与 /v/{id}。
 */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  let videoId = ''
  if (shareUrl.includes('watchMini.php?vid=')) {
    const vids = new URL(shareUrl).searchParams.getAll('vid')
    if (!vids.length) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
    videoId = vids[0]!
  } else {
    videoId = new URL(shareUrl).pathname.replace('/v/', '')
  }
  return parseVideoId(videoId)
}

registerParser('sixroom', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
