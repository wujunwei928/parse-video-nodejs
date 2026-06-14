// scripts/fetch-fixtures.ts
/**
 * 本地采集真实页面快照到 test/fixtures/，供 parser 单测 mock fetch 使用。
 *
 * 用法：pnpm tsx scripts/fetch-fixtures.ts <source> <url>
 * 例：
 *   pnpm tsx scripts/fetch-fixtures.ts douyin "https://v.douyin.com/xxxxx"
 *   pnpm tsx scripts/fetch-fixtures.ts douyin_api "https://api.douyin.../xxx"
 *
 * 注意：本脚本会发起真实网络请求，仅在本地手动运行，不进 CI。
 *      采集后建议人工核对内容并按需脱敏（去除 cookie/token 等）。
 */
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'

const __dirname = dirname(fileURLToPath(import.meta.url))

const [source, url] = process.argv.slice(2)
if (!source || !url) {
  console.error('用法: pnpm tsx scripts/fetch-fixtures.ts <source> <url>')
  console.error('例:   pnpm tsx scripts/fetch-fixtures.ts douyin "https://v.douyin.com/xxxxx"')
  process.exit(1)
}

// source 仅允许小写字母/数字/下划线，避免路径穿越或非法文件名
if (!/^[a-z0-9_]+$/i.test(source)) {
  console.error(`非法 source: "${source}"，仅允许字母/数字/下划线`)
  process.exit(1)
}

console.log(`[fetch-fixtures] 正在请求: ${url}`)
const res = await fetch(url, {
  headers: {
    // 移动端 UA，与 src/core/user-agent.ts 的 UA_MOBILE 保持一致
    'User-Agent':
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  },
  redirect: 'follow',
})

const body = await res.text()
// 内容首字符为 < 视作 HTML，否则视作 JSON（与 parser 单测 mock 约定一致）
const ext = body.trimStart().startsWith('<') ? 'html' : 'json'
const fixturesDir = resolve(__dirname, '..', 'test', 'fixtures')
mkdirSync(fixturesDir, { recursive: true })
const file = resolve(fixturesDir, `${source}.${ext}`)

writeFileSync(file, body)
console.log(`[fetch-fixtures] 已保存: ${file}`)
console.log(`  字节数: ${body.length}`)
console.log(`  HTTP 状态: ${res.status}`)
console.log(`  最终 URL: ${res.url}`)
console.log(`  Content-Type: ${res.headers.get('content-type') ?? '(无)'}`)
