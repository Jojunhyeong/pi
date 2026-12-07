import { createContext, useContext } from 'react'

// 화풍: pixel(지금까지의 픽셀 블록) | plastic(둥근 모서리 플라스틱, 부드러운 빛·그림자)
// studio: 어른 시사 채널용. 매끈한 재질, 캐리커처 배우(Caricature.tsx), 무늬 없는 바닥·벽
export type Look = 'pixel' | 'plastic' | 'studio'
export const LookCtx = createContext<Look>('pixel')
export const useLook = () => useContext(LookCtx)
