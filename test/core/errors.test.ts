// test/core/errors.test.ts
import { describe, it, expect } from 'vitest'
import { ParseError, ErrCodes, classifyParseError } from '../../src/core/errors'

describe('ParseError', () => {
  it('携带 code/message/status', () => {
    const e = new ParseError(ErrCodes.UnsupportedSource, '未知平台', 400)
    expect(e.code).toBe('UNSUPPORTED_SOURCE')
    expect(e.message).toBe('未知平台')
    expect(e.status).toBe(400)
    expect(e instanceof Error).toBe(true)
  })
})

describe('classifyParseError', () => {
  it('ParseError 也一律归类 422 PARSE_FAILED（对齐 Go，不透传 status）', () => {
    const e = new ParseError('UNSUPPORTED_URL', 'x', 400)
    expect(classifyParseError(e)).toEqual({ status: 422, code: 'PARSE_FAILED' })
  })

  it('普通 Error 一律归类为 PARSE_FAILED 422（对齐 Go classifyParseError）', () => {
    expect(classifyParseError(new Error('网络超时'))).toEqual({ status: 422, code: 'PARSE_FAILED' })
    expect(classifyParseError(new TypeError('boom'))).toEqual({ status: 422, code: 'PARSE_FAILED' })
  })

  it('非 Error 值也归类 PARSE_FAILED', () => {
    expect(classifyParseError('str')).toEqual({ status: 422, code: 'PARSE_FAILED' })
  })
})
