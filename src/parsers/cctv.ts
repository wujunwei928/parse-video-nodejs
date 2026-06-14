// src/parsers/cctv.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 央视网页面中嵌入的视频 GUID —— 对齐 Go cctvGuidRe */
const GUID_RE = /var\s+guid\s*=\s*"([^"]+)"/

/**
 * 按 GUID 解析 —— 对齐 Go cctvVideo.parseVideoID。
 * status 检查 "001"；hls_url 作播放地址（manifest 高码率流帧级加扰花屏，仅 hls_url 可用）；
 * play_channel 作作者名。
 */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  if (!videoId) throw new ParseError('PARSE_FAILED', '视频GUID不能为空')
  const res = await fetchText(`https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?pid=${videoId}`, { ua: UA_MOBILE })
  const root = JSON.parse(res.body)
  if (getPath(root, 'status') !== '001') {
    throw new ParseError('PARSE_FAILED', `央视网视频API返回错误 (status: ${getPath(root, 'status')}, title: ${getPath(root, 'title')})`)
  }
  const videoUrl: string = (getPath(root, 'hls_url') as string) ?? ''
  if (!videoUrl) throw new ParseError('PARSE_FAILED', '未找到视频播放地址')
  return {
    author: { uid: '', name: (getPath(root, 'play_channel') as string) ?? '', avatar: '' },
    title: (getPath(root, 'title') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(root, 'image') as string) ?? '',
    images: [],
  }
}

/**
 * 按分享链接解析 —— 对齐 Go cctvVideo.parseShareUrl。
 * 先请求页面 HTML 提 GUID，再调 API。
 */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const res = await fetchText(shareUrl, { ua: UA_MOBILE })
  const m = res.body.match(GUID_RE)
  if (!m || !m[1]) throw new ParseError('PARSE_FAILED', '页面中未找到视频GUID')
  return parseVideoId(m[1])
}

registerParser('cctv', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
