// test/core/json-path.test.ts
import { describe, it, expect } from 'vitest'
import { getPath } from '../../src/core/json-path'

const data = {
  aweme_details: [{ id: 'a1' }],
  loaderData: {
    'video_(id)/page': {
      videoInfoRes: {
        item_list: [{ desc: 'hello' }],
        filter_list: [{ aweme_id: '111', filter_reason: '风控' }, { aweme_id: '222' }],
      },
    },
  },
  video: { play_addr: { url_list: ['u0', 'u1'] } },
}

describe('getPath', () => {
  it('点号访问', () => {
    expect(getPath(data, 'video.play_addr.url_list.0')).toBe('u0')
  })

  it('数字下标', () => {
    expect(getPath(data, 'aweme_details.0.id')).toBe('a1')
  })

  it('含特殊字符的字段名（Go 实际 key）', () => {
    expect(getPath(data, 'loaderData.video_(id)/page.videoInfoRes.item_list.0.desc')).toBe('hello')
  })

  it('数组过滤 #() 取首个匹配', () => {
    expect(getPath(data, 'loaderData.video_(id)/page.videoInfoRes.filter_list.#(aweme_id=="222")')).toEqual({
      aweme_id: '222',
    })
  })

  it('路径不存在返回 undefined', () => {
    expect(getPath(data, 'not.exist')).toBeUndefined()
  })

  it('fallback 参数', () => {
    expect(getPath(data, 'not.exist', 'fb')).toBe('fb')
  })

  it('过滤无匹配返回 undefined', () => {
    expect(getPath(data, 'loaderData.video_(id)/page.videoInfoRes.filter_list.#(aweme_id=="nope")')).toBeUndefined()
  })
})
