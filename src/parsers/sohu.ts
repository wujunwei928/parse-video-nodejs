// src/parsers/sohu.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** tv.sohu.com/v/{base64}.html 路径中的 base64 段 */
const B64_RE = /\/v\/([A-Za-z0-9+/=]+)\.html/
/** 解码后/直链的 us/{uid}/{vid}.shtml 路径，取 vid */
const USER_VID_RE = /\/?us\/\d+\/(\d+)\.shtml/

/** 从解码路径提取 vid —— 对齐 Go sohuVideo.extractVidFromPath */
function extractVidFromPath(path: string): string {
  const m = path.match(USER_VID_RE)
  if (m && m[1]) return m[1]
  throw new ParseError('PARSE_FAILED', `无法从路径提取视频ID: ${path}`)
}

/**
 * 从分享链接提取 vid —— 对齐 Go sohuVideo.extractVid。
 * 优先匹配 /v/{base64}.html → atob 解码 → us/{uid}/{vid}.shtml 取 vid；
 * 否则尝试 my.tv.sohu.com / tv.sohu.com/us/ 直链。
 */
function extractVid(rawUrl: string): string {
  const m = rawUrl.match(B64_RE)
  if (m && m[1]) {
    const decoded = atob(m[1])
    return extractVidFromPath(decoded)
  }
  if (rawUrl.includes('my.tv.sohu.com') || rawUrl.includes('tv.sohu.com/us/')) {
    return extractVidFromPath(rawUrl)
  }
  throw new ParseError('PARSE_FAILED', '不是有效的搜狐视频链接')
}

/**
 * 按 videoId 解析 —— 对齐 Go sohuVideo.parseVideoID。
 * status 检查 200；url_high_mp4 回退 download_url；
 * user.nickname / small_pic / originalCutCover。
 */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  if (!videoId) throw new ParseError('PARSE_FAILED', '视频ID不能为空')
  const res = await fetchText(
    `https://api.tv.sohu.com/v4/video/info/${videoId}.json?site=2&api_key=9854b2afa779e1a6bcdd07b217417549&sver=6.2.0`,
    { ua: UA_MOBILE },
  )
  const root = JSON.parse(res.body)
  if (Number(getPath(root, 'status')) !== 200) {
    throw new ParseError('PARSE_FAILED', `搜狐视频API返回错误: ${getPath(root, 'statusText')} (status: ${getPath(root, 'status')})`)
  }
  const data = getPath(root, 'data')
  if (!data) throw new ParseError('PARSE_FAILED', 'API响应中未找到视频数据')
  let videoUrl: string = (getPath(data, 'url_high_mp4') as string) ?? ''
  if (!videoUrl) videoUrl = (getPath(data, 'download_url') as string) ?? ''
  if (!videoUrl) throw new ParseError('PARSE_FAILED', '未找到视频播放地址')
  return {
    author: {
      uid: (getPath(data, 'user.user_id') as string) ?? '',
      name: (getPath(data, 'user.nickname') as string) ?? '',
      avatar: (getPath(data, 'user.small_pic') as string) ?? '',
    },
    title: (getPath(data, 'video_name') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(data, 'originalCutCover') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go sohuVideo.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  return parseVideoId(extractVid(shareUrl))
}

registerParser('sohu', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
