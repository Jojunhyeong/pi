# 애국 시사극장

보수 성향 시사 풍자 채널을 자동으로 만드는 레포예요. 가상의 캐리커처 출연진(봉팔·미나·강철·순덕 할머니·곽갑수)이 매일 아침 뉴스와 저녁 토크쇼를 진행해요.

- **아침 8시** 「애국 시사극장 아침뉴스」 롱폼(6~10분) + 쇼츠 2편(8:30, 12:00)
- **저녁 8시** 「애국 시사극장 토크쇼」 롱폼(12~18분) + 쇼츠 1편(22:00)

## 흐름

1. **`write.mjs`**: Claude Code(맥스 구독)가 웹 검색으로 최근 36시간 정치 뉴스를 모아요. 취재 메모와 출처(`stories/<날짜>/<program>-brief.md`), 대본 JSON, 제목·설명·출처(meta)를 쓰고, `validate.mjs` 를 통과할 때까지 스스로 고쳐요.
2. **팩트체크**: 대본을 쓴 세션과 별개인 새 Claude 세션이 모든 사실 주장(숫자·날짜·인용·"누가 밝혔다")을 출처 기사와 대조해서, 틀린 건 고치고 확인 못 한 건 빼거나 완화해요. 결과는 `<program>-factcheck.json` 과 검토 요약 맨 위 표에 나와요.
3. **팩트체크 2회(완전 자동)**: 대본을 쓴 세션과 다른 Claude 세션이 출처와 대조해 고치고, 또 다른 세션이 처음부터 다시 검사해요. 기사에서 글자 그대로 찾지 못한 인용은 빼거나 취지로 바꿔요. 검사가 끝나지 않으면 그날은 올리지 않고 멈춰요. 결과는 실행 요약에 기록으로 남아요(사람 승인 없음).
4. **`render.mjs`**: Google TTS(캐릭터별 Chirp 3 HD 한국어 목소리)로 음성을 만들고, 영상을 1분짜리 조각으로 나눠 **서버 여러 대에서 동시에** Remotion + Three.js 로 렌더한 뒤 이어 붙여요(8분 롱폼도 20~30분).
5. **`run.mjs --prebuilt`**: 완성된 영상을 **비공개 업로드 + 공개 예약**하고, 롱폼은 썸네일도 올려요.
6. `.github/workflows/show.yml`: write(대본+팩트체크 2회) → voice → render(조각마다 동시에) → finish. 매시 23분에 돌고, 첫 단계(`tools/due.mjs`, 몇 초)가 할 일이 남았을 때만 본 작업을 시작해요. 밤 9시~낮 12시에는 아침 뉴스, 낮 1시~밤 9시에는 그날 토크쇼. 이미 끝낸 편은 건너뛰고, 대본이 저장소에 있으면 다시 쓰지 않고, 같은 회차는 3번까지만 시도해요(3번 다 실패하면 한 번 실패로 끝나 알림 메일이 와요). 결과는 `tools/save.sh` 로 커밋해요(사람이 main 을 고쳐 충돌해도 이번 실행이 바꾼 파일만 다시 얹고 history.json 은 항목별로 합쳐요).

화면 엔진은 [blocky-shorts](https://github.com/Jojunhyeong/blocky-shorts) 를 바탕으로 이렇게 바꿨어요:
- **화풍 `look: "studio"`**: 처음 프로토타입 스타일의 단순한 캐리커처 배우(`src/Puppet.tsx`, 기본), 매끈한 세트, 실내 반사광. cast 에 `"style": "detailed"` 를 주면 디테일 버전(`src/Caricature.tsx`), `"model"` 을 주면 Blender 모델(`src/GlbCaricature.tsx`)
- **세트**: 뉴스 스튜디오(`newsdesk`), 토크쇼(`talkshow`)
- **대화 모드**: 컷마다 말하는 사람이 대사 전체를 자기 목소리로 읽어요
- **화면 요소**: 헤드라인 띠, 인용 카드, 아래 띠 자막, 프로그램 이름표, AI 생성 표시

## 처음 설정 (한 번만)

### 1. Secrets (Settings → Secrets and variables → Actions → Secrets)
| 이름 | 값 |
|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | 내 컴퓨터에서 `claude setup-token` 을 실행해 나온 토큰(맥스 구독으로 대본 작성) |
| `GOOGLE_TTS_API_KEY` | Google Cloud TTS API 키(블록 쇼츠와 같은 키를 써도 돼요) |
| `YT_CLIENT_ID` / `YT_CLIENT_SECRET` | OAuth 클라이언트(데스크톱 앱) |
| `YT_REFRESH_TOKEN` | `node tools/yt-auth.mjs` 로 받은 토큰. **반드시 정치 채널 계정으로 로그인해서** 받으세요 |

선택 Variables: `UPLOAD`(`on` 일 때만 YouTube 에 올려요. YouTube API 감사를 통과하기 전에는 올려도 비공개로 묶이니 비워 두면 렌더까지만 하고 영상은 실행의 Artifacts `videos-N` 에 2일 보관), `CLAUDE_MODEL`(기본 `opus`), `LONG_RES`(롱폼 세로 해상도, 기본 `720`. 렌더 시간이 남으면 `1080`).

### 2. 정시 실행 (외부 크론, 안전장치)
GitHub 예약 실행은 늦거나 빠질 수 있어요(2026-12-07 13:47 토크쇼 예약이 아예 안 돌았어요). [cron-job.org](https://cron-job.org) 같은 외부 크론이 아래 요청을 보내면 거의 정시에 시작돼요. `auto: true` 라서 매시 예약과 똑같이 "할 일 남았나"부터 보고, 이미 끝난 회차면 몇 초 만에 끝나요(여러 번 불러도 안전).

```
POST https://api.github.com/repos/Jojunhyeong/pi/actions/workflows/show.yml/dispatches
Authorization: Bearer <fine-grained 토큰: 이 레포만, Actions 읽기·쓰기>
Accept: application/vnd.github+json
Content-Type: application/json

{"ref":"main","inputs":{"auto":"true"}}
```
보낼 시각(한국): **13:05, 15:05, 21:05, 23:05** (뒤의 두 번은 앞이 실패했을 때 다시 시도). 매시 예약도 그대로 둬요.
토큰은 크론 서비스에만 넣고 저장소·로그·채팅에는 적지 않아요. 만료일을 정해 두고 만료 전에 새로 바꿔요.

## 손으로 할 일

- **토크쇼 프리미어**: 유튜브 API 로는 "최초 공개" 지정이 안 돼서, 업로드된 토크쇼를 유튜브 스튜디오에서 **최초 공개로 설정** 해야 해요(1분). 그래야 공개 시각에 실시간 채팅과 슈퍼챗이 열려요.
- **업로드 켜고 끄기**: 저장소 변수 `UPLOAD=on` 이면 자동 업로드(예약 공개), 아니면 렌더까지만 하고 영상은 Artifacts 에 남겨요.

## 채널 바꾸기

- `prompts/bible.md`: 채널 성격, 출연진 역할, **법적으로 지켜야 할 규칙**(실제 보도만, 실존 인물은 언급만, 의혹은 의혹으로, 상대측 입장 한 줄 소개 등)
- `prompts/cast.json`: 출연진 외모와 목소리. 캐리커처 필드는 `headW`(머리 폭), `nose`(코 크기), `build`(slim|stout), `hairStyle`(short|slick|comb|long|perm|none), `tie`, `glasses`, `outfit`(suit|cardigan), `badge`, `mustache` 예요.
- `prompts/engine.md`: 대본 JSON 형식(세트, 카메라, 헤드라인, 카드, 자리)
- `lib.mjs` 의 `PROGRAMS`: 편성표(공개 시각, 쇼츠 개수)

## Blender 캐릭터 모델

`blender/character.py` 가 `prompts/cast.json` 의 값(머리 폭, 코, 머리 모양, 옷 색 등)으로 캐릭터를 코드로만 만들어 `public/models/<id>.glb` 로 내보내요. 입 모양 셰이프키(open·wide·round·smile·frown)와 눈 깜빡임(blink)이 들어 있어요. cast 에 `"model": "<id>"` 가 있으면 렌더러가 그 모델을 써요(`src/GlbCaricature.tsx`). 없으면 코드로 그린 캐리커처(`src/Caricature.tsx`)를 써요.

```
pip install bpy                                   # Blender 파이썬(무료)
python3 blender/character.py bongpal --preview    # 모델 + 미리보기 그림(out/models/)
```
외주로 만든 모델도 부품 이름과 원점만 맞추면(파일 맨 위 설명 참고) 그대로 끼울 수 있어요.

## 채널 로고·배너

`assets/brand/` 에 있어요. `logo.png`(800×800, 프로필 사진)와 `banner.png`(2560×1440, 채널 배너, 가운데 1546×423 안에 글자와 캐릭터가 들어가 휴대폰에서도 잘리지 않아요)예요. 캐릭터 그림은 `node still.mjs assets/brand/logo.json` 처럼 우리 렌더러로 다시 뽑을 수 있고, 글자와 배치는 `brand.html` 에서 고쳐요.

## 로컬에서 시험하기

```
npm ci
# 키 없이 대본 파이프라인 시험(가짜 Claude 가 형식만 맞는 대본을 씀)
CLAUDE_BIN=tools/fake-claude.mjs node write.mjs --program news --date 2099-01-01
node tools/summary.mjs 2099-01-01 news
# 소리 없이 화면만 확인(스틸 몇 장)
TTS=silent node make.mjs stories/sample/news-sample.json --long --stills 1,3,4,5
# 렌더까지(업로드 안 함)
TTS=silent node run.mjs --program news --date 2099-01-01 --no-upload
```
- 크롬은 headless 셸만 써야 해요. 일반 크롬은 프레임이 깨져요(위쪽 검은 띠, 화면 반복). `CHROME` 을 비우면 Remotion 이 headless 셸을 내려받아요.
- 렌더 속도: 720p 기준 GitHub 4코어 서버에서 대략 영상 1분에 6~10분이 걸려요. 롱폼이 길어지면 `LONG_RES=720` 을 유지하세요.

## 공개 레포 주의

- 실행 요약(대본)과 Artifacts 는 누구나 볼 수 있어요. 대본은 공개 몇 시간 전에 보일 수 있고, 영상 파일은 올리지 않아요(시험 렌더 제외).
- 토큰과 키는 Secrets 에만 넣고, 워크플로는 예약 실행과 수동 실행으로만 돌아요(외부 PR 로는 실행되지 않아요).
