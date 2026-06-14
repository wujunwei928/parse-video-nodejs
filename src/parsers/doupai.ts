// src/parsers/doupai.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按 videoId 解析 —— 对齐 Go doupai.parseVideoID（topic/{id}.json） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://v2.doupai.cc/topic/${videoId}.json`, { ua: UA_MOBILE })
  const data = getPath(JSON.parse(res.body), 'data')
  return {
    author: {
      uid: (getPath(data, 'userId.id') as string) ?? '',
      name: (getPath(data, 'userId.name') as string) ?? '',
      avatar: (getPath(data, 'userId.avatar') as string) ?? '',
    },
    title: (getPath(data, 'name') as string) ?? '',
    video_url: (getPath(data, 'videoUrl') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'imageUrl') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go doupai.parseShareUrl（query id） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const ids = new URL(shareUrl).searchParams.getAll('id')
  if (!ids.length) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
  return parseVideoId(ids[0]!)
}

registerParser('doupai', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
