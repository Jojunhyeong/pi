// 여러 스크립트가 같이 쓰는 것: 날짜, 프로그램 편성표, 기록(history.json), 회차 정보(meta.json)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = dirname(fileURLToPath(import.meta.url))

// 한국 시간
export const kstNow = () => new Date(Date.now() + 9 * 3600_000)
export const todayKST = () => kstNow().toISOString().slice(0, 10)
export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// 편성표. publish = 그 방송 날짜의 한국 시각. comp: long(16:9) | short(9:16)
//   news: 밤에 대본을 쓰고 다음 날 아침 8시 공개. 쇼츠 두 편은 8:30, 12:00
//   talk: 낮에 대본을 쓰고 그날 저녁 8시 공개(유튜브 스튜디오에서 프리미어로 바꿀 수 있다). 쇼츠는 22:00
export const PROGRAMS = {
  news: {
    name: '애국 시사극장',
    program: '아침뉴스',
    items: [
      { key: 'news', mode: 'news', comp: 'long', publish: '08:00' },
      { key: 'news-clip1', mode: 'clip', comp: 'short', publish: '08:30' },
      { key: 'news-clip2', mode: 'clip', comp: 'short', publish: '12:00' },
    ],
    // 이 시각(한국) 이후에 대본을 쓰면 다음 날 방송분으로 친다
    rollover: 9,
  },
  talk: {
    name: '애국 시사극장',
    program: '토크쇼',
    items: [
      { key: 'talk', mode: 'talk', comp: 'long', publish: '20:00' },
      { key: 'talk-clip1', mode: 'clip', comp: 'short', publish: '22:00' },
    ],
    rollover: 20,
  },
}

// 방송 날짜: 따로 주지 않으면 지금 한국 시각으로 정한다
export function showDate(program, given) {
  if (given) return given
  const now = kstNow()
  return now.getUTCHours() >= PROGRAMS[program].rollover ? addDays(todayKST(), 1) : todayKST()
}

export const storyDir = (date) => join(ROOT, 'stories', date)

export function readMeta(date) {
  const f = join(storyDir(date), 'meta.json')
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { date }
}
export function writeMeta(date, meta) {
  mkdirSync(storyDir(date), { recursive: true })
  writeFileSync(join(storyDir(date), 'meta.json'), JSON.stringify(meta, null, 2))
}

const HIST = join(ROOT, 'stories', 'history.json')
export const loadHistory = () => (existsSync(HIST) ? JSON.parse(readFileSync(HIST, 'utf8')) : [])
export const saveHistory = (h) => writeFileSync(HIST, JSON.stringify(h, null, 2))

export const CAST = () => JSON.parse(readFileSync(join(ROOT, 'prompts', 'cast.json'), 'utf8'))
