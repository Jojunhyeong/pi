// 화면 위에 덧씌우는 글씨(ffmpeg drawtext): 쇼츠 첫 3초 훅, 롱폼 썸네일, 롱폼 끝 구독 유도
//   cover = { top: "윗줄(흰 글씨, 12자 이하)", big: "가운데 큰 노란 글씨(9자 이하)", band: "아래 빨간 띠(14자 이하)" }
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../lib.mjs'

// 한글 굵은 글꼴. 없으면 글자가 네모(□)로 나오므로 조용히 넘어가지 말고 멈춘다(2026-12-08 썸네일이 □로 나갔음)
const FONTS = ['NotoSansCJK-Black.ttc', 'NotoSansCJK-Bold.ttc'].flatMap((f) => [`/usr/share/fonts/opentype/noto/${f}`, `/usr/share/fonts/noto-cjk/${f}`])
// 글꼴은 실제로 글씨를 그릴 때만 찾는다(음성·렌더 단계 서버엔 글꼴이 없어도 된다. 처음엔 불러오자마자 멈춰서 12/9~12/11 실행이 전부 실패했음)
let FONT
const fontOpt = () => {
  FONT ??= FONTS.find((f) => existsSync(f))
  if (!FONT) throw new Error(`한글 글꼴이 없음: ${FONTS.join(', ')} (apt-get install fonts-noto-cjk fonts-noto-cjk-extra)`)
  return `fontfile=${FONT}:`
}
const dir = join(ROOT, 'out', 'text')

// drawtext 는 글자를 파일로 넘겨야 따옴표·쌍점이 안전하다
function txt(name, s) {
  mkdirSync(dir, { recursive: true })
  const f = join(dir, `${name}.txt`)
  writeFileSync(f, s)
  return f
}
const when = (en) => (en ? `:enable='${en}'` : '')

// 썸네일·훅 글씨 구도는 날마다 돌려 쓴다(매번 같은 구도면 채널 목록이 단조로워 보인다)
//   styleFor(date, key): 롱폼 4가지, 쇼츠 3가지 중 하나. 같은 날 편끼리도, 전날과도 겹치지 않게 돌린다
const DAY = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000)
const SLOT = { news: 0, 'news-clip1': 0, 'news-clip2': 1, talk: 2, 'talk-clip1': 2 }
export function styleFor(date, key, long) {
  const n = long ? 4 : 3
  return ((DAY(date) * (long ? 1 : 2) + (SLOT[key] ?? 0)) % n + n) % n
}
const Y = '0xffe066'
const RED = '0xc8102e'
const t = (name, s, o) => `drawtext=${fontOpt()}expansion=none:textfile=${txt(name, s)}:${o}` // expansion=none: 글자 속 % 를 변수로 읽지 않게(35.3% 가 사라졌었음)
const fit = (s, big, small, n = 8) => ([...s].length > n ? small : big)

// 세로(1080×1920) 쇼츠 훅 글씨. en 을 주면 그 시간에만(예: 'lt(t,3)'). 아래 300px·오른쪽은 YouTube 버튼 자리라 피한다
export function shortCover(c0, name, en, style = 0) {
  if (!c0?.big) return null
  const c = { ...c0, big: c0.big.replace(/\s*\/\/\s*/g, ' ') } // 쇼츠는 한 줄(// 가 그대로 찍혔었음)
  const w = when(en)
  const p = []
  if (style === 1) {
    // 위쪽 검은 판
    p.push(`drawbox=x=0:y=230:w=1080:h=640:color=0x111111@0.92:t=fill${w}`)
    if (c.top) p.push(t(`${name}-top`, c.top, `fontcolor=white:fontsize=110:borderw=10:bordercolor=black:x=(w-text_w)/2:y=280${w}`))
    p.push(t(`${name}-big`, c.big, `fontcolor=${Y}:fontsize=${fit(c.big, 165, 140)}:borderw=14:bordercolor=black:x=(w-text_w)/2:y=430${w}`))
    if (c.band) p.push(`drawbox=x=40:y=665:w=1000:h=140:color=${RED}@1:t=fill${w}`, t(`${name}-band`, c.band, `fontcolor=white:fontsize=88:x=(w-text_w)/2:y=685${w}`))
  } else if (style === 2) {
    // 가운데 노란 판 + 검은 글씨
    if (c.top) p.push(`drawbox=x=0:y=1010:w=1080:h=130:color=${RED}@1:t=fill${w}`, t(`${name}-top`, c.top, `fontcolor=white:fontsize=88:x=(w-text_w)/2:y=1028${w}`))
    p.push(`drawbox=x=0:y=1140:w=1080:h=310:color=${Y}@1:t=fill${w}`, t(`${name}-big`, c.big, `fontcolor=black:fontsize=${fit(c.big, 170, 140)}:x=(w-text_w)/2:y=1205${w}`))
    if (c.band) p.push(`drawbox=x=0:y=1450:w=1080:h=150:color=0x111111@0.92:t=fill${w}`, t(`${name}-band`, c.band, `fontcolor=white:fontsize=84:x=(w-text_w)/2:y=1478${w}`))
  } else {
    // 아래쪽 검은 판(기본)
    p.push(`drawbox=x=0:y=1110:w=1080:h=640:color=0x111111@0.92:t=fill${w}`)
    if (c.top) p.push(t(`${name}-top`, c.top, `fontcolor=white:fontsize=110:borderw=10:bordercolor=black:x=(w-text_w)/2:y=1160${w}`))
    p.push(t(`${name}-big`, c.big, `fontcolor=${Y}:fontsize=${fit(c.big, 165, 140)}:borderw=14:bordercolor=black:x=(w-text_w)/2:y=1310${w}`))
    if (c.band) p.push(`drawbox=x=40:y=1545:w=1000:h=140:color=${RED}@1:t=fill${w}`, t(`${name}-band`, c.band, `fontcolor=white:fontsize=88:x=(w-text_w)/2:y=1565${w}`))
  }
  return p.join(',')
}

// 가로(1280×720) 롱폼 썸네일. big 은 // 로 두 줄까지
export function longCover(c, name, channel, style = 0) {
  const lines = String(c?.big ?? '').split(/\n|\/\//).map((s) => s.trim()).filter(Boolean).slice(0, 2)
  const one = lines.join(' ')
  const ch = (x, y) => [`drawbox=x=${x}:y=${y}:w=400:h=72:color=${RED}@1:t=fill`, t(`${name}-ch`, channel, `fontcolor=white:fontsize=38:x=${x + 22}:y=${y + 11}`)]
  const p = []
  if (style === 1) {
    // 위쪽 검은 판(화면을 아래로 밀어 얼굴을 가리지 않음)에 큰 글씨 한 줄 + 오른쪽 아래 노란 딱지
    p.push('scale=1280:720,crop=1280:470:0:60,pad=1280:720:0:250:black')
    if (c?.top) p.push(t(`${name}-top`, c.top, 'fontcolor=white:fontsize=56:x=(w-text_w)/2:y=22'))
    p.push(t(`${name}-l0`, one, `fontcolor=${Y}:fontsize=${fit(one, 130, 100, 9)}:borderw=10:bordercolor=black:x=(w-text_w)/2:y=${c?.top ? 95 : 60}`))
    if (c?.band) p.push('drawbox=x=700:y=600:w=560:h=90:color=0xffe066@1:t=fill', t(`${name}-band`, c.band, 'fontcolor=black:fontsize=44:x=980-text_w/2:y=620'))
    p.push(...ch(24, 624))
  } else if (style === 2) {
    // 글씨 오른쪽, 위쪽 빨간 띠
    p.push('scale=1280:720', 'drawbox=x=680:y=0:w=600:h=720:color=black@0.35:t=fill')
    if (c?.band) p.push(`drawbox=x=0:y=0:w=1280:h=90:color=${RED}@1:t=fill`, t(`${name}-band`, c.band, 'fontcolor=white:fontsize=48:x=(w-text_w)/2:y=18'))
    lines.forEach((l, i) => p.push(t(`${name}-l${i}`, l, `fontcolor=${Y}:fontsize=${fit(l, 165, 130, 6)}:borderw=14:bordercolor=black:x=w-text_w-36:y=${lines.length === 1 ? 280 : 170 + i * 190}`)))
    p.push(...ch(856, 624))
  } else if (style === 3) {
    // 아래쪽 노란 판에 검은 큰 글씨, 그 위 빨간 딱지
    p.push('scale=1440:810,crop=1280:720:80:20', `drawbox=x=0:y=500:w=1280:h=220:color=${Y}@1:t=fill`)
    if (c?.top) p.push(`drawbox=x=40:y=410:w=640:h=90:color=${RED}@1:t=fill`, t(`${name}-top`, c.top, 'fontcolor=white:fontsize=50:x=360-text_w/2:y=428'))
    p.push(t(`${name}-l0`, one, `fontcolor=black:fontsize=${fit(one, 140, 108, 9)}:x=(w-text_w)/2:y=${one.length > 9 ? 540 : 525}`))
    p.push(...ch(24, 24))
  } else {
    // 글씨 왼쪽, 아래 빨간 띠(처음 디자인)
    p.push('scale=1280:720', 'drawbox=x=0:y=0:w=600:h=720:color=black@0.30:t=fill', ...ch(24, 24))
    lines.forEach((l, i) => p.push(t(`${name}-l${i}`, l, `fontcolor=${Y}:fontsize=${fit(l, 165, 130, 6)}:borderw=14:bordercolor=black:x=36:y=${lines.length === 1 ? 250 : 140 + i * 190}`)))
    if (c?.band) p.push(`drawbox=x=0:y=622:w=1280:h=98:color=${RED}@1:t=fill`, t(`${name}-band`, c.band, 'fontcolor=white:fontsize=48:x=(w-text_w)/2:y=642'))
  }
  return p.join(',')
}

// 롱폼 마지막 7초: 아래쪽에 구독·좋아요·알림 띠
export function endCard(total, name, w = 1280) {
  const s = Math.max(0, total - 7).toFixed(2)
  const en = `gte(t,${s})`
  const k = w / 1280
  const y = Math.round(150 * k) // 화면 위쪽(아래는 자막·속보 띠)
  return [
    `drawbox=x=${Math.round(140 * k)}:y=${y}:w=${Math.round(1000 * k)}:h=${Math.round(110 * k)}:color=0xc8102e@0.95:t=fill${when(en)}`,
    `drawtext=${fontOpt()}expansion=none:textfile=${txt(`${name}-end`, '구독 · 좋아요 · 알림 설정')}:fontcolor=white:fontsize=${Math.round(58 * k)}:x=(w-text_w)/2:y=${y + Math.round(24 * k)}${when(en)}`,
    `drawtext=${fontOpt()}expansion=none:textfile=${txt(`${name}-end2`, '매일 아침 8시 · 저녁 8시')}:fontcolor=0xffe066:fontsize=${Math.round(40 * k)}:borderw=6:bordercolor=black:x=(w-text_w)/2:y=${y + Math.round(125 * k)}${when(en)}`,
  ].join(',')
}
