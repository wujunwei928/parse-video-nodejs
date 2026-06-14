// src/core/types.ts

/** 作者信息 */
export interface Author {
  uid: string
  name: string
  avatar: string
}

/** 图集单图 */
export interface ImgInfo {
  url: string
  live_photo_url: string
}

/** 视频解析结果 —— JSON 字段名对齐 Go 版 VideoParseInfo（snake_case） */
export interface VideoParseInfo {
  author: Author
  title: string
  video_url: string
  music_url: string
  cover_url: string
  images: ImgInfo[]
}

/** 平台元信息（/api/v1/platforms 返回项） */
export interface PlatformInfo {
  source: string
  name: string
  url_parse: boolean
  id_parse: boolean
}

/** 批量解析单项 */
export interface BatchParseItem {
  info?: VideoParseInfo
  error?: unknown
}
