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
 * ParseError 用其自身值；其余一律 PARSE_FAILED 422（对齐 Go classifyParseError）。
 */
export function classifyParseError(err: unknown): { status: number; code: string } {
  if (err instanceof ParseError) {
    return { status: err.status, code: err.code }
  }
  return { status: 422, code: ErrCodes.ParseFailed }
}
