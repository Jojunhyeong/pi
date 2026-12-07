// 기본 배우(화풍 look: 'studio'): 처음 three.js 프로토타입 그대로의 단순한 캐리커처.
// 큰 공 머리 + 동그란 코 + 흰 눈알과 검은 눈동자 + 네모 눈썹 + 입술 고리, 캡슐 몸통에 셔츠 V·넥타이.
// 디테일을 더하지 않는다(볼 홍조·눈꺼풀·주름을 넣으면 오히려 지저분해졌다).
// 리그(관절 위치·Pose)는 Caricature.tsx 와 같아서 카메라·자세 계산을 그대로 쓴다.
import React from 'react'
import { Item } from './items'
import type { CastMember, Mood, Pose } from './story'

const R = 0.55 // 재질 거칠기(프로토타입과 같게 무광에 가까운 매끈함)

// 프로토타입의 표정 값: 눈썹 높이·기울기, 입 폭, 눈 크기, 고개 기울기, 끄덕임, 최소 입 벌림
interface Face { by: number; br: number; bAsym: number; mw: number; eye: number; tilt: number; nod: number; minOpen: number }
const FACES: Record<Mood, Face> = {
  normal: { by: 0, br: 0, bAsym: 0, mw: 1, eye: 1, tilt: 0, nod: 0, minOpen: 0 },
  angry: { by: -0.04, br: 0.38, bAsym: 0, mw: 0.8, eye: 0.82, tilt: 0, nod: -0.08, minOpen: 0.1 },
  happy: { by: 0.02, br: -0.1, bAsym: 0.06, mw: 1.35, eye: 0.62, tilt: 0.13, nod: 0.04, minOpen: 0 },
  shock: { by: 0.09, br: -0.05, bAsym: 0, mw: 0.7, eye: 1.3, tilt: 0, nod: 0.06, minOpen: 0.55 },
  sad: { by: 0.02, br: -0.34, bAsym: 0, mw: 0.85, eye: 0.9, tilt: -0.06, nod: 0.14, minOpen: 0 },
  cry: { by: 0.02, br: -0.4, bAsym: 0, mw: 0.85, eye: 0.7, tilt: -0.06, nod: 0.16, minOpen: 0.2 },
  sleep: { by: -0.01, br: 0, bAsym: 0, mw: 0.9, eye: 0.08, tilt: 0.05, nod: 0.18, minOpen: 0 },
}

const hashOf = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)

const Hair: React.FC<{ style: string; color: string; hw: number }> = ({ style, color, hw }) => {
  const m = <meshStandardMaterial color={color} roughness={0.8} />
  const tufts = [-1, 1].map((s) => (
    <mesh key={s} position={[s * 0.58 * hw, 0.18, -0.1]} scale={[0.6, 1, 1.2]}>
      <sphereGeometry args={[0.2, 16, 12]} />
      {m}
    </mesh>
  ))
  if (style === 'none') return <>{tufts}</>
  if (style === 'comb')
    return (
      <>
        <mesh position={[0, 0.04, 0]} rotation={[0, 0, 0.35]}>
          <sphereGeometry args={[0.68, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.3]} />
          {m}
        </mesh>
        {tufts}
      </>
    )
  if (style === 'long')
    return (
      <>
        <mesh position={[0, 0.06, -0.04]} rotation={[-0.2, 0, 0]} scale={[hw * 1.04, 1, 1.02]}>
          <sphereGeometry args={[0.7, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
          {m}
        </mesh>
        <mesh position={[0, -0.15, -0.14]} scale={[hw * 1.1, 1.2, 0.85]}>
          <sphereGeometry args={[0.62, 32, 20, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.55]} />
          <meshStandardMaterial color={color} roughness={0.8} side={2} />
        </mesh>
        <mesh position={[0.14, 0.5, 0.32]} rotation={[0.8, 0, -0.45]} scale={[1.7 * hw, 0.5, 0.8]}>
          <sphereGeometry args={[0.2, 20, 12]} />
          {m}
        </mesh>
      </>
    )
  if (style === 'perm')
    return (
      <>
        <mesh position={[0, 0.08, -0.03]} rotation={[-0.2, 0, 0]} scale={[hw * 1.05, 1, 1]}>
          <sphereGeometry args={[0.7, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
          {m}
        </mesh>
        {[[-0.4, 0.42, 0.18], [0, 0.6, 0.2], [0.4, 0.42, 0.18], [-0.52, 0.12, 0], [0.52, 0.12, 0], [-0.25, 0.6, -0.2], [0.25, 0.6, -0.2], [0, 0.48, -0.45]].map(([x, y, z], i) => (
          <mesh key={i} position={[x * hw, y, z]}>
            <sphereGeometry args={[0.22, 16, 12]} />
            {m}
          </mesh>
        ))}
      </>
    )
  // slick·short: 정수리 껍질 + 앞머리 볼륨
  return (
    <>
      <mesh position={[0, 0.06, -0.04]} rotation={[-0.2, 0, 0]} scale={[hw * 1.02, 1, 1]}>
        <sphereGeometry args={[0.7, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
        {m}
      </mesh>
      <mesh position={[0.12, 0.6, 0.3]} scale={[1.4, style === 'slick' ? 0.6 : 0.42, 1]}>
        <sphereGeometry args={[0.3, 16, 12]} />
        {m}
      </mesh>
    </>
  )
}

const Head: React.FC<{ who: CastMember & Record<string, any>; id: string; pose: Pose; t: number }> = ({ who, id, pose, t }) => {
  const f = FACES[pose.mood] ?? FACES.normal
  const hw = who.headW ?? 1
  const seed = hashOf(id) % 1000
  const period = 3.3 + (seed % 13) / 10
  const blink = (t + seed / 97) % period < 0.12 && pose.mood !== 'sleep'
  const eyeY = f.eye * (blink ? 0.12 : 1)
  const talk = pose.talking ? Math.max(0.15, Math.abs(0.5 + 0.5 * Math.sin(t * 17 + seed) * Math.sin(t * 7.3 + seed * 2)) * 0.9) : 0
  const open = Math.max(f.minOpen, talk)
  const hair = who.hair ?? '#2a221d'
  const lip = who.lip ?? '#b86a5a'
  const brow = who.brow ?? hair
  return (
    <group rotation={[f.nod + Math.sin(t * 9) * talk * 0.05, 0, f.tilt + Math.sin(t * 0.7 + seed) * 0.02]}>
      <mesh castShadow scale={[hw, 1.06, 0.95]}>
        <sphereGeometry args={[0.66, 40, 28]} />
        <meshStandardMaterial color={who.skin} roughness={R} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.66 * hw, 0, 0]} castShadow>
          <sphereGeometry args={[0.15, 16, 12]} />
          <meshStandardMaterial color={who.skin} roughness={R} />
        </mesh>
      ))}
      <mesh position={[0, -0.04, 0.62]} scale={[1, 0.85, 1.15]} castShadow>
        <sphereGeometry args={[who.nose ?? 0.16, 20, 14]} />
        <meshStandardMaterial color={who.noseC ?? who.skin} roughness={0.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.23, 0.14, 0.53]} scale={[1, eyeY, 1]}>
          <mesh>
            <sphereGeometry args={[0.135, 20, 14]} />
            <meshStandardMaterial color="#fbfaf6" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.1]}>
            <sphereGeometry args={[0.065, 14, 10]} />
            <meshStandardMaterial color="#18120e" roughness={0.2} />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`b${s}`} position={[s * 0.23, 0.36 + f.by + s * f.bAsym, 0.6]} rotation={[0, 0, s * f.br]} castShadow>
          <boxGeometry args={[0.27, who.browT ?? 0.06, 0.06]} />
          <meshStandardMaterial color={brow} roughness={0.8} />
        </mesh>
      ))}
      {who.glasses ? (
        <>
          {[-1, 1].map((s) => (
            <mesh key={`g${s}`} position={[s * 0.23, 0.14, 0.66]}>
              <torusGeometry args={[0.16, 0.018, 8, 28]} />
              <meshStandardMaterial color={who.glasses} roughness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, 0.16, 0.7]}>
            <boxGeometry args={[0.14, 0.02, 0.02]} />
            <meshStandardMaterial color={who.glasses} roughness={0.3} />
          </mesh>
        </>
      ) : null}
      <group position={[0, -0.3, 0.56]}>
        <mesh scale={[1.35 * f.mw * (1 - open * 0.15), 0.18 + open * 0.95, 0.45]}>
          <sphereGeometry args={[0.15, 20, 12]} />
          <meshStandardMaterial color="#5a1420" roughness={0.6} />
        </mesh>
        <mesh scale={[1.35 * f.mw * (1 - open * 0.15), 0.2 + open * 0.95, 1]}>
          <torusGeometry args={[0.15, 0.03, 8, 24]} />
          <meshStandardMaterial color={lip} roughness={0.5} />
        </mesh>
      </group>
      <Hair style={who.hairStyle ?? 'short'} color={hair} hw={hw} />
    </group>
  )
}

export const Puppet: React.FC<{ id: string; who: CastMember & Record<string, any>; pose: Pose; t: number; k: number }> = ({ id, who, pose, t, k }) => {
  const suit = who.shirt
  const build = who.build === 'stout' ? 1.15 : who.build === 'slim' ? 0.9 : 1
  return (
    <group position={pose.pos} rotation={[0, pose.yaw, 0]} scale={k}>
      <group rotation={[pose.tilt, 0, 0]}>
        {/* 다리 */}
        {(['L', 'R'] as const).map((s) => {
          const rx = s === 'L' ? pose.legL : pose.legR
          const knee = rx < -1.0 ? -rx * 0.98 : Math.max(0, -rx) * 0.6
          return (
            <group key={s} position={[s === 'L' ? -0.2 : 0.2, 1, 0]} rotation={[rx, 0, 0]}>
              <mesh position={[0, -0.25, 0]} castShadow>
                <capsuleGeometry args={[0.16, 0.34, 8, 16]} />
                <meshStandardMaterial color={who.pants} roughness={0.7} />
              </mesh>
              <group position={[0, -0.5, 0]} rotation={[knee, 0, 0]}>
                <mesh position={[0, -0.2, 0]} castShadow>
                  <capsuleGeometry args={[0.15, 0.3, 8, 16]} />
                  <meshStandardMaterial color={who.pants} roughness={0.7} />
                </mesh>
                <mesh position={[0, -0.44, 0.07]} scale={[1, 0.6, 1.5]} castShadow>
                  <sphereGeometry args={[0.15, 16, 12]} />
                  <meshStandardMaterial color={who.shoes ?? '#1d1a18'} roughness={0.3} />
                </mesh>
              </group>
            </group>
          )
        })}
        {/* 몸통: 엉덩이(0.98)를 축으로 기운다 */}
        <group position={[0, 0.98, 0]} rotation={[pose.lean, 0, 0]}>
          <mesh position={[0, 0.5, 0]} scale={[build, 1, build * 0.85]} castShadow receiveShadow>
            <capsuleGeometry args={[0.55, 0.5, 8, 20]} />
            <meshStandardMaterial color={suit} roughness={0.7} />
          </mesh>
          {who.outfit === 'cardigan' ? (
            [0.75, 0.55, 0.35].map((y) => (
              <mesh key={y} position={[0, y, 0.47 * build]}>
                <sphereGeometry args={[0.04, 10, 8]} />
                <meshStandardMaterial color="#f8f0e3" roughness={0.4} />
              </mesh>
            ))
          ) : (
            <>
              <mesh position={[0, 0.9, 0.36 * build]} rotation={[-0.25, 0, 0]} scale={[1, 1, 0.8]}>
                <coneGeometry args={[0.2, 0.42, 3]} />
                <meshStandardMaterial color="#f5f2ec" roughness={R} />
              </mesh>
              {who.tie ? (
                <mesh position={[0, 0.68, 0.55 * build]} rotation={[Math.PI - 0.12, 0, 0]} scale={[1, 1, 0.55]}>
                  <coneGeometry args={[0.085, 0.55, 4]} />
                  <meshStandardMaterial color={who.tie} roughness={0.4} />
                </mesh>
              ) : null}
            </>
          )}
          {who.badge ? (
            <mesh position={[0.3, 0.85, 0.44 * build]}>
              <sphereGeometry args={[0.05, 12, 8]} />
              <meshStandardMaterial color={who.badge} roughness={0.3} />
            </mesh>
          ) : null}
          {/* 팔: 어깨에서 내려오는 소매 + 동그란 손 */}
          {(['L', 'R'] as const).map((s) => {
            const side = s === 'L' ? -1 : 1
            const rx = s === 'L' ? pose.armLX : pose.armRX
            const rz = s === 'L' ? pose.armLZ : pose.armRZ
            return (
              <group key={s} position={[side * 0.55 * build, 0.88, 0]} rotation={[rx, 0, rz + side * 0.1]}>
                <mesh position={[0, -0.4, 0]} castShadow>
                  <capsuleGeometry args={[0.13, 0.55, 8, 16]} />
                  <meshStandardMaterial color={suit} roughness={0.7} />
                </mesh>
                <mesh position={[0, -0.86, 0.02]} castShadow>
                  <sphereGeometry args={[0.12, 16, 12]} />
                  <meshStandardMaterial color={who.skin} roughness={R} />
                </mesh>
                {s === 'R' && pose.hold ? (
                  <group position={[0, -1.0, 0.12]} rotation={[Math.PI / 2 - 0.45, 0, 0]}>
                    <Item name={pose.hold.item} color={pose.hold.color} scale={1.0} />
                  </group>
                ) : null}
              </group>
            )
          })}
          {/* 머리: 목 관절(엉덩이 + 1.12)에서 끄덕이고 기운다 */}
          <group position={[0, 1.12, 0]} rotation={[pose.headX, 0, pose.headZ]}>
            <group position={[0, 0.54, 0.02]}>
              <Head who={who} id={id} pose={pose} t={t} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
