// src/core/json-path.ts

export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue }

/**
 * 轻量 JSON 路径访问器（替代 Go gjson）。支持：
 *   - 点号访问：a.b.c
 *   - 数字下标：a.0 或 a[0]
 *   - 数组过滤取首匹配：a.#(field=="value")
 * 不支持 gjson 的修饰符语法（@reverse、@valid 等）—— 当前 Go 代码未使用。
 */
export function getPath<T = JsonValue | undefined>(data: unknown, path: string, fallback?: T): JsonValue | T {
  const tokens = tokenize(path)
  let cur: unknown = data
  for (const t of tokens) {
    if (cur == null) return fallback as T
    if (t.kind === 'index') {
      // gjson 兼容：数字段对数组取下标，对对象取数字/字符串 key（如 clarityUrl.1）。
      // 非数组对象若不含该 key（如普通 map 无数字 key）则返回 undefined。
      cur = Array.isArray(cur) ? cur[t.value] : (cur as Record<string, unknown>)?.[t.value]
    } else if (t.kind === 'filter') {
      cur = pickMatch(Array.isArray(cur) ? cur : [], t.field, t.value)
    } else {
      cur = (cur as Record<string, unknown>)[t.value]
    }
    if (cur === undefined) return fallback as T
  }
  return (cur as JsonValue) ?? (fallback as T)
}

type Token =
  | { kind: 'key'; value: string }
  | { kind: 'index'; value: number }
  | { kind: 'filter'; field: string; value: string }

/**
 * 切分路径为 token 序列。
 * 关键规则：过滤表达式 #(...) 整体作为一个 token，
 * 其内部即使含特殊字符（含 .）也不按点号分割——遇 ( 即停。
 */
function tokenize(path: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < path.length) {
    if (path[i] === '.') {
      i++
      continue
    }
    // 过滤段 #(field=="value")
    if (path[i] === '#' && path[i + 1] === '(') {
      const end = path.indexOf(')', i)
      if (end === -1) break
      const expr = path.slice(i + 2, end) // field=="value"
      const m = expr.match(/^\s*([\w.]+)\s*==\s*"([^"]*)"\s*$/)
      if (m) tokens.push({ kind: 'filter', field: m[1] as string, value: m[2] as string })
      i = end + 1
      continue
    }
    // 普通段：遇 . 即结束；过滤 #( 不在此分支
    let j = i
    while (j < path.length && path[j] !== '.') j++
    const seg = path.slice(i, j)
    // 段可能是 key、纯数字下标、或 key[n] 形式
    const bracket = seg.indexOf('[')
    if (bracket !== -1) {
      const key = seg.slice(0, bracket)
      const idx = seg.slice(bracket + 1, seg.indexOf(']', bracket))
      if (key) tokens.push({ kind: 'key', value: key })
      tokens.push({ kind: 'index', value: Number(idx) })
    } else if (/^\d+$/.test(seg)) {
      tokens.push({ kind: 'index', value: Number(seg) })
    } else {
      tokens.push({ kind: 'key', value: seg })
    }
    i = j
  }
  return tokens
}

/**
 * 在数组中取首个 field==value 的元素。
 * 不支持嵌套 field（Go 用法均为顶层字段）。
 */
function pickMatch(arr: unknown[], field: string, value: string): unknown {
  return arr.find((it) => String((it as Record<string, unknown>)?.[field]) === value)
}
