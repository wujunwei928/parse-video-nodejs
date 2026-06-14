// src/parsers/weishi.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按视频 ID 解析 —— 对齐 Go weiShi.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://h5.weishi.qq.com/webapp/json/weishi/WSH5GetPlayPage?feedid=${videoId}`, {
    ua: UA_MOBILE,
  })
  const root: any = JSON.parse(res.body)
  // ret != 0 → 抛 msg
  if (Number(getPath(root, 'ret')) !== 0) {
    throw new ParseError('PARSE_FAILED', (getPath(root, 'msg') as string) ?? 'err')
  }
  // errmsg 非空 → 抛 errmsg
  const errMsg = getPath(root, 'data.errmsg') as string | undefined
  if (errMsg) throw new ParseError('PARSE_FAILED', errMsg)
  const data = getPath(root, 'data.feeds.0')
  if (!data) throw new ParseError('PARSE_FAILED', 'no feed')
  return {
    author: {
      uid: '',
      name: (getPath(data, 'poster.nick') as string) ?? '',
      avatar: (getPath(data, 'poster.avatar') as string) ?? '',
    },
    title: (getPath(data, 'feed_desc_withat') as string) ?? '',
    video_url: (getPath(data, 'video_url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'images.0.url') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go weiShi.parseShareUrl（query id） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const id = new URL(shareUrl).searchParams.get('id')
  if (!id) throw new ParseError('PARSE_FAILED', 'parse video_id from share url fail')
  return parseVideoId(id)
}

registerParser('weishi', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
