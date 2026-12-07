// Blender 로 만든 캐릭터(public/models/<id>.glb, blender/character.py)를 리그에 끼워 움직인다.
// 부품 이름·원점은 character.py 와 약속돼 있다: head·hair·glasses 원점 = 목 관절, eye/lid/brow/mouth 원점 = 각자 중심,
// torso = 엉덩이, arm = 어깨, thigh = 엉덩이 관절, shin = 무릎.
// 입 셰이프키: open·wide·round·smile·frown / 눈꺼풀: blink
import React, { useEffect, useMemo, useState } from 'react'
import { continueRender, delayRender, staticFile } from 'remotion'
import { Group, Mesh, Object3D, Quaternion, Euler, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { useThree } from '@react-three/fiber'
import { Item } from './items'
import type { CastMember, Mood, Pose } from './story'

const cache = new Map<string, Promise<Group>>()
function loadModel(name: string) {
  if (!cache.has(name)) cache.set(name, new GLTFLoader().loadAsync(staticFile(`models/${name}.glb`)).then((g) => g.scene))
  return cache.get(name)!
}

// 모델을 한 번 불러올 때까지 렌더를 기다리게 한다
function useModel(name: string) {
  const [scene, setScene] = useState<Group | null>(null)
  const [handle] = useState(() => delayRender(`모델 ${name}`))
  const advance = useThree((st) => st.advance)
  useEffect(() => {
    loadModel(name)
      .then(setScene)
      .catch((e) => {
        console.error(`모델 ${name} 을 불러오지 못함`, e)
        continueRender(handle)
      })
  }, [name, handle])
  // 모델이 화면에 붙은 다음 프레임에 렌더를 풀어 준다(바로 풀면 빈 화면이 찍힌다)
  useEffect(() => {
    if (!scene) return
    // Remotion 의 3D 캔버스는 프레임이 바뀔 때만 다시 그린다. 모델이 붙은 뒤 한 번 직접 그려 준다
    const id = requestAnimationFrame(() => {
      advance(performance.now())
      requestAnimationFrame(() => continueRender(handle))
    })
    return () => cancelAnimationFrame(id)
  }, [scene, handle, advance])
  return scene
}

interface Face { browTilt: number; browY: number; lid: number; smile: number; open: number; wide: number; round: number }
const FACES: Record<Mood, Face> = {
  normal: { browTilt: 0, browY: 0, lid: 0.08, smile: 0.15, open: 0, wide: 0, round: 0 },
  happy: { browTilt: -0.1, browY: 0.02, lid: 0.15, smile: 1, open: 0.15, wide: 0.2, round: 0 },
  sad: { browTilt: -0.35, browY: 0.01, lid: 0.35, smile: -0.8, open: 0, wide: 0, round: 0 },
  shock: { browTilt: -0.05, browY: 0.06, lid: -0.15, smile: 0, open: 0.7, wide: 0, round: 0.6 },
  cry: { browTilt: -0.4, browY: 0.01, lid: 0.5, smile: -1, open: 0.3, wide: 0.3, round: 0 },
  angry: { browTilt: 0.4, browY: -0.035, lid: 0.35, smile: -0.7, open: 0.1, wide: 0.5, round: 0 },
  sleep: { browTilt: 0, browY: -0.01, lid: 1, smile: 0, open: 0, wide: 0, round: 0 },
}

const NECK = new Vector3(0, 2.1, 0) // character.py 의 NECK_Z(엉덩이 0.98 + 1.12)

interface Parts {
  [k: string]: Object3D
}

// 부품을 복제해 원점(관절)을 0 으로 옮겨 둔다. 셰이프키가 있는 메시는 재질·모프를 따로 갖도록 복제
function cloneParts(scene: Group): { parts: Parts; base: Record<string, Vector3>; rot: Record<string, Quaternion> } {
  const parts: Parts = {}
  const base: Record<string, Vector3> = {}
  const rot: Record<string, Quaternion> = {}
  for (const child of scene.children) {
    const c = child.clone(true)
    base[child.name] = child.position.clone()
    rot[child.name] = child.quaternion.clone()
    c.position.set(0, 0, 0)
    c.quaternion.identity()
    c.traverse((o) => {
      const m = o as Mesh
      if (m.isMesh) {
        m.castShadow = true
        m.receiveShadow = true
        if (m.morphTargetInfluences) m.morphTargetInfluences = [...m.morphTargetInfluences]
      }
    })
    parts[child.name] = c
  }
  return { parts, base, rot }
}

function setMorph(o: Object3D | undefined, name: string, v: number) {
  o?.traverse((x) => {
    const m = x as Mesh
    const i = m.morphTargetDictionary?.[name]
    if (i !== undefined && m.morphTargetInfluences) m.morphTargetInfluences[i] = Math.max(0, Math.min(1, v))
  })
}

const hashOf = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)

const P: React.FC<{ o?: Object3D; at?: Vector3; q?: Quaternion }> = ({ o, at, q }) => (o ? <primitive object={o} position={at ?? [0, 0, 0]} quaternion={q ?? new Quaternion()} /> : null)

export const GlbCaricature: React.FC<{ id: string; who: CastMember & Record<string, any>; pose: Pose; t: number; k: number }> = ({ id, who, pose, t, k }) => {
  const scene = useModel(who.model)
  const rig = useMemo(() => (scene ? cloneParts(scene) : null), [scene])
  if (!rig) return null
  const { parts, base, rot } = rig
  const rel = (n: string, origin: Vector3) => (base[n] ? base[n].clone().sub(origin) : new Vector3())
  const torsoAt = base.torso ?? new Vector3(0, 0.98, 0)

  // 표정·입·눈 깜빡임
  const f = FACES[pose.mood] ?? FACES.normal
  const seed = hashOf(id) % 1000
  const period = 3.3 + (seed % 13) / 10
  const blink = (t + seed / 97) % period < 0.12 && pose.mood !== 'sleep'
  const lid = blink ? 1 : f.lid
  const talk = pose.talking ? Math.max(0, Math.sin(t * 13 + seed) * 0.6 + Math.sin(t * 7.3 + seed * 2) * 0.4) : 0
  // 말할 때 입 모양을 섞는다(아 → 이·에 → 오·우)
  const ph = (Math.sin(t * 4.1 + seed) + 1) / 2
  setMorph(parts.mouth, 'open', Math.max(f.open, talk * 0.85))
  setMorph(parts.mouth, 'wide', Math.max(f.wide, pose.talking ? talk * ph * 0.7 : 0))
  setMorph(parts.mouth, 'round', Math.max(f.round, pose.talking ? talk * (1 - ph) * 0.5 : 0))
  setMorph(parts.mouth, 'smile', Math.max(0, f.smile))
  setMorph(parts.mouth, 'frown', Math.max(0, -f.smile))
  setMorph(parts.lid_L, 'blink', lid)
  setMorph(parts.lid_R, 'blink', lid)
  const browQ = (n: string, s: number) => rot[n]?.clone().multiply(new Quaternion().setFromEuler(new Euler(0, 0, s * f.browTilt)))
  const browAt = (n: string) => rel(n, NECK).add(new Vector3(0, f.browY, 0))

  const legAt = (n: string) => base[n] ?? new Vector3()
  const kneeOf = (rx: number) => (rx < -1.0 ? -rx * 0.98 : Math.max(0, -rx) * 0.6)

  return (
    <group position={pose.pos} rotation={[0, pose.yaw, 0]} scale={k}>
      <group rotation={[pose.tilt, 0, 0]}>
        {(['L', 'R'] as const).map((s) => {
          const rx = s === 'L' ? pose.legL : pose.legR
          return (
            <group key={s} position={legAt(`thigh_${s}`)} rotation={[rx, 0, 0]}>
              <P o={parts[`thigh_${s}`]} />
              <group position={rel(`shin_${s}`, legAt(`thigh_${s}`))} rotation={[kneeOf(rx), 0, 0]}>
                <P o={parts[`shin_${s}`]} />
              </group>
            </group>
          )
        })}
        <group position={torsoAt} rotation={[pose.lean, 0, 0]}>
          <P o={parts.torso} />
          {(['L', 'R'] as const).map((s) => {
            const side = s === 'L' ? -1 : 1
            const rx = s === 'L' ? pose.armLX : pose.armRX
            const rz = s === 'L' ? pose.armLZ : pose.armRZ
            return (
              <group key={s} position={rel(`arm_${s}`, torsoAt)} rotation={[rx, 0, rz + side * 0.07]}>
                <P o={parts[`arm_${s}`]} />
                {s === 'R' && pose.hold ? (
                  <group position={[0, -1.05, 0.1]} rotation={[Math.PI / 2 - 0.45, 0, 0]}>
                    <Item name={pose.hold.item} color={pose.hold.color} scale={1.0} />
                  </group>
                ) : null}
              </group>
            )
          })}
          <group position={NECK.clone().sub(torsoAt)} rotation={[pose.headX, 0, pose.headZ]}>
            <P o={parts.head} />
            <P o={parts.hair} />
            <P o={parts.glasses} />
            <P o={parts.eye_L} at={rel('eye_L', NECK)} />
            <P o={parts.eye_R} at={rel('eye_R', NECK)} />
            <P o={parts.lid_L} at={rel('lid_L', NECK)} />
            <P o={parts.lid_R} at={rel('lid_R', NECK)} />
            <P o={parts.brow_L} at={browAt('brow_L')} q={browQ('brow_L', -1)} />
            <P o={parts.brow_R} at={browAt('brow_R')} q={browQ('brow_R', 1)} />
            <P o={parts.mouth} at={rel('mouth', NECK)} q={rot.mouth} />
          </group>
        </group>
      </group>
    </group>
  )
}
