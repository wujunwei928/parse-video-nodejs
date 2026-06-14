// src/parsers/xigua.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

// 桌面 UA + 硬编码 Cookie（对齐 Go xigua.go）
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.88 Safari/537.36'
const COOKIE =
  'MONITOR_WEB_ID=7892c49b-296e-4499-8704-e47c1b150c18; ixigua-a-s=1; ttcid=af99669b6304453480454f150701d5c226; ttwid=1%7CcIsVF_3vqSIk4XErhPB0H2VaTxT0tdsTMRbMjrJOPN8%7C1624806049%7C08ce7dd6f7d20506a41ba0a331ef96a6505d96731e6ad9f6c8c709f53f227ab1'

/** 按视频 ID 解析 —— 对齐 Go xiGua.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const reqUrl = `https://m.ixigua.com/douyin/share/video/${videoId}?aweme_type=107&schema_type=1&utm_source=copy&utm_campaign=client_share&utm_medium=android&app=aweme`
  const res = await fetchText(reqUrl, { ua: UA, extraHeaders: { Cookie: COOKIE } })
  const m = res.body.match(/window\._ROUTER_DATA\s*=\s*([\s\S]*?)<\/script>/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const data = getPath(JSON.parse(m[1]!.trim()), 'loaderData.video_(id)/page.videoInfoRes.item_list.0')
  if (!data) throw new ParseError('PARSE_FAILED', 'get video info fail')
  return {
    author: {
      uid: (getPath(data, 'author.user_id') as string) ?? '',
      name: (getPath(data, 'author.nickname') as string) ?? '',
      avatar: (getPath(data, 'author.avatar_thumb.url_list.0') as string) ?? '',
    },
    title: (getPath(data, 'desc') as string) ?? '',
    video_url: (getPath(data, 'video.play_addr.url_list.0') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'video.cover.url_list.0') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go xiGua.parseShareUrl（短链 manual 重定向） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA })
  if (!r.location) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  const videoId = new URL(r.location).pathname.replace(/^\/|\/$/g, '').replace('video/', '')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  return parseVideoId(videoId)
}

registerParser('xigua', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
