// 어른 시사 풍자용 캐리커처 배우(화풍 look: 'studio').
// 큰 머리·과장된 코와 눈썹·정장 차림. 블록 배우(Actor.tsx)와 같은 Pose 를 받으니 대본·카메라·자세 계산은 그대로 쓴다.
// 사람만 그린다(동물은 Actor.tsx 가 그린다). 모든 모양은 매끈한 기하 도형 + 물리 기반 재질.
import React, { useMemo } from 'react'
import { LatheGeometry, Shape, ShapeGeometry, Vector2 } from 'three'
import { Item } from './items'
import type { CastMember, Mood, Pose } from './story'

const SKIN = { roughness: 0.58, sheen: 0.35, sheenRoughness: 0.6, clearcoat: 0.04 }

// 얼굴 표정 값: 눈썹 기울기·높이, 눈꺼풀, 입꼬리, 기본 입 벌림
interface Face { browTilt: number; browY: number; lid: number; smile: number; open: number; wide: number }
const FACES: Record<Mood, Face> = {
  normal: { browTilt: 0, browY: 0, lid: -0.62, smile: 0.25, open: 0, wide: 1 },
  happy: { browTilt: -0.12, browY: 0.03, lid: -0.35, smile: 1, open: 0.15, wide: 1.15 },
  sad: { browTilt: -0.38, browY: 0.02, lid: -0.2, smile: -0.8, open: 0, wide: 0.9 },
  shock: { browTilt: -0.05, browY: 0.09, lid: -1.15, smile: -0.2, open: 0.75, wide: 0.75 },
  cry: { browTilt: -0.45, browY: 0.02, lid: 0.05, smile: -1, open: 0.35, wide: 1 },
  angry: { browTilt: 0.42, browY: -0.05, lid: -0.15, smile: -0.7, open: 0.2, wide: 1.05 },
  sleep: { browTilt: 0, browY: -0.02, lid: Math.PI / 2, smile: 0, open: 0, wide: 0.9 },
}

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')}`
}
const hashOf = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)

// 몸통: 허리에서 어깨까지 부드럽게 넓어지는 회전체(앞뒤로 눌러 납작하게)
function torsoGeometry(build: number) {
  const pts = [[0.36, 0], [0.42, 0.12], [0.45, 0.35], [0.47, 0.6], [0.5, 0.78], [0.46, 0.9], [0.32, 0.98], [0.16, 1.02]].map(
    ([r, y]) => new Vector2(r * (y < 0.7 ? build : 1 + (build - 1) * 0.4), y),
  )
  return new LatheGeometry(pts, 48)
}

// 셔츠 V 자, 넥타이, 옷깃 모양
function vShape(w: number, h: number) {
  const s = new Shape()
  s.moveTo(-w, 0)
  s.lineTo(w, 0)
  s.lineTo(0, -h)
  s.closePath()
  return new ShapeGeometry(s)
}
function tieShape() {
  const s = new Shape()
  s.moveTo(-0.045, 0)
  s.lineTo(0.045, 0)
  s.lineTo(0.03, -0.06)
  s.lineTo(0.075, -0.46)
  s.lineTo(0, -0.55)
  s.lineTo(-0.075, -0.46)
  s.lineTo(-0.03, -0.06)
  s.closePath()
  return new ShapeGeometry(s)
}

const Eye: React.FC<{ x: number; lid: number; look: number; skin: string; iris: string }> = ({ x, lid, look, skin, iris }) => (
  <group position={[x, 0.09, 0.5]}>
    <mesh>
      <sphereGeometry args={[0.115, 32, 24]} />
      <meshPhysicalMaterial color="#f8f6f2" roughness={0.25} clearcoat={0.6} />
    </mesh>
    <group rotation={[0, look, 0]}>
      <mesh position={[0, 0, 0.096]} scale={[1, 1, 0.45]}>
        <sphereGeometry args={[0.064, 24, 16]} />
        <meshStandardMaterial color={iris} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.112]} scale={[1, 1, 0.4]}>
        <sphereGeometry args={[0.032, 16, 12]} />
        <meshStandardMaterial color="#0b0b0b" roughness={0.2} />
      </mesh>
      <mesh position={[0.022, 0.026, 0.122]}>
        <sphereGeometry args={[0.011, 8, 6]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
    </group>
    {/* 윗눈꺼풀: 위쪽 반구가 앞으로 내려오며 눈을 덮는다 */}
    <mesh rotation={[lid, 0, 0]}>
      <sphereGeometry args={[0.124, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshPhysicalMaterial color={skin} {...SKIN} />
    </mesh>
    {/* 아랫눈꺼풀 테두리 */}
    <mesh rotation={[Math.PI - 0.55, 0, 0]}>
      <sphereGeometry args={[0.121, 32, 8, 0, Math.PI * 2, 0, Math.PI / 5]} />
      <meshPhysicalMaterial color={shade(skin, 0.94)} {...SKIN} />
    </mesh>
  </group>
)

const Mouth: React.FC<{ open: number; smile: number; wide: number; lip: string }> = ({ open, smile, wide, lip }) => {
  const w = 0.13 * wide
  const gap = 0.012 + open * 0.085
  const corner = smile * 0.035
  return (
    <group position={[0, -0.27, 0.535]} rotation={[-0.25, 0, 0]}>
      <mesh scale={[w * 0.92, gap + 0.004, 0.05]}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial color="#3a0d12" roughness={0.7} />
      </mesh>
      {open > 0.15 ? (
        <mesh position={[0, gap * 0.55, 0.012]} scale={[w * 0.7, Math.min(0.03, gap * 0.4), 0.03]}>
          <sphereGeometry args={[1, 16, 8]} />
          <meshStandardMaterial color="#f4f1ea" roughness={0.3} />
        </mesh>
      ) : null}
      {/* 윗입술·아랫입술: 가운데는 벌어진 만큼 떨어지고, 입꼬리는 웃으면 올라간다 */}
      {[1, -1].map((s) => (
        <group key={s} position={[0, s * gap, 0.01]}>
          <mesh rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.7]}>
            <capsuleGeometry args={[0.022, w * 1.5, 8, 16]} />
            <meshPhysicalMaterial color={lip} roughness={0.45} clearcoat={0.2} />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * w * 0.95, corner * 1.2 - (open * 0.01), 0]}>
          <sphereGeometry args={[0.022, 12, 8]} />
          <meshPhysicalMaterial color={shade(lip, 0.85)} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

const Hair: React.FC<{ style: string; color: string; hw: number; id: string }> = ({ style, color, hw, id }) => {
  const mat = <meshStandardMaterial color={color} roughness={0.78} />
  const cap = (theta: number, extra: [number, number, number] = [1, 1, 1], rotX = -0.5, y = 0.04) => (
    <mesh position={[0, y, -0.03]} rotation={[rotX, 0, 0]} scale={[hw * 1.03 * extra[0], 1.1 * extra[1], 1.0 * extra[2]]}>
      <sphereGeometry args={[0.6, 48, 24, 0, Math.PI * 2, 0, theta]} />
      {mat}
    </mesh>
  )
  const sideTufts = (c = color) => [-1, 1].map((s) => (
    <mesh key={s} position={[s * 0.55 * hw, 0.05, -0.12]} scale={[0.32, 0.55, 0.75]}>
      <sphereGeometry args={[0.3, 20, 16]} />
      <meshStandardMaterial color={c} roughness={0.85} />
    </mesh>
  ))
  switch (style) {
    case 'none':
      return <>{sideTufts()}</>
    case 'comb': // 옆 가르마 넘긴 머리
      return (
        <>
          {cap(Math.PI * 0.4)}
          <mesh position={[0.12 * hw, 0.5, 0.18]} rotation={[0.3, 0, -0.35]} scale={[1.6 * hw, 0.45, 1]}>
            <sphereGeometry args={[0.22, 24, 16]} />
            {mat}
          </mesh>
          {sideTufts()}
        </>
      )
    case 'slick': // 앞머리를 세워 넘긴 머리
      return (
        <>
          {cap(Math.PI * 0.42)}
          <mesh position={[0, 0.56, 0.22]} rotation={[0.5, 0, 0]} scale={[1.7 * hw, 0.6, 1.1]}>
            <sphereGeometry args={[0.2, 24, 16]} />
            {mat}
          </mesh>
          {sideTufts()}
        </>
      )
    case 'long': // 어깨까지 오는 단발·긴 머리
      return (
        <>
          {cap(Math.PI * 0.5, [1.04, 1, 1.03])}
          <mesh position={[0, -0.12, -0.12]} scale={[hw * 1.08, 1.15, 0.9]}>
            <sphereGeometry args={[0.6, 40, 24, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.55]} />
            <meshStandardMaterial color={color} roughness={0.75} side={2} />
          </mesh>
          <mesh position={[0.1, 0.42, 0.33]} rotation={[0.9, 0, -0.5]} scale={[1.8 * hw, 0.5, 0.8]}>
            <sphereGeometry args={[0.18, 20, 12]} />
            {mat}
          </mesh>
        </>
      )
    case 'perm': { // 할머니 뽀글 파마
      const curls = useMemo(() => {
        let s = hashOf(id)
        const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
        return Array.from({ length: 46 }, () => {
          const a = r() * Math.PI * 2
          const e = r() * 1.05
          return [Math.cos(a) * Math.sin(e) * 0.6 * hw, 0.08 + Math.cos(e) * 0.6, Math.sin(a) * Math.sin(e) * 0.58 - 0.05, 0.13 + r() * 0.06] as const
        }).filter((c) => c[2] < 0.3 || c[1] > 0.45)
      }, [id, hw])
      return (
        <>
          {cap(Math.PI * 0.45)}
          {curls.map(([x, y, z, r], i) => (
            <mesh key={i} position={[x, y, z]}>
              <sphereGeometry args={[r, 14, 10]} />
              {mat}
            </mesh>
          ))}
        </>
      )
    }
    default: // short
      return (
        <>
          {cap(Math.PI * 0.42)}
          <mesh position={[0, 0.5, 0.25]} rotation={[0.6, 0, 0]} scale={[1.5 * hw, 0.35, 0.9]}>
            <sphereGeometry args={[0.2, 20, 12]} />
            {mat}
          </mesh>
          {sideTufts()}
        </>
      )
  }
}

const Head: React.FC<{ who: CastMember & Record<string, any>; id: string; pose: Pose; t: number }> = ({ who, id, pose, t }) => {
  const f = FACES[pose.mood] ?? FACES.normal
  const hw = who.headW ?? 1
  const hair = who.hair ?? '#2b2018'
  const brow = who.brow ?? (who.hairStyle === 'none' ? shade(hair, 0.8) : hair)
  const seed = hashOf(id) % 1000
  // 깜빡임: 배우마다 다른 박자로 3.3~4.6초에 한 번
  const period = 3.3 + (seed % 13) / 10
  const blink = ((t + seed / 97) % period) < 0.13 && pose.mood !== 'sleep'
  const lid = blink ? Math.PI / 2 : f.lid
  // 말하기: 두 박자를 섞어 덜 기계적으로
  const talk = pose.talking ? Math.max(0, Math.sin(t * 13 + seed) * 0.6 + Math.sin(t * 7.3 + seed * 2) * 0.4) : 0
  const open = Math.max(f.open, talk * 0.9)
  const nose = who.nose ?? 0.16
  const skin = who.skin
  return (
    <group>
      {/* 머리통 + 볼·턱 */}
      <mesh castShadow scale={[hw * 0.95, 1.06, 0.94]}>
        <sphereGeometry args={[0.6, 64, 48]} />
        <meshPhysicalMaterial color={skin} {...SKIN} />
      </mesh>
      <mesh castShadow position={[0, -0.2, 0.06]} scale={[hw * 0.88, 0.72, 0.86]}>
        <sphereGeometry args={[0.58, 48, 32]} />
        <meshPhysicalMaterial color={skin} {...SKIN} />
      </mesh>
      {/* 귀 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.56 * hw, 0.0, -0.02]} scale={[0.4, 0.65, 0.28]} castShadow>
          <sphereGeometry args={[0.2, 20, 16]} />
          <meshPhysicalMaterial color={shade(skin, 0.97)} {...SKIN} />
        </mesh>
      ))}
      {/* 코: 캐리커처라 크게 */}
      <mesh position={[0, -0.04, 0.56]} scale={[0.92, 0.85, 1.08]} castShadow>
        <sphereGeometry args={[nose, 32, 24]} />
        <meshPhysicalMaterial color={shade(skin, who.noseRed ? 1.02 : 0.99)} {...SKIN} />
      </mesh>
      <mesh position={[0, 0.07, 0.55]} rotation={[0.25, 0, 0]}>
        <capsuleGeometry args={[0.05, 0.14, 8, 12]} />
        <meshPhysicalMaterial color={skin} {...SKIN} />
      </mesh>
      {/* 볼 홍조 */}
      {[-1, 1].map((s) => (
        <mesh key={`c${s}`} position={[s * 0.3 * hw, -0.12, 0.44]} scale={[1, 0.6, 0.4]}>
          <sphereGeometry args={[0.1, 16, 12]} />
          <meshStandardMaterial color="#f08c7a" roughness={0.8} transparent opacity={0.25} />
        </mesh>
      ))}
      <Eye x={-0.2} lid={lid} look={0} skin={skin} iris={who.iris ?? '#4a2f1e'} />
      <Eye x={0.2} lid={lid} look={0} skin={skin} iris={who.iris ?? '#4a2f1e'} />
      {/* 눈썹: 굵고 표정이 크게 움직인다(화나면 안쪽 끝이 내려가고, 슬프면 올라간다) */}
      {([-1, 1] as const).map((s) => (
        <mesh key={`b${s}`} position={[s * 0.21, 0.27 + f.browY, 0.565]} rotation={[0.15, s * -0.12, Math.PI / 2 + s * f.browTilt]}>
          <capsuleGeometry args={[who.browThick ?? 0.032, 0.15, 6, 12]} />
          <meshStandardMaterial color={brow} roughness={0.85} />
        </mesh>
      ))}
      {who.mustache ? (
        <mesh position={[0, -0.19, 0.57]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1.6, 0.7]}>
          <capsuleGeometry args={[0.035, 0.12, 6, 12]} />
          <meshStandardMaterial color={hair} roughness={0.85} />
        </mesh>
      ) : null}
      <Mouth open={open} smile={f.smile} wide={f.wide} lip={who.lip ?? shade(skin, 0.78)} />
      {who.glasses ? (
        <group position={[0, 0.09, 0.63]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.2, 0, 0]}>
              <torusGeometry args={[0.13, 0.014, 10, 36]} />
              <meshStandardMaterial color={who.glasses} roughness={0.3} metalness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.01, 0.12, 4, 8]} />
            <meshStandardMaterial color={who.glasses} roughness={0.3} metalness={0.6} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={`a${s}`} position={[s * 0.34 * hw, 0, -0.25]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.01, 0.48, 4, 8]} />
              <meshStandardMaterial color={who.glasses} roughness={0.3} metalness={0.6} />
            </mesh>
          ))}
        </group>
      ) : null}
      <Hair style={who.hairStyle ?? 'short'} color={hair} hw={hw} id={id} />
    </group>
  )
}

// 팔: 어깨에서 내려오는 소매 + 셔츠 소맷부리 + 손
const Arm: React.FC<{ side: -1 | 1; rx: number; rz: number; suit: string; skin: string; hold?: Pose['hold'] }> = ({ side, rx, rz, suit, skin, hold }) => (
  <group position={[side * 0.5, 0.86, 0]} rotation={[rx, 0, rz + side * 0.09]}>
    <mesh position={[0, -0.42, 0]} castShadow>
      <capsuleGeometry args={[0.125, 0.62, 10, 20]} />
      <meshStandardMaterial color={suit} roughness={0.72} />
    </mesh>
    <mesh position={[0, -0.82, 0]}>
      <cylinderGeometry args={[0.1, 0.1, 0.06, 20]} />
      <meshStandardMaterial color="#f4f4f2" roughness={0.5} />
    </mesh>
    <group position={[0, -0.93, 0.02]}>
      <mesh scale={[0.9, 1.1, 0.75]} castShadow>
        <sphereGeometry args={[0.105, 24, 16]} />
        <meshPhysicalMaterial color={skin} {...SKIN} />
      </mesh>
      <mesh position={[side * -0.07, 0.03, 0.05]} rotation={[0.4, 0, side * 0.6]}>
        <capsuleGeometry args={[0.03, 0.06, 6, 10]} />
        <meshPhysicalMaterial color={skin} {...SKIN} />
      </mesh>
      {hold ? (
        <group position={[0, -0.12, 0.12]} rotation={[Math.PI / 2 - 0.45, 0, 0]}>
          <Item name={hold.item} color={hold.color} scale={1.0} />
        </group>
      ) : null}
    </group>
  </group>
)

// 다리: 허벅지 → 무릎 → 정강이 → 구두. 앉으면 무릎을 굽혀 정강이가 바닥으로 내려간다
const Leg: React.FC<{ side: -1 | 1; rx: number; pants: string; shoes: string }> = ({ side, rx, pants, shoes }) => {
  const knee = rx < -1.0 ? -rx * 0.98 : Math.max(0, -rx) * 0.6
  return (
    <group position={[side * 0.2, 1, 0]} rotation={[rx, 0, 0]}>
      <mesh position={[0, -0.25, 0]} castShadow>
        <capsuleGeometry args={[0.165, 0.32, 10, 20]} />
        <meshStandardMaterial color={pants} roughness={0.75} />
      </mesh>
      <group position={[0, -0.5, 0]} rotation={[knee, 0, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.15, 0.3, 10, 20]} />
          <meshStandardMaterial color={pants} roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.44, 0.07]} scale={[1, 0.62, 1.55]} castShadow>
          <sphereGeometry args={[0.15, 24, 16]} />
          <meshPhysicalMaterial color={shoes} roughness={0.25} clearcoat={0.8} />
        </mesh>
      </group>
    </group>
  )
}

export const Caricature: React.FC<{ id: string; who: CastMember & Record<string, any>; pose: Pose; t: number; k: number }> = ({ id, who, pose, t, k }) => {
  const build = who.build === 'stout' ? 1.22 : who.build === 'slim' ? 0.9 : 1.04
  const torso = useMemo(() => torsoGeometry(build), [build])
  const v = useMemo(() => vShape(0.15, 0.36), [])
  const tie = useMemo(() => tieShape(), [])
  const suit = who.shirt
  const outfit = who.outfit ?? 'suit'
  const front = 0.47 * 0.74 + 0.02
  return (
    <group position={pose.pos} rotation={[0, pose.yaw, 0]} scale={k}>
      <group rotation={[pose.tilt, 0, 0]}>
        <Leg side={-1} rx={pose.legL} pants={who.pants} shoes={who.shoes ?? '#1d1a18'} />
        <Leg side={1} rx={pose.legR} pants={who.pants} shoes={who.shoes ?? '#1d1a18'} />
        <group position={[0, 0.98, 0]} rotation={[pose.lean, 0, 0]}>
          <mesh geometry={torso} scale={[1, 1, 0.74]} castShadow receiveShadow>
            <meshStandardMaterial color={suit} roughness={outfit === 'cardigan' ? 0.9 : 0.68} />
          </mesh>
          {outfit !== 'cardigan' ? (
            <>
              <mesh geometry={v} position={[0, 1.0, front - 0.035]} rotation={[-0.12, 0, 0]}>
                <meshStandardMaterial color={who.shirtIn ?? '#f5f5f3'} roughness={0.55} />
              </mesh>
              {who.tie ? (
                <mesh geometry={tie} position={[0, 0.96, front - 0.02]} rotation={[-0.1, 0, 0]}>
                  <meshPhysicalMaterial color={who.tie} roughness={0.35} clearcoat={0.3} />
                </mesh>
              ) : null}
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * 0.1, 0.83, front - 0.025]} rotation={[-0.1, 0, s * -0.4]}>
                  <boxGeometry args={[0.05, 0.42, 0.02]} />
                  <meshStandardMaterial color={shade(suit, 0.78)} roughness={0.6} />
                </mesh>
              ))}
              {[0.38, 0.22].map((y) => (
                <mesh key={y} position={[0.02, y, front - 0.01]}>
                  <sphereGeometry args={[0.022, 10, 8]} />
                  <meshStandardMaterial color={shade(suit, 0.6)} roughness={0.4} />
                </mesh>
              ))}
              {who.badge ? (
                <mesh position={[-0.24, 0.72, front - 0.03]}>
                  <sphereGeometry args={[0.035, 12, 8]} />
                  <meshStandardMaterial color={who.badge} roughness={0.3} metalness={0.5} />
                </mesh>
              ) : null}
            </>
          ) : (
            <>
              <mesh position={[0, 0.94, front - 0.06]} scale={[1, 0.6, 0.4]}>
                <sphereGeometry args={[0.18, 20, 12]} />
                <meshStandardMaterial color={who.shirtIn ?? '#f1e6d8'} roughness={0.8} />
              </mesh>
              {[0.62, 0.45, 0.28].map((y) => (
                <mesh key={y} position={[0, y, front - 0.01]}>
                  <sphereGeometry args={[0.025, 10, 8]} />
                  <meshStandardMaterial color="#f8f0e3" roughness={0.4} />
                </mesh>
              ))}
            </>
          )}
          {/* 목 */}
          <mesh position={[0, 1.04, 0]}>
            <cylinderGeometry args={[0.15, 0.17, 0.2, 24]} />
            <meshPhysicalMaterial color={who.skin} {...SKIN} />
          </mesh>
          <Arm side={-1} rx={pose.armLX} rz={pose.armLZ} suit={suit} skin={who.skin} />
          <Arm side={1} rx={pose.armRX} rz={pose.armRZ} suit={suit} skin={who.skin} hold={pose.hold} />
          <group position={[0, 1.12, 0]} rotation={[pose.headX, 0, pose.headZ]}>
            <group position={[0, 0.56, 0.02]}>
              <Head who={who} id={id} pose={pose} t={t} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
