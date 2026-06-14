// src/parsers/pipigaoxiao.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { postText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.169 Safari/537.36'

/** 按 videoId 解析 —— 对齐 Go pipigaoxiao.parseVideoID（POST raw JSON body） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const url = 'https://share.ippzone.com/ppapi/share/fetch_content'
  const res = await postText(url, `{"pid":${videoId},"type":"post","mid":null}`, {
    ua: UA,
    contentType: 'application/json',
    extraHeaders: { Referer: url },
  })
  const apiErr = getPath(JSON.parse(res.body), 'msg')
  if (apiErr) throw new ParseError('PARSE_FAILED', String(apiErr))
  const data = getPath(JSON.parse(res.body), 'data.post')
  const id: string = (getPath(data, 'imgs.0.id') as string) ?? ''
  return {
    author: { uid: '', name: '', avatar: '' },
    title: (getPath(data, 'content') as string) ?? '',
    video_url: (getPath(data, `videos.${id}.url`) as string) ?? '',
    music_url: '',
    cover_url: `https://file.ippzone.com/img/view/id/${id}`,
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go pipigaoxiao.parseShareUrl（path /pp/post/{id}） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const videoId = new URL(shareUrl).pathname.replace('/pp/post/', '')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video_id from share url fail')
  return parseVideoId(videoId)
}

registerParser('pipigaoxiao', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
