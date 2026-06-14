// src/parsers/quanminkge.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.5112.102 Safari/537.36 Edg/104.0.1293.70'

/** 按 videoId 解析 —— 对齐 Go quanminkge.parseVideoID（页面提 window.__DATA__ → detail） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://kg.qq.com/node/play?s=${videoId}`, { ua: UA })
  const m = res.body.match(/window\.__DATA__ = ([\s\S]*?);/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const data = getPath(JSON.parse(m[1]!.trim()), 'detail')
  return {
    author: {
      uid: (getPath(data, 'uid') as string) ?? '',
      name: (getPath(data, 'nick') as string) ?? '',
      avatar: (getPath(data, 'avatar') as string) ?? '',
    },
    title: (getPath(data, 'content') as string) ?? '',
    video_url: (getPath(data, 'playurl_video') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'cover') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go quanminkge.parseShareUrl（query s） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const s = new URL(shareUrl).searchParams.getAll('s')[0]
  if (!s) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
  return parseVideoId(s)
}

registerParser('quanminkge', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
