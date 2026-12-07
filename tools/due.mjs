// 매시간 예약 실행의 첫 단계: "지금 할 일이 남았나"만 빠르게 본다(몇 초).
//   node tools/due.mjs            → GITHUB_OUTPUT 에 run=true|false, program, date, skip_write, attempt
//   node tools/due.mjs --dry      → 판단만 출력
//
// 언제 무엇을 하나(한국 시각, 실행이 늦어도 "그날"에 묶는다):
//   news(다음 날 아침 뉴스): 21시~24시 → 다음 날 방송분, 0시~12시 → 그날 방송분(늦었으면 바로 처리)
//   talk(그날 저녁 토크쇼): 13시~21시 → 그날 방송분
// 이미 끝낸 것은 건너뛴다:
//   - 그 날짜의 편이 모두 올라갔으면(meta.json 에 videoId) 끝. 업로드를 끈 동안(UPLOAD≠on)은 렌더가 끝났으면 끝
//   - 대본이 이미 저장소에 있으면 대본 쓰기를 건너뛰고 음성·렌더·업로드만 한다(Claude 를 다시 쓰지 않는다)
// 같은 회차는 하루 3번까지만 시도한다. 3번 다 실패하면 한 번만 실패로 끝내 알림이 오게 하고, 그 뒤로는 조용히 건너뛴다.
import { appendFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { addDays, kstNow, PROGRAMS, readMeta, storyDir, todayKST } from '../lib.mjs'

const MAX_ATTEMPTS = 3
const dry = process.argv.includes('--dry')
const hour = kstNow().getUTCHours()
const today = todayKST()

const candidates = []
if (hour >= 21) candidates.push({ program: 'news', date: addDays(today, 1) })
if (hour < 12) candidates.push({ program: 'news', date: today })
if (hour >= 13 && hour < 21) candidates.push({ program: 'talk', date: today })

const out = (o) => {
  console.log(JSON.stringify(o))
  if (!dry && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(o).map(([k, v]) => `${k}=${v}\n`).join(''))
}

for (const { program, date } of candidates) {
  const P = PROGRAMS[program]
  const meta = readMeta(date)
  // 업로드가 꺼져 있으면(YouTube API 감사 전: UPLOAD 변수가 on 이 아님) 렌더까지 끝낸 편도 '끝'으로 친다
  const uploadOn = process.env.UPLOAD === 'on'
  const left = P.items.filter((it) => !(meta[it.key]?.videoId || (!uploadOn && meta[it.key]?.rendered)))
  if (!left.length) {
    console.log(`${program} ${date}: 다 올림, 건너뜀`)
    continue
  }
  const dir = storyDir(date)
  const scripted = P.items.every((it) => existsSync(join(dir, `${it.key}.json`)) && meta[it.key]?.title)
  const attFile = join(dir, 'attempts.json')
  const att = existsSync(attFile) ? JSON.parse(readFileSync(attFile, 'utf8')) : {}
  const n = att[program] ?? 0
  if (n > MAX_ATTEMPTS) {
    console.log(`${program} ${date}: ${MAX_ATTEMPTS}번 실패해서 포기한 회차, 건너뜀(손으로 돌리려면 workflow_dispatch)`)
    continue
  }
  if (!dry) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(attFile, JSON.stringify({ ...att, [program]: n + 1 }, null, 2) + '\n')
  }
  if (n === MAX_ATTEMPTS) {
    // 3번 다 실패: 이번 한 번은 실패로 끝내 GitHub 알림 메일이 오게 한다(기록에 4를 적어 다음부터는 조용히)
    console.log(`::error::${program} ${date}: ${MAX_ATTEMPTS}번 시도했지만 끝내지 못함. 남은 편: ${left.map((i) => i.key).join(', ')}`)
    out({ run: false, gave_up: true, program, date })
    process.exit(0)
  }
  console.log(`${program} ${date}: 남은 편 ${left.map((i) => i.key).join(', ')} · 대본 ${scripted ? '있음(쓰기 건너뜀)' : '없음'} · ${n + 1}번째 시도`)
  out({ run: true, gave_up: false, program, date, skip_write: scripted, attempt: n + 1 })
  process.exit(0)
}
console.log(`지금(한국 ${hour}시)은 할 일 없음`)
out({ run: false, gave_up: false })
