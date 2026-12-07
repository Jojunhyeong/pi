#!/usr/bin/env node
// 시험용 가짜 Claude Code: 실제 검색·작문 없이 검사를 통과하는 샘플 대본과 meta 를 쓴다.
// 파이프라인(대본 → 검토 요약 → 렌더 → 업로드)을 키 없이 끝까지 돌려 볼 때만 쓴다.
//   CLAUDE_BIN=tools/fake-claude.mjs node write.mjs --program news --date 2099-01-01
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const prompt = readFileSync(0, 'utf8')
const cast = JSON.parse(readFileSync(join(ROOT, 'prompts/cast.json'), 'utf8'))
const files = [...prompt.matchAll(/stories\/(\d{4}-\d{2}-\d{2})\/([a-z0-9-]+)\.json/g)].map((m) => ({ date: m[1], key: m[2] }))
const uniq = [...new Map(files.map((f) => [f.key, f])).values()]
const program = prompt.includes('## 오늘 할 일: 저녁') ? 'talk' : 'news'
const date = uniq[0]?.date
if (date && prompt.includes('팩트체커')) {
  const prog = prompt.includes('talk.json') && !prompt.includes('news.json') ? 'talk' : 'news'
  writeFileSync(join(ROOT, prompt.match(/결과를 (stories\/\S+?\.json) 에/)?.[1] ?? `stories/${date}/${prog}-factcheck.json`), JSON.stringify([
    { file: `${prog}.json`, shot: 2, claim: '멘사코리아는 154라고 밝혔습니다.', verdict: '수정', fixed: '후보자 측 청문회 준비단은 154라고 밝혔습니다.', source: 'https://example.com/a', note: '154는 준비단 발표' },
    { file: `${prog}.json`, shot: 1, claim: '4선 의원 13명 초청', verdict: '확인', source: 'https://example.com/b', note: '' },
  ]))
  console.log(JSON.stringify({ type: 'result', is_error: false, result: '확인 1, 수정 1', num_turns: 1 }))
  process.exit(0)
}
if (!date || !prompt.includes('# 채널 바이블')) {
  console.log(JSON.stringify({ type: 'result', is_error: false, result: '고칠 것 없음', num_turns: 1 }))
  process.exit(0)
}
const dir = join(ROOT, 'stories', date)
mkdirSync(dir, { recursive: true })

const LINES = ['오늘 아침 소식 전해드립니다. 국회에서 예산안 논의가 이어졌습니다.', '작년에 하신 말씀과 올해 말씀이 정반대라는 지적이 나왔습니다.', '숫자로 보면 이렇습니다. 증가분만 꽤 큰 규모입니다.', '상대측은 꼭 필요한 예산이라는 입장입니다.', '그런데 시청자 여러분, 이 대목은 한번 따져봐야겠죠.', '아이고, 장바구니 물가부터 좀 챙겨 주이소.']
function story(mode) {
  const talk = mode === 'talk'
  const n = mode === 'clip' ? 10 : talk ? 172 : 90
  const speakers = talk ? ['bongpal', 'gangcheol', 'sunduk', 'mina'] : ['bongpal', 'mina']
  const seats = { bongpal: [-3.6, 0.8, 60], gangcheol: [-1.2, -0.4, 20], sunduk: [1.2, -0.4, -20], mina: [3.6, 0.8, -60] }
  const desk = { bongpal: [-1.6, 0.6, 0], mina: [1.6, 0.6, 0] }
  const shots = Array.from({ length: n }, (_, i) => {
    const sp = speakers[i % speakers.length]
    const actors = speakers.map((id) => {
      const [x, z, face] = talk ? seats[id] : desk[id]
      return { id, at: [x, z], face, ...(talk ? { sit: true } : {}), ...(id === sp ? { talk: true } : {}) }
    })
    return {
      say: LINES[i % LINES.length],
      speaker: sp,
      set: talk ? 'talkshow' : 'newsdesk',
      cam: i % 5 === 0 ? 'wide' : `close:${sp}`,
      ...(i === 0 ? { music: 'tense' } : {}),
      ...(!talk && i % 15 === 0 ? { headline: `시험 헤드라인 ${i / 15 + 1}` } : {}),
      ...(i % 9 === 4 ? { card: '작년: "반대" → 올해: "찬성"' } : {}),
      actors,
    }
  })
  return { title: `시험 대본 ${mode}`, mode: 'dialogue', look: 'studio', captions: mode === 'clip' ? 'big' : 'bar', show: { name: '애국 시사극장', color: '#c8102e' }, cast, shots }
}
const meta = {}
for (const f of uniq) {
  if (f.key.endsWith('-meta')) continue
  const mode = f.key.includes('clip') ? 'clip' : f.key
  writeFileSync(join(dir, `${f.key}.json`), JSON.stringify(story(mode), null, 1))
  meta[f.key] = { title: `시험 ${f.key}`, description: '시험용 설명입니다.', tags: ['시험'], topics: ['시험 주제'], cover: { top: '윗줄', big: '큰 글씨?', band: '빨간 띠' }, sources: [{ title: '시험 기사', outlet: '시험일보', url: 'https://example.com', date }], ...(f.key === program ? { thumbnail: { shot: 2, text: '시험 썸네일' } } : {}) }
}
writeFileSync(join(dir, `${program}-brief.md`), '# 시험 취재 메모\n')
writeFileSync(join(dir, `${program}-meta.json`), JSON.stringify(meta, null, 1))
console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'WebSearch', input: { query: '오늘 국회 예산안' } }, { type: 'tool_use', name: 'Write', input: { file_path: join(dir, 'news.json') } }] } }))
console.log(JSON.stringify({ type: 'result', is_error: false, result: `가짜 대본 ${Object.keys(meta).join(', ')}`, num_turns: 1, total_cost_usd: 0 }))
