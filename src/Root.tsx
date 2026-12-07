import React from 'react'
import { Composition } from 'remotion'
import { StoryVideo } from './StoryVideo'
import type { Timeline } from './story'

// Story = 쇼츠(9:16), StoryLong = 롱폼(16:9), Square = 프로필·썸네일 시안(800×800).
// 시간표(timeline)는 make.mjs / still.mjs 가 inputProps 로 넣어 준다
const emptyTimeline: Timeline = { title: '', cast: {}, fps: 30, total: 1, shots: [] }
const storyDims = ({ props }: { props: { timeline: Timeline } }) => ({
  fps: props.timeline.fps,
  durationInFrames: Math.max(1, Math.ceil(props.timeline.total * props.timeline.fps)),
})

// 롱폼 해상도: timeline.res(세로 픽셀, 기본 1080). 서버 렌더가 오래 걸리면 720 으로 낮춘다(픽셀 수가 절반 이하)
const longDims = ({ props }: { props: { timeline: Timeline } }) => {
  const h = props.timeline.res ?? 1080
  return { ...storyDims({ props }), height: h, width: Math.round((h * 16) / 9) }
}

export const Root: React.FC = () => (
  <>
    <Composition id="Story" component={StoryVideo} width={1080} height={1920} fps={30} durationInFrames={30}
      defaultProps={{ timeline: emptyTimeline }} calculateMetadata={storyDims} />
    <Composition id="StoryLong" component={StoryVideo} width={1920} height={1080} fps={30} durationInFrames={30}
      defaultProps={{ timeline: emptyTimeline }} calculateMetadata={longDims} />
    <Composition id="Square" component={StoryVideo} width={800} height={800} fps={30} durationInFrames={30}
      defaultProps={{ timeline: emptyTimeline }} calculateMetadata={storyDims} />
  </>
)
