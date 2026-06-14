// src/parsers/qqvideo.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 腾讯视频 PC 端路径：/x/page/{vid}.html 或 /x/cover/{cid}/{vid}.html */
const VID_PATH_RE = /\/x\/(?:page|cover)\/(?:[^/]+\/)?(\w+)\.html/

/** 从分享链接提取 vid —— 对齐 Go qqVideo.extractVid（含 m.v.qq.com?vid= 分支） */
function extractVid(rawUrl: string): string {
  const u = new URL(rawUrl)
  if (u.host.includes('m.v.qq.com')) {
    const vid = u.searchParams.get('vid')
    if (vid) return vid
    throw new ParseError('PARSE_FAILED', '移动端链接中未找到vid参数')
  }
  if (u.host.includes('v.qq.com')) {
    const m = u.pathname.match(VID_PATH_RE)
    if (m && m[1]) return m[1]
    throw new ParseError('PARSE_FAILED', `无法从路径 ${u.pathname} 提取视频ID`)
  }
  throw new ParseError('PARSE_FAILED', `不支持的腾讯视频域名: ${u.host}`)
}

/**
 * 按 videoId 解析 —— 对齐 Go qqVideo.parseVideoID。
 * 响应是 JSONP：去 QZOutputJson= 前缀和 ; 尾；
 * vl.vi.0 + ul.ui.0.url + fn + fvkey 拼播放地址。
 */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  if (!videoId) throw new ParseError('PARSE_FAILED', '视频ID不能为空')
  const res = await fetchText(
    `https://vv.video.qq.com/getinfo?vids=${videoId}&platform=101001&otype=json&defn=shd`,
    { ua: UA_MOBILE },
  )
  // 去 JSONP 包装
  const body = res.body.replace(/^QZOutputJson=/, '').replace(/;$/, '')
  const root = JSON.parse(body)
  if (Number(getPath(root, 'em')) !== 0) {
    throw new ParseError('PARSE_FAILED', `腾讯视频API返回错误: ${getPath(root, 'msg')} (em: ${getPath(root, 'em')})`)
  }
  const vi = getPath(root, 'vl.vi.0')
  if (!vi) throw new ParseError('PARSE_FAILED', '未找到视频信息，视频可能已被删除或设为私密')
  const baseUrl: string = (getPath(vi, 'ul.ui.0.url') as string) ?? ''
  const fn: string = (getPath(vi, 'fn') as string) ?? ''
  const fvkey: string = (getPath(vi, 'fvkey') as string) ?? ''
  if (!baseUrl || !fn || !fvkey) throw new ParseError('PARSE_FAILED', '视频地址信息不完整')
  const vid: string = (getPath(vi, 'vid') as string) ?? ''
  return {
    author: { uid: '', name: '', avatar: '' },
    title: (getPath(vi, 'ti') as string) ?? '',
    video_url: `${baseUrl}${fn}?vkey=${fvkey}`,
    music_url: '',
    cover_url: `https://puui.qpic.cn/vpic_cover/${vid}/${vid}_hz.jpg/496`,
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go qqVideo.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  return parseVideoId(extractVid(shareUrl))
}

registerParser('qqvideo', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
