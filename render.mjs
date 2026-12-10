// 나눠서 렌더하기: 긴 영상을 프레임 조각으로 쪼개 여러 서버에서 동시에 렌더한 뒤 이어 붙인다.
// GitHub Actions(공개 레포)는 서버 여러 대를 동시에 무료로 쓸 수 있어서, 8분짜리 롱폼도 20~30분이면 끝난다.
//
//   node render.mjs plan  --program news --date 2026-12-08   음성(TTS)·시간표를 만들고 조각 목록(JSON)을 낸다
//   node render.mjs chunk --key news --idx 3 --date ...       조각 하나(소리 없는 영상) → out/chunks/news-003.mp4
//   node render.mjs join  --program news --date ...           조각 이어 붙이기 + 소리 입히기 + 음량 맞추기 → out/<날짜>-<key>.mp4
// 조각 크기: CHUNK_FRAMES(기본 1800 = 1분)
import { renderMedia, selectComposition } from '@remotion/renderer'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { browserExecutable, buildTimeline, chromiumOptions, serveUrl } from './make.mjs'
import { PROGRAMS, readMeta, ROOT, showDate, storyDir } from './lib.mjs'
import { endCard, shortCover, styleFor } from './tools/cover.mjs'

const args = process.argv.slice(2)
const cmd = args[0]
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
const program = opt('--program', 'news')
const date = showDate(program, opt('--date', ''))
const OUT = join(ROOT, 'out')
const TL = (key) => join(OUT, `${date}-${key}.timeline.json`)
const CHUNK = Number(process.env.CHUNK_FRAMES ?? 1800)
// 쇼츠는 세로 1080×1920 이라 한 프레임이 롱폼(720p)보다 3배쯤 무겁다 → 15초씩 더 잘게 나눈다
const SHORT_CHUNK = Number(process.env.SHORT_CHUNK_FRAMES ?? 450)
mkdirSync(join(OUT, 'chunks'), { recursive: true })

const compId = (tl) => (tl.long ? 'StoryLong' : 'Story')

async function comp(tl) {
  const url = await serveUrl(tl)
  const composition = await selectComposition({ serveUrl: url, id: compId(tl), inputProps: { timeline: tl }, browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions() })
  return { url, composition }
}

if (cmd === 'plan') {
  const P = PROGRAMS[program]
  const chunks = []
  for (const it of P.items) {
    const f = join(storyDir(date), `${it.key}.json`)
    if (!existsSync(f)) {
      console.log(`${it.key}: 대본 없음, 건너뜀`)
      continue
    }
    console.log(`${it.key} 음성`)
    const tl = await buildTimeline(JSON.parse(readFileSync(f, 'utf8')))
    tl.long = it.comp === 'long'
    tl.key = it.key
    writeFileSync(TL(it.key), JSON.stringify(tl))
    const size = tl.long ? CHUNK : SHORT_CHUNK
    tl.chunk = size
    writeFileSync(TL(it.key), JSON.stringify(tl))
    const frames = Math.ceil(tl.total * tl.fps)
    const n = Math.max(1, Math.ceil(frames / size))
    for (let i = 0; i < n; i++) chunks.push({ key: it.key, idx: i, from: i * size, to: Math.min(frames, (i + 1) * size) - 1 })
    console.log(`  길이 ${(tl.total / 60).toFixed(1)}분, ${frames}프레임 → ${n}조각`)
  }
  writeFileSync(join(OUT, 'chunks.json'), JSON.stringify(chunks))
  console.log(`조각 ${chunks.length}개`)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `chunks=${JSON.stringify(chunks)}\n`)
} else if (cmd === 'chunk') {
  const key = opt('--key')
  const idx = Number(opt('--idx'))
  const tl = JSON.parse(readFileSync(TL(key), 'utf8'))
  const c = JSON.parse(readFileSync(join(OUT, 'chunks.json'), 'utf8')).find((x) => x.key === key && x.idx === idx)
  const { url, composition } = await comp(tl)
  const output = join(OUT, 'chunks', `${key}-${String(idx).padStart(3, '0')}.mp4`)
  const t0 = Date.now()
  let last = -1
  // 브라우저가 가끔 'Timed out evaluating page function' 으로 멈춘다(2026-12-11) → 조각 하나는 3번까지 다시 해 본다
  for (let attempt = 1; ; attempt++) {
    try {
      await renderMedia({
        composition, serveUrl: url, codec: 'h264', outputLocation: output, inputProps: { timeline: tl },
        browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions(), timeoutInMilliseconds: 120_000,
        concurrency: Number(process.env.CONCURRENCY ?? 2), frameRange: [c.from, c.to], muted: true,
        onProgress: ({ progress }) => {
          const p = Math.floor(progress * 10)
          if (p !== last) { last = p; console.log(`  ${key}#${idx} ${p * 10}%`) }
        },
      })
      break
    } catch (e) {
      if (attempt >= 3) throw e
      console.log(`  ${key}#${idx} ${attempt}번째 실패, 다시 시도: ${e.message.split('\n')[0]}`)
      last = -1
    }
  }
  console.log(`${output} (${c.to - c.from + 1}프레임, ${((Date.now() - t0) / 1000).toFixed(0)}초)`)
} else if (cmd === 'join') {
  for (const it of PROGRAMS[program].items) {
    if (!existsSync(TL(it.key))) continue
    const tl = JSON.parse(readFileSync(TL(it.key), 'utf8'))
    const parts = readdirSync(join(OUT, 'chunks')).filter((f) => f.startsWith(`${it.key}-`) && /^.+-\d{3}\.mp4$/.test(f) && f.slice(0, -8) === it.key).sort()
    const want = Math.ceil(Math.ceil(tl.total * tl.fps) / (tl.chunk ?? CHUNK))
    if (parts.length !== want) {
      console.log(`${it.key}: 조각이 모자람(${parts.length}/${want}), 건너뜀`)
      continue
    }
    // 소리만 따로 렌더(빠르다) → 영상 조각 이어 붙이기 → 소리 입히고 음량 -14 LUFS
    const { url, composition } = await comp(tl)
    const audio = join(OUT, `${date}-${it.key}.aac`)
    await renderMedia({ composition, serveUrl: url, codec: 'aac', outputLocation: audio, inputProps: { timeline: tl }, browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions() })
    const list = join(OUT, `${it.key}-list.txt`)
    writeFileSync(list, parts.map((p) => `file '${join(OUT, 'chunks', p)}'`).join('\n'))
    const video = join(OUT, `${date}-${it.key}.video.mp4`)
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video])
    const output = join(OUT, `${date}-${it.key}.mp4`)
    // 덧씌우기: 쇼츠는 첫 3초 훅 글씨(넘기지 않게), 롱폼은 마지막 7초 구독·좋아요·알림 띠
    const cover = readMeta(date)[it.key]?.cover
    const width = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', video]).toString().trim())
    const vf = it.comp === 'long' ? endCard(tl.total, it.key, width) : shortCover(cover, it.key, 'lt(t,3)', styleFor(date, it.key, false))
    const vcodec = vf ? ['-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', video, '-i', audio, '-map', '0:v', '-map', '1:a', ...vcodec, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', output])
    console.log(`${output} (${parts.length}조각, ${(tl.total / 60).toFixed(1)}분)`)
  }
} else {
  console.log('쓰는 법: node render.mjs plan|chunk|join ...')
  process.exit(1)
}
