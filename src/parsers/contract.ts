// src/parsers/contract.ts
import type { VideoParseInfo } from '../core/types'

/** 按 分享链接 解析（对齐 Go videoShareUrlParser） */
export interface ShareUrlParser {
  parseShareUrl(shareUrl: string): Promise<VideoParseInfo>
}

/** 按 视频 ID 解析（对齐 Go videoIdParser） */
export interface IdParser {
  parseVideoId(videoId: string): Promise<VideoParseInfo>
}

/** 一个平台可同时实现两者（按需） */
export interface PlatformParsers {
  urlParser?: ShareUrlParser
  idParser?: IdParser
}
