// 승인용 대본 요약(마크다운). GitHub Actions 실행 요약 화면에 붙여 휴대폰으로 읽고 승인한다.
//   node tools/summary.mjs <날짜> <program>
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PROGRAMS, readMeta, storyDir } from '../lib.mjs'

const [date, program] = process.argv.slice(2)
const meta = readMeta(date)
const out = [`# ${PROGRAMS[program].name} ${PROGRAMS[program].program} ${date} 대본 검토`, '', '아래를 읽고 문제가 없으면 실행 화면 위쪽의 **Review deployments → 승인**을 누르세요. 승인하면 음성·렌더·업로드가 시작됩니다.', '']
// 팩트체크 결과: 고친 것·뺀 것을 맨 위에(사람이 꼭 봐야 할 것부터)
const fcFile = join(storyDir(date), `${program}-factcheck.json`)
if (existsSync(fcFile)) {
  const fc = JSON.parse(readFileSync(fcFile, 'utf8'))
  const n = (v) => fc.filter((x) => x.verdict === v).length
  out.push(`## 🔍 팩트체크: 확인 ${n('확인')} · 수정 ${n('수정')} · 완화 ${n('완화')} · 삭제 ${n('삭제')}`, '')
  const changed = fc.filter((x) => x.verdict !== '확인')
  if (changed.length) {
    out.push('| 판정 | 원래 문장 | 고친 문장 | 근거 |', '|---|---|---|---|')
    const esc = (t) => String(t ?? '').replace(/\|/g, '/').replace(/\n/g, ' ')
    for (const x of changed) out.push(`| ${x.verdict} | ${esc(x.claim)} | ${esc(x.fixed)} | ${x.source ? `[출처](${x.source}) ` : ''}${esc(x.note)} |`)
    out.push('')
  }
  out.push('<details><summary>확인된 주장 전체</summary>', '', ...fc.filter((x) => x.verdict === '확인').map((x) => `- ${x.claim} ${x.source ? `([출처](${x.source}))` : ''}`), '', '</details>', '')
} else out.push('> ⚠️ 팩트체크 결과가 없습니다. 출처를 직접 확인하세요.', '')
for (const it of PROGRAMS[program].items) {
  const f = join(storyDir(date), `${it.key}.json`)
  if (!existsSync(f)) continue
  const st = JSON.parse(readFileSync(f, 'utf8'))
  const m = meta[it.key] ?? {}
  out.push(`## ${it.key} · 공개 ${it.publish} · ${m.title ?? st.title}`, '')
  if (m.description) out.push(`> ${m.description.replace(/\n/g, '\n> ')}`, '')
  if (m.sources?.length) out.push('**출처**', ...m.sources.map((s) => `- [${s.outlet ? `${s.outlet}: ` : ''}${s.title}](${s.url}) ${s.date ?? ''}`), '')
  out.push('<details><summary>대본 펼치기</summary>', '')
  let hl = ''
  for (const s of st.shots) {
    if (s.headline && s.headline !== hl) {
      hl = s.headline
      out.push(``, `**📺 ${hl}**`)
    }
    const who = st.cast?.[s.speaker]?.name ?? s.speaker
    out.push(`- **${who}**: ${s.say}${s.card ? `  \n  🪧 _${s.card}_` : ''}`)
  }
  out.push('', '</details>', '')
}
console.log(out.join('\n'))
