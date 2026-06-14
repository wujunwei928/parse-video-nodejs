// src/parsers/huoshan.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按视频 ID 解析 —— 对齐 Go huoShan.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://share.huoshan.com/api/item/info?item_id=${videoId}`, { ua: UA_MOBILE })
  const data = getPath(JSON.parse(res.body), 'data.item_info')
  if (!data) throw new ParseError('PARSE_FAILED', 'get video info fail')
  return {
    author: { uid: '', name: '', avatar: '' },
    title: '',
    video_url: (getPath(data, 'url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'cover') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go huoShan.parseShareUrl（短链 manual 重定向取 item_id） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA_MOBILE })
  if (!r.location) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  const videoId = new URL(r.location).searchParams.get('item_id')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  return parseVideoId(videoId)
}

registerParser('huoshan', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
