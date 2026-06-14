// src/core/errors.ts

/** 错误码常量（对齐 Go response.go ErrXxx） */
export const ErrCodes = {
  MissingParameter: 'MISSING_PARAMETER',
  UnsupportedURL: 'UNSUPPORTED_URL',
  UnsupportedSource: 'UNSUPPORTED_SOURCE',
  IDParseNotSupported: 'ID_PARSE_NOT_SUPPORTED',
  ParseFailed: 'PARSE_FAILED',
  Unauthorized: 'UNAUTHORIZED',
  RateLimited: 'RATE_LIMITED',
  Internal: 'INTERNAL_ERROR',
} as const

export type ErrCode = (typeof ErrCodes)[keyof typeof ErrCodes]

/** 解析错误，携带 code 与 HTTP status */
export class ParseError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message)
    this.name = 'ParseError'
  }
}

/**
 * 将任意错误归类为 HTTP status + code。
 * 一律返回 422 PARSE_FAILED（对齐 Go cmd/response.go classifyParseError：parser 包
 * 抛出的任何错误都归一化为解析失败）。
 *
 * v1 路由用它统一归一化 parser 层抛出的所有错误；结构化错误（UNSUPPORTED_URL/
 * UNSUPPORTED_SOURCE/ID_PARSE_NOT_SUPPORTED 等）在路由层预检时直接返回具体 code，
 * 不经过本函数。ParseError 类本身仍保留 status/code 供其他场景（如 legacy 路由的
 * sendLegacy 读取 message）使用。
 */
export function classifyParseError(_err: unknown): { status: number; code: string } {
  return { status: 422, code: ErrCodes.ParseFailed }
}
