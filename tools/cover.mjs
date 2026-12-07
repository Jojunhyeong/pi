// 화면 위에 덧씌우는 글씨(ffmpeg drawtext): 쇼츠 첫 3초 훅, 롱폼 썸네일, 롱폼 끝 구독 유도
//   cover = { top: "윗줄(흰 글씨, 12자 이하)", big: "가운데 큰 노란 글씨(9자 이하)", band: "아래 빨간 띠(14자 이하)" }
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../lib.mjs'

const FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
const font = existsSync(FONT) ? `fontfile=${FONT}:` : ''
const dir = join(ROOT, 'out', 'text')

// drawtext 는 글자를 파일로 넘겨야 따옴표·쌍점이 안전하다
function txt(name, s) {
  mkdirSync(dir, { recursive: true })
  const f = join(dir, `${name}.txt`)
  writeFileSync(f, s)
  return f
}
const when = (en) => (en ? `:enable='${en}'` : '')

// 세로(1080×1920) 쇼츠: 화면 아래쪽 검은 판 위에 세 줄. en 을 주면 그 시간에만(예: 'lt(t,3)')
export function shortCover(c, name, en) {
  if (!c?.big) return null
  const parts = [`drawbox=x=0:y=1110:w=1080:h=640:color=0x111111@0.92:t=fill${when(en)}`]
  if (c.top) parts.push(`drawtext=${font}textfile=${txt(`${name}-top`, c.top)}:fontcolor=white:fontsize=110:borderw=10:bordercolor=black:x=(w-text_w)/2:y=1160${when(en)}`)
  parts.push(`drawtext=${font}textfile=${txt(`${name}-big`, c.big)}:fontcolor=0xffe066:fontsize=${[...c.big].length > 8 ? 140 : 165}:borderw=14:bordercolor=black:x=(w-text_w)/2:y=1310${when(en)}`)
  if (c.band) {
    parts.push(`drawbox=x=40:y=1545:w=1000:h=140:color=0xc8102e@1:t=fill${when(en)}`)
    parts.push(`drawtext=${font}textfile=${txt(`${name}-band`, c.band)}:fontcolor=white:fontsize=88:x=(w-text_w)/2:y=1565${when(en)}`)
  }
  return parts.join(',')
}

// 가로(1280×720) 롱폼 썸네일: 왼쪽에 큰 글씨 두 줄, 아래 빨간 띠, 왼쪽 위 채널 이름
export function longCover(c, name, channel) {
  const lines = String(c?.big ?? '').split(/\n|\/\//).map((s) => s.trim()).filter(Boolean).slice(0, 2)
  const parts = ['scale=1280:720', 'drawbox=x=0:y=0:w=600:h=720:color=black@0.30:t=fill']
  parts.push(`drawbox=x=24:y=24:w=400:h=72:color=0xc8102e@1:t=fill`, `drawtext=${font}textfile=${txt(`${name}-ch`, channel)}:fontcolor=white:fontsize=38:x=46:y=35`)
  lines.forEach((l, i) => parts.push(`drawtext=${font}textfile=${txt(`${name}-l${i}`, l)}:fontcolor=0xffe066:fontsize=${[...l].length > 6 ? 130 : 165}:borderw=14:bordercolor=black:x=36:y=${lines.length === 1 ? 250 : 140 + i * 190}`))
  if (c?.band) parts.push('drawbox=x=0:y=622:w=1280:h=98:color=0xc8102e@1:t=fill', `drawtext=${font}textfile=${txt(`${name}-band`, c.band)}:fontcolor=white:fontsize=48:x=(w-text_w)/2:y=642`)
  return parts.join(',')
}

// 롱폼 마지막 7초: 아래쪽에 구독·좋아요·알림 띠
export function endCard(total, name, w = 1280) {
  const s = Math.max(0, total - 7).toFixed(2)
  const en = `gte(t,${s})`
  const k = w / 1280
  const y = Math.round(150 * k) // 화면 위쪽(아래는 자막·속보 띠)
  return [
    `drawbox=x=${Math.round(140 * k)}:y=${y}:w=${Math.round(1000 * k)}:h=${Math.round(110 * k)}:color=0xc8102e@0.95:t=fill${when(en)}`,
    `drawtext=${font}textfile=${txt(`${name}-end`, '구독 · 좋아요 · 알림 설정')}:fontcolor=white:fontsize=${Math.round(58 * k)}:x=(w-text_w)/2:y=${y + Math.round(24 * k)}${when(en)}`,
    `drawtext=${font}textfile=${txt(`${name}-end2`, '매일 아침 8시 · 저녁 8시')}:fontcolor=0xffe066:fontsize=${Math.round(40 * k)}:borderw=6:bordercolor=black:x=(w-text_w)/2:y=${y + Math.round(125 * k)}${when(en)}`,
  ].join(',')
}
