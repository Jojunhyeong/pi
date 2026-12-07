// 음성 → 렌더 → 업로드(예약 공개). write.mjs 가 만든 대본을 쓴다.
//   node run.mjs --program news --date 2026-12-08
//   node run.mjs --program talk                       오늘(또는 시각에 따라 다음 날) 방송분
//   --no-upload    렌더까지만(out/ 에 mp4)
//   --private      예약 없이 비공개로만 올리기(직접 보고 공개)
//   --publish-now  바로 공개(시험용)
// 이미 올린 편은 건너뛴다(같은 날짜로 다시 돌려도 안전). 한 편이 실패해도 나머지는 계속 만들고 끝에 실패로 끝낸다.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildTimeline, renderStills, renderTimeline } from './make.mjs'
import { setThumbnail, uploadVideo, videoStats } from './upload.mjs'
import { PROGRAMS, ROOT, loadHistory, readMeta, saveHistory, showDate, storyDir, writeMeta } from './lib.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
const program = opt('--program', 'news')
const P = PROGRAMS[program]
if (!P) {
  console.log(`--program 은 ${Object.keys(PROGRAMS).join('|')}`)
  process.exit(1)
}
const date = showDate(program, opt('--date', ''))
const dir = storyDir(date)
const upload = !args.includes('--no-upload')
const privateOnly = args.includes('--private')
const publicNow = args.includes('--publish-now')
const prebuilt = args.includes('--prebuilt') // render.mjs 로 나눠 렌더한 결과(out/<날짜>-<key>.mp4)를 그대로 올린다
const FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'

const FOOTER = `

※ 이 영상은 실제 보도를 바탕으로 한 시사 풍자·논평입니다. 등장하는 캐릭터(봉팔·미나·강철·순덕 할머니·곽갑수)는 모두 가상의 인물이며, 영상과 음성은 AI 도구로 만들었습니다. 실존 인물의 발언은 아래 출처의 보도를 인용했습니다.`

// 방송 날짜의 한국 시각 → UTC ISO. 이미 지났으면(15분 이내 포함) 지금부터 25분 뒤 + 편마다 30분 간격으로 당긴다
function publishTime(hhmm, k) {
  const at = Date.parse(`${date}T${hhmm}:00+09:00`)
  const t = at < Date.now() + 15 * 60_000 ? Date.now() + (25 + k * 30) * 60_000 : at
  return new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function description(m) {
  const src = (m.sources ?? []).map((s) => `- ${s.outlet ? `${s.outlet}, ` : ''}${s.title}${s.date ? ` (${s.date})` : ''}\n  ${s.url}`).join('\n')
  const tags = (m.tags ?? []).slice(0, 3).map((t) => `#${t.replace(/\s/g, '')}`).join(' ')
  return `${m.description ?? ''}\n\n📰 출처\n${src}${FOOTER}\n\n${tags}`
}

function glitchCheck(mp4) {
  try {
    console.log('  ' + execFileSync('python3', ['-B', join(ROOT, 'tools', 'find-glitches.py'), mp4]).toString().trim())
  } catch (e) {
    console.log(`  깨진 프레임 검사를 건너뜀: ${e.message.split('\n')[0]}`)
  }
}

// 롱폼 썸네일: 고른 컷 한 장(자막 없이) + 굵은 글씨
async function makeThumbnail(timeline, thumb, key) {
  const shot = Math.min(Math.max(1, thumb?.shot ?? 1), timeline.shots.length)
  const [png] = await renderStills({ ...timeline, clean: true }, { long: true, shots: [shot], prefix: join(ROOT, 'out', `${date}-${key}-thumb`) })
  const out = join(ROOT, 'out', `${date}-${key}-thumbnail.png`)
  const textFile = join(ROOT, 'out', `${date}-${key}-thumb.txt`)
  writeFileSync(textFile, (thumb?.text ?? '').slice(0, 16))
  const font = existsSync(FONT) ? `fontfile=${FONT}:` : ''
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', png, '-vf',
    `scale=1280:720,drawtext=${font}textfile=${textFile}:fontcolor=#ffe066:fontsize=118:borderw=14:bordercolor=black:x=(w-text_w)/2:y=h-text_h-56`, out])
  return out
}

// 조회수를 기록에 적어 두면 다음 대본이 참고한다
async function refreshViews() {
  const h = loadHistory()
  const since = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10)
  const recent = h.filter((x) => x.videoId && x.date >= since)
  if (!recent.length) return
  try {
    const views = await videoStats(recent.map((x) => x.videoId))
    for (const x of recent) {
      if (views[x.videoId] === undefined) continue
      x.views = views[x.videoId]
      x.viewsAge = Math.max(0, Math.round((Date.now() - Date.parse(`${x.date}T00:00:00+09:00`)) / 86400_000))
    }
    saveHistory(h)
    console.log(`조회수 갱신 ${recent.length}편`)
  } catch (e) {
    console.log(`조회수를 못 받음: ${e.message}`)
  }
}

if (upload) await refreshViews()
const t0 = Date.now()
const done = []
const failures = []
for (const [k, it] of P.items.entries()) {
  const file = join(dir, `${it.key}.json`)
  const meta = readMeta(date)
  const m = meta[it.key] ?? {}
  if (upload && m.videoId) {
    console.log(`${it.key}: 이미 올림(https://youtu.be/${m.videoId}), 건너뜀`)
    continue
  }
  if (!existsSync(file)) {
    console.log(`${it.key}: 대본 없음(${file}), 건너뜀`)
    failures.push(it.key)
    continue
  }
  try {
    const long = it.comp === 'long'
    let tl, mp4
    if (prebuilt) {
      mp4 = join(ROOT, 'out', `${date}-${it.key}.mp4`)
      const tf = join(ROOT, 'out', `${date}-${it.key}.timeline.json`)
      if (!existsSync(mp4) || !existsSync(tf)) throw new Error(`나눠 렌더한 결과가 없음: ${mp4}`)
      tl = JSON.parse(readFileSync(tf, 'utf8'))
      console.log(`${it.key}: 렌더된 영상 사용(${(tl.total / 60).toFixed(1)}분)`)
    } else {
      console.log(`${it.key} 음성·렌더`)
      tl = await buildTimeline(JSON.parse(readFileSync(file, 'utf8')))
      console.log(`  길이 ${(tl.total / 60).toFixed(1)}분`)
      mp4 = await renderTimeline(tl, { long, output: join(ROOT, 'out', `${date}-${it.key}.mp4`) })
    }
    glitchCheck(mp4)
    m.seconds = tl.total
    m.rendered = new Date().toISOString() // 렌더 끝(업로드 안 하는 모드에선 이걸로 '끝'을 친다)
    if (upload) {
      const v = await uploadVideo(mp4, {
        title: m.title ?? tl.title,
        description: description(m) + (long ? '' : '\n#shorts'),
        tags: [...(m.tags ?? []), ...(long ? [] : ['shorts'])],
        publishAt: privateOnly ? undefined : publishTime(it.publish, k),
        short: !long,
        publicNow,
      })
      // 올린 즉시 기록한다(썸네일에서 실패해도 다시 돌릴 때 같은 영상을 두 번 올리지 않게)
      m.videoId = v.id
      meta[it.key] = m
      writeMeta(date, meta)
      if (long) {
        try {
          await setThumbnail(v.id, await makeThumbnail(tl, m.thumbnail, it.key))
        } catch (e) {
          console.log(`${it.key} 썸네일 실패(영상은 올라감): ${e.message}`)
          failures.push(`${it.key}-thumbnail`)
        }
      }
      const hist = loadHistory()
      const h = hist.find((x) => x.date === date && x.key === it.key)
      if (h) {
        h.videoId = v.id
        saveHistory(hist)
      }
      done.push(`${it.key}: https://youtu.be/${v.id}`)
      if (it.key === 'talk') done.push('할 일(1분): 유튜브 스튜디오 → 이 영상 → 공개 설정 → "최초 공개로 설정" 체크(슈퍼챗을 받으려면)')
    }
    meta[it.key] = m
    writeMeta(date, meta)
  } catch (e) {
    console.log(`${it.key} 실패: ${e.stack ?? e}`)
    failures.push(it.key)
  }
}

console.log(`\n${done.join('\n')}\n끝 (${((Date.now() - t0) / 60000).toFixed(1)}분)`)
if (failures.length) {
  console.log(`실패: ${failures.join(', ')} — 같은 날짜로 다시 돌리면 올린 편은 건너뛰고 나머지만 만든다`)
  process.exit(1)
}
