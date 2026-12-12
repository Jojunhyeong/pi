import React from 'react'
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { LookCtx } from './style'
import { Actor } from './Actor'
import { SetScene } from './sets'
import { FloorProp } from './items'
import { CameraRig } from './camera'
import { cameraFor, poseAt, shotAt, type Timeline } from './story'
import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// 스튜디오 화풍: 실내 반사광 환경맵(피부·구두·안경에 자연스러운 반사)
const StudioEnv: React.FC = () => {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    const pm = new PMREMGenerator(gl)
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    ;(scene as any).environmentIntensity = 0.45
    return () => {
      scene.environment = null
      env.dispose()
      pm.dispose()
    }
  }, [gl, scene])
  return null
}

const FONT = "'Noto Sans CJK KR', 'Noto Color Emoji', sans-serif"

// 화면 가운데 큰 자막(눕스토리식: 흰 글씨 + 굵은 검은 테두리, 두세 어절씩)
const Caption: React.FC<{ text: string; s: number; age: number }> = ({ text, s, age }) => (
  <div
    style={{
      position: 'absolute',
      top: '58%',
      left: 0,
      right: 0,
      textAlign: 'center',
      fontFamily: FONT,
      fontWeight: 900,
      fontSize: 104 * s,
      color: '#ffffff',
      WebkitTextStroke: `${16 * s}px #000`,
      paintOrder: 'stroke fill',
      letterSpacing: -2 * s,
      transform: `scale(${age < 3 ? 0.9 + age * 0.035 : 1})`,
      padding: `0 ${40 * s}px`,
      wordBreak: 'keep-all',
      lineHeight: 1.15,
    }}
  >
    {text}
  </div>
)

// 맨 위 작은 설명 글
// 상단 훅 문구: 첫 줄은 노랗고 크게, 둘째 줄은 흰색
const TopText: React.FC<{ text: string; s: number }> = ({ text, s }) => {
  const [first, ...rest] = text.split('\n')
  const line = (t: string, color: string, size: number) => (
    <div style={{ color, fontSize: size * s, WebkitTextStroke: `${10 * s}px #000`, paintOrder: 'stroke fill', lineHeight: 1.15 }}>{t}</div>
  )
  return (
    <div style={{ position: 'absolute', top: 150 * s, left: 40 * s, right: 40 * s, textAlign: 'center', fontFamily: FONT, fontWeight: 900 }}>
      {line(first, '#ffe066', 64)}
      {rest.length ? line(rest.join(' '), '#ffffff', 50) : null}
    </div>
  )
}

// 뉴스·토크쇼용 아래 띠 자막: 말하는 사람 이름 + 대사 덩어리
const BarCaption: React.FC<{ text: string; name?: string; s: number; lift: boolean }> = ({ text, name, s, lift }) => (
  <div style={{ position: 'absolute', left: 0, right: 0, bottom: (lift ? 190 : 70) * s, display: 'flex', justifyContent: 'center', fontFamily: FONT }}>
    <div style={{ background: 'rgba(10,12,20,0.78)', color: '#fff', fontWeight: 800, fontSize: 52 * s, lineHeight: 1.25, padding: `${12 * s}px ${30 * s}px`, borderRadius: 10 * s, maxWidth: '82%', textAlign: 'center', wordBreak: 'keep-all' }}>
      {name ? <span style={{ color: '#ffd43b', marginRight: 16 * s }}>{name}</span> : null}
      {text}
    </div>
  </div>
)

// 뉴스 하단 헤드라인 띠
// 주의: transform·opacity 애니메이션을 주면 크롬 합성 버그로 화면 위쪽에 검은 띠가 생긴다(2026-12-07 확인). 움직임 없이 그린다
const Headline: React.FC<{ text: string; color: string; s: number; age: number }> = ({ text, color, s }) => (
  <div style={{ position: 'absolute', left: 0, right: 0, bottom: 40 * s, fontFamily: FONT, display: 'flex' }}>
    <div style={{ background: color, color: '#fff', fontWeight: 900, fontSize: 40 * s, padding: `${14 * s}px ${26 * s}px` }}>속보</div>
    <div style={{ flex: 1, background: '#ffffff', color: '#111', fontWeight: 900, fontSize: 44 * s, padding: `${12 * s}px ${28 * s}px`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text}</div>
  </div>
)

// 가운데 큰 카드: 인용문·숫자 강조
const Card: React.FC<{ text: string; color: string; s: number; age: number }> = ({ text, color, s, age }) => (
  <div style={{ position: 'absolute', top: '16%', left: '10%', right: '10%', display: 'flex', justifyContent: 'center', fontFamily: FONT }}>
    <div style={{ background: 'rgba(255,255,255,0.96)', borderLeft: `${14 * s}px solid ${color}`, color: '#111', fontWeight: 900, fontSize: 60 * s, lineHeight: 1.3, padding: `${26 * s}px ${36 * s}px`, borderRadius: 8 * s, textAlign: 'center', wordBreak: 'keep-all', boxShadow: '0 10px 40px rgba(0,0,0,.35)' }}>{text}</div>
  </div>
)

// 채널 시그니처: 「내로남불 지수」 도장. 움직이면 크롬 합성 버그가 나므로 기울기만 주고 고정(나타날 때 쿵 소리는 sfx thud)
const Stamp: React.FC<{ score: number; what?: string; s: number }> = ({ score, what, s }) => {
  const n = Math.max(1, Math.min(5, Math.round(score)))
  const red = '#d62828'
  return (
    <div style={{ position: 'absolute', top: '30%', left: 0, right: 0, display: 'flex', justifyContent: 'center', fontFamily: FONT }}>
      <div style={{ transform: 'rotate(-9deg)', border: `${12 * s}px solid ${red}`, borderRadius: 28 * s, padding: `${18 * s}px ${44 * s}px`, background: 'rgba(255,250,235,0.93)', textAlign: 'center', boxShadow: '0 12px 40px rgba(0,0,0,.4)' }}>
        <div style={{ color: red, fontWeight: 900, fontSize: 54 * s, letterSpacing: 4 * s }}>내로남불 지수</div>
        <div style={{ color: red, fontWeight: 900, fontSize: 104 * s, lineHeight: 1.1, letterSpacing: 6 * s }}>{'★'.repeat(n)}<span style={{ opacity: 0.22 }}>{'★'.repeat(5 - n)}</span></div>
        {what ? <div style={{ color: '#222', fontWeight: 800, fontSize: 38 * s, marginTop: 6 * s, wordBreak: 'keep-all' }}>{what}</div> : null}
      </div>
    </div>
  )
}

// 왼쪽 위 프로그램 이름표 + 오른쪽 위 AI 표시
const Bug: React.FC<{ name?: string; color: string; s: number }> = ({ name, color, s }) => (
  <div style={{ position: 'absolute', top: 36 * s, left: 40 * s, right: 40 * s, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontFamily: FONT }}>
    <div style={{ background: name ? color : 'transparent', color: '#fff', fontWeight: 900, fontSize: 34 * s, padding: `${8 * s}px ${18 * s}px`, borderRadius: 6 * s }}>{name ?? ''}</div>
    <div style={{ background: 'rgba(0,0,0,0.55)', color: '#fff', fontWeight: 700, fontSize: 24 * s, padding: `${6 * s}px ${14 * s}px`, borderRadius: 6 * s }}>AI 생성 · 캐리커처 풍자</div>
  </div>
)

export const StoryVideo: React.FC<{ timeline: Timeline }> = ({ timeline }) => {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = frame / fps
  const s = Math.min(width, height) / 1080
  const { shot, lt } = shotAt(timeline, t)
  const cam = cameraFor(shot, lt, shot.dur, timeline.cast)
  const chunk = shot.chunks.find((c) => lt >= c.start && lt < c.end)
  const color = timeline.show?.color ?? '#e03131'
  // 헤드라인은 바뀔 때까지 이어진다
  const idx = timeline.shots.indexOf(shot)
  let hl: { text: string; from: number } | null = null
  for (let i = idx; i >= 0; i--) if (timeline.shots[i].headline !== undefined) { hl = timeline.shots[i].headline ? { text: timeline.shots[i].headline!, from: timeline.shots[i].start } : null; break }
  const bar = timeline.captions === 'bar'
  const speakerName = timeline.mode === 'dialogue' && shot.speaker ? timeline.cast[shot.speaker]?.name : undefined

  return (
    <AbsoluteFill style={{ background: shot.set === 'void' ? 'transparent' : '#000' }}>
      <ThreeCanvas width={width} height={height} shadows={timeline.fast ? true : "soft"} camera={{ fov: height > width ? 50 : 38, near: 0.1, far: 120 }}>
       <LookCtx.Provider value={timeline.look === 'plastic' || timeline.look === 'studio' ? timeline.look : 'pixel'}>
        {timeline.look === 'studio' ? <StudioEnv /> : null}
        <CameraRig pos={cam.pos} look={cam.look} />
        <SetScene set={shot.set} time={shot.time} snow={shot.weather === 'snow'} t={t} />
        {(shot.props ?? []).map((p, i) => (
          <FloorProp key={i} prop={p} t={t} p={lt / Math.max(0.01, shot.dur)} />
        ))}
        {shot.actors.map((a) => {
          const who = timeline.cast[a.id]
          if (!who) return null
          const pose = poseAt(a, lt, shot.dur)
          // 목소리가 나뉜 컷: 말하는 배우는 자기 대사 구간에만 입을 움직인다
          if (shot.talkSpans && a.id === shot.speaker) pose.talking = shot.talkSpans.some(([s0, s1]) => lt >= s0 && lt < s1)
          return <Actor key={a.id} id={a.id} who={who} pose={pose} t={t} />
        })}
        {(timeline.look === 'plastic' || timeline.look === 'studio') && shot.set !== 'void' && !timeline.fast ? (
          <EffectComposer multisampling={0}>
            <Bloom luminanceThreshold={0.85} intensity={0.35} mipmapBlur />
            <Vignette offset={0.3} darkness={0.35} />
          </EffectComposer>
        ) : null}
       </LookCtx.Provider>
      </ThreeCanvas>
      {timeline.top && !timeline.clean ? <TopText text={timeline.top} s={s} /> : null}
      {!timeline.clean && timeline.show ? <Bug name={timeline.show.name} color={color} s={s} /> : null}
      {!timeline.clean && shot.stamp ? <Stamp score={shot.stamp.score} what={shot.stamp.what} s={s} /> : null}
      {!timeline.clean && shot.card && !shot.stamp ? <Card text={shot.card} color={color} s={s} age={Math.round(lt * fps)} /> : null}
      {!timeline.clean && hl ? <Headline text={hl.text} color={color} s={s} age={Math.round((t - hl.from) * fps)} /> : null}
      {chunk && !timeline.clean && !bar ? <Caption key={chunk.start} text={chunk.text} s={s} age={Math.round((lt - chunk.start) * fps)} /> : null}
      {chunk && !timeline.clean && bar ? <BarCaption text={chunk.text} name={speakerName} s={s} lift={!!hl} /> : null}
      {(timeline.music ?? []).map((m, i) => {
        const from = Math.round(m.start * fps)
        const dur = Math.max(1, Math.round((m.end - m.start) * fps))
        const fade = Math.min(12, dur / 3)
        return (
          <Sequence key={`m${i}`} from={from} durationInFrames={dur} layout="none">
            <Audio src={staticFile(`audio/music-${m.mood}.wav`)} loop volume={(f) => 0.13 * Math.min(1, f / fade, (dur - f) / fade)} />
          </Sequence>
        )
      })}
      {timeline.shots.map((sh, i) => sh.sfx ? (
        <Sequence key={`s${i}`} from={Math.round(sh.start * fps)} durationInFrames={Math.round(1.2 * fps)} layout="none">
          <Audio src={staticFile(`audio/sfx-${sh.sfx}.wav`)} volume={0.55} />
        </Sequence>
      ) : null)}
      {timeline.shots.map((sh, i) => sh.audio ? (
        <Sequence key={i} from={Math.round(sh.start * fps)} durationInFrames={Math.max(1, Math.round(sh.dur * fps))} layout="none">
          <Audio src={staticFile(sh.audio)} />
        </Sequence>
      ) : null)}
    </AbsoluteFill>
  )
}
