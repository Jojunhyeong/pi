// 대본 쓰기: Claude Code(맥스 구독)가 웹 검색으로 뉴스를 모으고, 대본 JSON 과 제목·설명을 쓴다.
//   node write.mjs --program news            내일 아침 뉴스(밤 9시 이후면 다음 날 방송분)
//   node write.mjs --program talk            오늘 저녁 토크쇼
//   node write.mjs --program news --date 2026-12-08
// 결과: stories/<날짜>/<key>.json (편성표 PROGRAMS 의 항목마다), <program>-brief.md(취재 메모·출처), meta.json
//
// 인증: CLAUDE_CODE_OAUTH_TOKEN(맥스 구독, `claude setup-token` 으로 발급) 또는 ANTHROPIC_API_KEY.
// 환경변수: CLAUDE_BIN(기본 claude), CLAUDE_MODEL(기본 opus), WRITE_TURNS(기본 80)
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { validate } from './validate.mjs'
import { CAST, PROGRAMS, ROOT, loadHistory, readMeta, saveHistory, showDate, storyDir, writeMeta } from './lib.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
const program = opt('--program', 'news')
if (!PROGRAMS[program]) {
  console.log(`--program 은 ${Object.keys(PROGRAMS).join('|')}`)
  process.exit(1)
}
const date = showDate(program, opt('--date', ''))
const dir = storyDir(date)
mkdirSync(dir, { recursive: true })
const P = PROGRAMS[program]
const rel = (f) => relative(ROOT, f)

const read = (f) => readFileSync(join(ROOT, f), 'utf8')
const usage = { cost: 0, turns: 0 }

// Claude Code 를 비대화형(-p)으로 부른다. 프롬프트는 표준입력으로, 허용 도구는 맨 뒤에.
// stream-json 으로 받아 검색·파일 쓰기·검사 같은 진행 상황을 로그에 바로 찍는다(안 그러면 끝날 때까지 멈춘 것처럼 보인다)
function claudeCode(prompt, { tools, turns }) {
  const bin = process.env.CLAUDE_BIN || 'claude'
  const cmd = [
    '-p',
    '--output-format', 'stream-json', '--verbose',
    '--model', process.env.CLAUDE_MODEL || 'opus',
    '--max-turns', String(turns),
    '--allowedTools', ...tools,
  ]
  const t0 = Date.now()
  const mm = () => `${String(Math.floor((Date.now() - t0) / 60000)).padStart(2, '0')}:${String(Math.floor(((Date.now() - t0) / 1000) % 60)).padStart(2, '0')}`
  return new Promise((resolve, reject) => {
    const child = spawn(bin, cmd, { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] })
    const timer = setTimeout(() => child.kill('SIGTERM'), 70 * 60_000)
    let buf = ''
    let result = null
    let err = ''
    const show = (ev) => {
      if (ev.type === 'assistant') {
        for (const c of ev.message?.content ?? []) {
          if (c.type === 'tool_use') {
            const i = c.input ?? {}
            const what = c.name === 'WebSearch' ? `🔎 검색: ${i.query}` : c.name === 'WebFetch' ? `📰 기사 읽기: ${i.url}` : c.name === 'Write' ? `✏️ 파일 쓰기: ${relative(ROOT, i.file_path ?? '')}` : c.name === 'Edit' ? `🩹 고치기: ${relative(ROOT, i.file_path ?? '')}` : c.name === 'Bash' ? `🧪 ${i.command}` : `🔧 ${c.name}`
            console.log(`[${mm()}] ${what}`.slice(0, 200))
          } else if (c.type === 'text' && c.text?.trim()) console.log(`[${mm()}] 💬 ${c.text.trim().split('\n')[0].slice(0, 160)}`)
        }
      } else if (ev.type === 'result') result = ev
    }
    child.stdout.on('data', (d) => {
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line) continue
        try {
          show(JSON.parse(line))
        } catch {
          /* JSON 이 아닌 줄은 무시 */
        }
      }
    })
    child.stderr.on('data', (d) => (err += d))
    child.on('error', (e) => reject(new Error(`Claude Code 를 실행하지 못함(${bin}): ${e.message}`)))
    child.stdin.end(prompt)
    child.on('close', (code) => {
      clearTimeout(timer)
      if (buf.trim()) try { show(JSON.parse(buf.trim())) } catch { /* 무시 */ }
      if (!result) return reject(new Error(`Claude Code 가 결과 없이 끝남(종료 코드 ${code}): ${err.slice(-600)}`))
      usage.cost += result.total_cost_usd ?? 0
      usage.turns += result.num_turns ?? 0
      if (result.is_error) return reject(new Error(`Claude Code 오류(${result.subtype ?? ''}): ${String(result.result ?? '').slice(0, 600)}`))
      console.log(`[${mm()}] 완료 (${result.num_turns ?? '?'}턴)`)
      resolve(String(result.result ?? ''))
    })
  })
}

// 지난 방송 제목과 조회수(학습용), 최근에 다룬 주제(반복 방지)
// 두 프로그램을 모두 본다: 토크쇼가 같은 날 아침 뉴스와 같은 주제를 또 하지 않게(2026-12-07 에 겹쳤음)
const daysBetween = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000
function pastNotes() {
  const h = loadHistory().filter((x) => !(x.date === date && x.program === program)).slice(-40)
  if (!h.length) return '(아직 지난 방송 없음)'
  return h.map((x) => `- ${x.date} ${x.program === 'news' ? '아침뉴스' : '토크쇼'} ${x.key}: "${x.title}"${x.topics?.length ? ` [주제: ${x.topics.join(', ')}]` : ''}${x.views !== undefined ? ` 조회수 ${x.views}(${x.viewsAge}일)` : ''}`).join('\n')
}
// 바로 앞 방송(토크쇼면 같은 날 아침 뉴스, 아침 뉴스면 전날 토크쇼)과 그 전 방송에서 다룬 주제: 새 전개가 없으면 다시 다루지 않는다
function avoidNotes() {
  const h = loadHistory().filter((x) => !(x.date === date && x.program === program))
  const recent = h.filter((x) => {
    const d = daysBetween(date, x.date)
    return d >= 0 && d <= 2 && !(program === 'news' && d === 0 && x.program === 'talk')
  })
  if (!recent.length) return '(없음)'
  const seen = new Set()
  return recent
    .flatMap((x) => (x.topics?.length ? x.topics : [x.title]).map((t) => `- ${t} (${x.date} ${x.program === 'news' ? '아침뉴스' : '토크쇼'})`))
    .filter((l) => !seen.has(l) && seen.add(l))
    .join('\n')
}

const taskFor = {
  news: `## 오늘 할 일: 아침 뉴스 "애국 시사극장 아침뉴스" (${date} 아침 8시 공개)
1. 웹 검색으로 최근 36시간의 한국 정치 뉴스를 넓게 훑고, 보수 시청자가 가장 관심 가질 소식 4~6개를 고른다. 아래 '최근에 다룬 주제'(특히 어젯밤 토크쇼)는 새 전개(새 발언·새 결정·새 숫자)가 없으면 고르지 않고, 있으면 그 새 전개만 짧게 다룬다. 여러 언론사를 교차 확인한다(보수·진보 매체 모두). 항목마다 사실, 숫자, 실제 발언, 출처 URL 을 ${rel(join(dir, 'news-brief.md'))} 에 정리한다. 확인 안 된 내용은 버린다.
2. 롱폼 대본 ${rel(join(dir, 'news.json'))} (16:9, 6~10분, 모드 news): set 은 newsdesk, 진행 봉팔 + 미나.
   - 오프닝(인사 + 오늘 헤드라인 세 줄 예고) → 소식마다 [봉팔이 사실 전달(headline 띠) → 미나가 숫자·과거 발언 정리(card) → 둘의 주고받기로 '우파의 시선'을 세게 한 방(반어·과장·비유)] → 중간에 순덕 할머니가 한 번 끼어드는 "할머니 한 말씀" 컷 2~4개(set newsdesk 에 순덕 할머니를 세워도 된다) → "곽갑수 1분 극장" 콩트 30~60초(가상 정치인 곽갑수가 오늘 가장 웃긴 소식을 은유한 상황에서 말을 뒤집는다. set 은 street/room/shop 중 하나, 실존 인물을 흉내 내지 않는다) → "오늘의 한 줄"(가장 웃긴 펀치 + 순덕 할머니의 「내로남불 지수」 도장: stamp + sfx thud) → 클로징(저녁 토크쇼 예고 → 봉팔이 "구독, 좋아요, 그리고 알림 설정까지 눌러 주시면 매일 아침 8시에 찾아갑니다"처럼 구독·좋아요·알림 설정을 분명히 부탁. 마지막 7초는 화면 위쪽에 구독 띠가 자동으로 뜨니 그동안 인사 대사를 이어 간다).
3. 쇼츠 대본 두 편 ${rel(join(dir, 'news-clip1.json'))}, ${rel(join(dir, 'news-clip2.json'))} (9:16, 40~58초, 모드 clip, captions "big"): 각각 가장 센 소식 하나. **두 쇼츠의 첫 컷은 서로 완전히 다르게** 한다(YouTube 가 쇼츠 썸네일을 첫 화면 근처에서 고르기 때문): clip1 첫 컷은 face:<id> 얼굴 클로즈업 + 놀란 표정(pose shock) + 그 소식 핵심 숫자·한마디를 담은 큰 card, clip2 첫 컷은 clip1 과 다른 캐릭터(순덕 할머니·강철·미나 중)와 다른 set(street/shop/room 중 하나)에서 시작한다. 첫 컷 대사는 아래 "첫 3초 훅" 규칙대로(요약·인사 금지, 궁금증을 걸고 답은 5초 뒤에), 중간에 강철이나 순덕 할머니의 독한 펀치 한 번, 끝에서 둘째 컷은 순덕 할머니의 「내로남불 지수」 도장(stamp + sfx thud), 마지막 컷은 "매일 아침 8시 애국 시사극장, 구독하고 받아 보세요" 같은 구독 유도 한 줄(짧게, 3초 이내).`,
  talk: `## 오늘 할 일: 저녁 "애국 시사극장 토크쇼" (${date} 저녁 8시 공개)
1. **오늘 아침 뉴스와 다른 주제로 한다.** 아래 '최근에 다룬 주제'(오늘 아침 뉴스·어제 토크쇼)에 있는 주제는 고르지 않는다. 대신 오늘 낮(아침 뉴스가 나간 뒤)에 새로 터진 이슈, 또는 정책·법안·예산·여론조사·국회 표결처럼 찬반 토론거리가 큰 주제 2~3개를 웹 검색으로 고른다. 아침 주제에 그날 큰 새 전개(새 결정·새 폭로·새 발언)가 생긴 경우에만 그 하나를 다룰 수 있고, 그때도 그 새 전개가 중심이어야 하며 롱폼 제목·썸네일·쇼츠는 다른 주제로 한다. 사실, 숫자, 양측 주장, 실제 발언, 출처 URL 을 ${rel(join(dir, 'talk-brief.md'))} 에 정리한다.
2. 롱폼 대본 ${rel(join(dir, 'talk.json'))} (16:9, 12~18분, 모드 talk): set 은 talkshow, 자리 1 봉팔(진행), 2 강철, 3 순덕 할머니, 4 미나.
   - 오프닝 → 주제마다 [봉팔이 쟁점 소개 → 미나가 팩트(card) → 강철이 흥분해서 비판 → 순덕 할머니가 상식으로 한 방 + 「내로남불 지수」 도장(stamp + sfx thud) → 봉팔이 비꼬며 정리. 넷이 서로 받아치며 웃음이 계속 터지게] → "곽갑수의 말바꾸기 극장" 콩트 2~3분(가상 정치인 곽갑수가 같은 날 말을 세 번 바꾸는 상황극. 봉팔이나 순덕 할머니가 상대역으로 나와 곽갑수를 몰아붙이고, 곽갑수는 유행어로 버틴다. set 은 street/room/shop 중 하나, 오늘 주제를 은유하되 실존 인물을 흉내 내지 않는다) → "시청자 질문" 코너(슈퍼챗·댓글로 질문을 보내 달라는 안내) → 클로징(구독·좋아요·알림 설정을 분명히 부탁하고 내일 아침 뉴스 예고).
3. 쇼츠 대본 ${rel(join(dir, 'talk-clip1.json'))} (9:16, 40~58초, 모드 clip, captions "big"): 토크쇼에서 가장 웃긴 순간을 쇼츠용으로 다시 쓴다(오늘 아침 쇼츠와 다른 주제). 첫 컷 대사는 "첫 3초 훅" 규칙대로, 끝에서 둘째 컷은 「내로남불 지수」 도장(stamp + sfx thud). 첫 컷은 그날 아침 쇼츠들과 다른 캐릭터의 얼굴 클로즈업(face:<id>)과 큰 card 로 시작한다.`,
}

function buildPrompt() {
  const keys = P.items.map((i) => i.key)
  return `너는 유튜브 채널 "애국 시사극장"의 작가다. 아래 바이블과 엔진 설명을 지켜 오늘 방송 대본을 파일로 만든다.

# 채널 바이블
${read('prompts/bible.md')}

# 화면 엔진
${read('prompts/engine.md')}

# 고정 출연진 cast.json (대본의 cast 에 그대로 복사한다. 필드를 바꾸지 않는다)
${read('prompts/cast.json')}

# 지난 방송(조회수가 높았던 형식과 소재를 참고한다)
${pastNotes()}

# 최근에 다룬 주제(새 전개 없이 다시 다루지 않는다. 시청자는 아침·저녁을 다 본다)
${avoidNotes()}

${taskFor[program]}

## 형식 규칙
- 대본 JSON 의 맨 위 필드: "title", "mode": "dialogue", "look": "studio", "captions"(롱폼 "bar", 쇼츠 "big"), "show": { "name": "${P.name}", "color": "#c8102e" }, "cast", "shots".
- 대본을 쓴 뒤 반드시 \`node validate.mjs <파일> <모드>\` 로 검사하고, 통과할 때까지 고친다. 모드: ${P.items.map((i) => `${i.key}.json → ${i.mode}`).join(', ')}.
- 마지막으로 ${rel(join(dir, `${program}-meta.json`))} 에 이 JSON 을 쓴다:
  { ${keys.map((k) => `"${k}": { "title": "...", "description": "영상 설명 3~5줄(사실 요약)", "tags": ["10개 안팎"], "sources": [{ "title": "기사 제목", "outlet": "언론사", "url": "https://...", "date": "YYYY-MM-DD" }], "topics": ["이 편이 다룬 주제를 사건 이름으로 짧게, 1~4개(예: 한준호 행안부 장관 후보자 학력 누락)"], "cover": { "top": "윗줄 12자 이하", "big": "큰 노란 글씨 9자 이하${k === program ? '(두 줄이면 // 로 나눔)' : ''}", "band": "빨간 띠 14자 이하" }${k === program ? ', "thumbnail": { "shot": 썸네일 배경으로 쓸 컷 번호(얼굴 클로즈업 컷. 최근 썸네일과 다른 캐릭터·표정으로: 봉팔만 쓰지 말고 강철 분노, 순덕 할머니 기막힘, 미나 황당 등을 돌려 쓴다) }' : ''} }`).join(', ')} }
- 모든 실존 인물 발언은 brief 에 적은 출처에 실제로 있는 문장이어야 한다. 한 번 더 확인한다.
- 다 끝나면 만든 파일 목록과 각 검사 결과를 한 줄씩 답한다.`
}

function checkAll() {
  const problems = []
  for (const it of P.items) {
    const f = join(dir, `${it.key}.json`)
    if (!existsSync(f)) {
      problems.push(`${rel(f)} 가 없음`)
      continue
    }
    let story
    try {
      story = JSON.parse(readFileSync(f, 'utf8'))
    } catch (e) {
      problems.push(`${rel(f)} JSON 오류: ${e.message}`)
      continue
    }
    const errs = validate(story, it.mode)
    if (story.look !== 'studio') errs.push('look 은 "studio"')
    if (errs.length) problems.push(`${rel(f)} (${it.mode}):\n${errs.slice(0, 25).map((e) => `  - ${e}`).join('\n')}`)
  }
  const mf = join(dir, `${program}-meta.json`)
  if (!existsSync(mf)) problems.push(`${rel(mf)} 가 없음`)
  else {
    try {
      const m = JSON.parse(readFileSync(mf, 'utf8'))
      for (const it of P.items) {
        if (!m[it.key]?.title) problems.push(`${rel(mf)}: ${it.key}.title 이 없음`)
        if (!m[it.key]?.topics?.length) problems.push(`${rel(mf)}: ${it.key}.topics 가 없음(다룬 주제 1~4개)`)
        if (!m[it.key]?.cover?.big) problems.push(`${rel(mf)}: ${it.key}.cover.big 이 없음(썸네일·쇼츠 첫 화면 글씨)`)
        else if ([...m[it.key].cover.big.replace('//', '')].length > 12) problems.push(`${rel(mf)}: ${it.key}.cover.big 이 너무 김(9자 안팎)`)
        if (!Array.isArray(m[it.key]?.sources) || !m[it.key].sources.length) problems.push(`${rel(mf)}: ${it.key}.sources 가 비어 있음`)
      }
    } catch (e) {
      problems.push(`${rel(mf)} JSON 오류: ${e.message}`)
    }
  }
  return problems
}

const TOOLS_FULL = ['WebSearch', 'WebFetch', 'Read', 'Write', 'Edit', 'Glob', 'Bash(node validate.mjs:*)']
const TOOLS_FIX = ['Read', 'Write', 'Edit', 'Bash(node validate.mjs:*)']

console.log(`${P.name} ${P.program} ${date} 대본 쓰기`)
const t0 = Date.now()
const answer = await claudeCode(buildPrompt(), { tools: TOOLS_FULL, turns: Number(process.env.WRITE_TURNS ?? 80) })
console.log(answer.slice(0, 1500))
let problems = checkAll()
for (let round = 1; problems.length && round <= 2; round++) {
  console.log(`\n고칠 곳(${round}차):\n${problems.join('\n')}`)
  await claudeCode(
    `애국 시사극장 대본 파일에 아래 문제가 있다. 파일을 직접 고치고 \`node validate.mjs <파일> <모드>\` 로 다시 검사해 모두 통과시켜라. 내용(사실·출처)은 바꾸지 말고 형식만 맞춘다. 엔진 설명은 prompts/engine.md, 출연진은 prompts/cast.json.\n\n${problems.join('\n')}`,
    { tools: TOOLS_FIX, turns: 40 },
  )
  problems = checkAll()
}
if (problems.length) {
  console.log(`\n대본 검사를 통과하지 못함:\n${problems.join('\n')}`)
  process.exit(1)
}

// 팩트체크: 대본을 쓴 세션과 따로, 새 세션의 Claude 가 모든 사실 주장을 출처 기사와 대조해 고친다.
// (쓴 사람이 스스로 검사하면 같은 착각을 반복한다. 2026-12-07 첫 실행에서 "멘사코리아가 154라고 밝혔다"는
//  잘못된 귀속이 나왔다. 실제로 154 를 밝힌 건 후보자 측 청문회 준비단이었다)
const FC = join(dir, `${program}-factcheck.json`)
// 사람이 확인하지 않으므로 두 번 검사한다. 1차가 고치고, 2차(또 다른 새 세션)가 고친 결과를 다시 처음부터 본다.
// 어느 단계든 결과 파일을 남기지 못하면 한 번 다시 시도하고, 그래도 실패하면 실행을 멈춰 검사 안 된 영상은 올라가지 않게 한다.
const factcheck = (round) => {
  const out = round === 1 ? FC : FC.replace('.json', '-2.json')
  const extra = round === 1 ? '' : `
이 대본은 이미 1차 팩트체커가 한 번 고쳤다(${rel(FC)}). 1차를 믿지 말고 처음부터 다시 검사한다. 특히 1차가 '확인'으로 넘긴 인용문과 귀속을 기사 원문에서 다시 찾는다.`
  return claudeCode(
    `너는 시사 채널 "애국 시사극장"의 팩트체커다. 작가와는 다른 사람이고, 대본이 틀렸다고 가정하고 검사한다. 이 대본은 사람이 보지 않고 바로 유튜브에 올라가므로 네가 마지막 관문이다.${extra}

검사할 파일: ${P.items.map((i) => rel(join(dir, `${i.key}.json`))).join(', ')} 와 ${rel(join(dir, `${program}-meta.json`))}(제목·설명). 취재 메모는 ${rel(join(dir, `${program}-brief.md`))}.

1. 대본의 say·card·headline 과 meta 의 title·description·cover 에서 **사실 주장**을 모두 뽑는다: 숫자, 날짜, 순서, 인용문(따옴표), 그리고 특히 **누가 말했다/밝혔다/제기했다/비판했다(귀속)**.
2. 주장마다 출처 기사를 WebFetch 로 직접 열어 대조한다. 출처가 부족하면 WebSearch 로 다른 언론 보도를 찾는다. 인용문은 기사에 그 문장이 실제로 있는지 글자 그대로 확인한다.
3. 판정: 확인(기사와 일치) / 수정(틀려서 고침) / 삭제(확인할 수 없어 뺌) / 완화(단정 대신 "~라는 보도가 나왔다", "~의혹" 으로 바꿈).
4. 틀린 것은 **대본 파일을 직접 고친다**. 원칙: 기사에서 글자 그대로 찾지 못한 인용문은 따옴표를 빼고 취지로 바꾸거나 삭제한다. 귀속이 확인 안 되면 삭제한다. 실존 인물에 대한 단정, 의혹을 사실처럼 쓴 표현, 출처와 다른 날짜·숫자는 반드시 고친다. 애매하면 보수적으로(빼거나 완화) 처리한다. 의견·풍자 대사(캐릭터의 반응, 비꼼)는 사실 주장이 아니므로 그대로 둔다. 제목·헤드라인을 고치면 대본 흐름과 meta 의 다른 곳(설명·쇼츠 제목)도 맞춘다.
5. 고친 파일은 \`node validate.mjs <파일> <모드>\` 로 다시 검사해 통과시킨다. 모드: ${P.items.map((i) => `${i.key}.json → ${i.mode}`).join(', ')}.
6. 결과를 ${rel(out)} 에 JSON 배열로 쓴다: [{ "file": "news.json", "shot": 컷 번호(1부터, meta 면 0), "claim": "원래 문장", "verdict": "확인|수정|삭제|완화", "fixed": "고친 문장(수정·완화일 때)", "source": "확인한 기사 URL", "note": "한 줄 근거" }]
7. 끝나면 판정별 개수를 한 줄로 답한다.`,
    { tools: ['WebSearch', 'WebFetch', 'Read', 'Write', 'Edit', 'Bash(node validate.mjs:*)'], turns: Number(process.env.FACTCHECK_TURNS ?? 70) },
  ).then(() => out)
}
if (process.env.SKIP_FACTCHECK !== '1') {
  for (const round of [1, 2]) {
    console.log(`\n팩트체크 ${round}차`)
    let out = await factcheck(round)
    if (!existsSync(out) || checkAll().length) {
      console.log(`${round}차 결과 파일이 없거나 형식 오류 → 다시 시도`)
      out = await factcheck(round)
    }
    problems = checkAll()
    if (problems.length) {
      console.log(`\n팩트체크 후 형식 오류:\n${problems.join('\n')}\n검사를 마치지 못해 올리지 않습니다.`)
      process.exit(1)
    }
    if (!existsSync(out)) {
      console.log(`\n${round}차 팩트체크 결과가 없어 올리지 않습니다.`)
      process.exit(1)
    }
    const fc = JSON.parse(readFileSync(out, 'utf8'))
    const n = (v) => fc.filter((x) => x.verdict === v).length
    console.log(`팩트체크 ${round}차: 확인 ${n('확인')}, 수정 ${n('수정')}, 완화 ${n('완화')}, 삭제 ${n('삭제')}`)
  }
}

// meta.json 에 합치고 기록을 남긴다
const pm = JSON.parse(readFileSync(join(dir, `${program}-meta.json`), 'utf8'))
const meta = readMeta(date)
for (const it of P.items) meta[it.key] = { ...(meta[it.key] ?? {}), ...pm[it.key], program, publish: it.publish, comp: it.comp }
meta.usage = { ...(meta.usage ?? {}), [program]: usage }
writeMeta(date, meta)
const hist = loadHistory().filter((x) => !(x.date === date && x.program === program))
for (const it of P.items) hist.push({ date, program, key: it.key, file: rel(join(dir, `${it.key}.json`)), title: meta[it.key].title, topics: meta[it.key].topics ?? [] })
saveHistory(hist)

console.log(`\n대본 완료 (${((Date.now() - t0) / 60000).toFixed(1)}분, ${usage.turns}턴${usage.cost ? `, API 환산 $${usage.cost.toFixed(2)}` : ''})`)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `date=${date}\nprogram=${program}\n`)
