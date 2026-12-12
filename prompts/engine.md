# 화면 엔진이 그릴 수 있는 것 (대화 모드)

영상 한 편은 JSON 하나다. 맨 위 필드:
```json
{
  "title": "영상 제목과 같게",
  "mode": "dialogue",
  "captions": "bar",
  "show": { "name": "애국 시사극장", "color": "#c8102e" },
  "cast": { ...cast.json 에서 이 편에 나오는 배우만 그대로 복사... },
  "shots": [ ... ]
}
```
- `captions`: 16:9 롱폼(news, talk)은 `"bar"`(아래 띠 자막), 9:16 쇼츠(clip)는 `"big"`(가운데 큰 자막).
- `show.name`: 언제나 "애국 시사극장". `show.color` 는 "#c8102e".

## 컷(shot)
컷마다 **대사 한 줄을 한 배우가** 말한다. 대사 길이만큼 컷이 이어진다(한국어 TTS 는 1초에 약 5.5자).
```json
{
  "say": "첫 소식입니다. 정부가 어제 내년도 예산 수정안을 발표했습니다.",
  "speaker": "bongpal",
  "set": "newsdesk",
  "cam": "close:bongpal",
  "headline": "정부, 내년도 예산 수정안 발표",
  "actors": [
    { "id": "bongpal", "at": [-1.6, 0.6], "talk": true },
    { "id": "mina", "at": [1.6, 0.6], "face": -20 }
  ]
}
```
- `say`: 공백 빼고 **70자 이하**. 귀로 듣기 좋은 한두 문장. 숫자는 읽는 그대로("12조 원"). 따옴표 인용은 써도 된다(전부 speaker 목소리로 읽힌다).
- `speaker`: 이 컷에서 말하는 배우 id. **반드시** actors 안에 있어야 하고, 그 배우에게 `"talk": true` 를 준다.
- `set`: `newsdesk`(뉴스 스튜디오) 또는 `talkshow`(토크쇼 세트). 콩트 코너는 `street`, `park`, `room`, `shop`, `school`, `kitchen` 도 쓸 수 있다.
- `cam`: `wide`(전체), `mid`(여럿 상반신), `high`(위에서), `close:<id>`(한 사람), `face:<id>`(얼굴 크게). 말하는 사람 close 를 기본으로, 반응 컷과 wide 를 섞어 리듬을 만든다. 같은 구도가 4컷 넘게 이어지지 않게 한다.
- `headline` (선택, news): 아래 헤드라인 띠 문구, **34자 이하**. 바꿀 때까지 이어진다. 새 소식을 시작하는 컷에 붙인다. 빈 문자열 `""` 을 주면 띠를 내린다.
- `card` (선택): 화면 위쪽 큰 글씨 카드, **60자 이하**, 그 컷 동안만. 실제 발언 인용, 숫자, "작년: '…' → 올해: '…'" 비교에 쓴다. 실존 인물의 발언은 실제 보도된 그대로만.
- `stamp` (선택): 채널 시그니처 「내로남불 지수」 도장 `{ "score": 1~5 정수, "what": "무엇에 매긴 점수인지 20자 이하" }`. 화면 가운데 빨간 도장으로 크게 찍힌다(그 컷 동안 card 는 숨김). 같은 컷에 `"sfx": "thud"` 를 넣어 쿵 소리를 낸다.
- `music` (선택): `happy`, `tense`, `sad`, `magic`, `none`. 바뀔 때까지 이어진다. 1번 컷에 정한다. 뉴스는 tense, 웃긴 대목은 happy.
- `sfx` (선택): `pop`, `sparkle`, `boing`, `whoosh`, `thud`, `ding`, `fail`, `tada`, `vanish`. 펀치라인에 `boing`·`fail`, 숫자 공개에 `ding`, 화제 전환에 `whoosh`.
- `punch` (선택): true 면 카메라가 확 다가가며 흔들린다. 반전이나 최고 펀치라인에만, 롱폼에서 6번 이하.

## 배우 자리
- **newsdesk**: 앵커 둘이면 `bongpal` [-1.6, 0.6], `mina` [1.6, 0.6]. 혼자면 [0, 0.6]. face 는 0(카메라). 서로 말을 주고받을 때 듣는 쪽은 상대 쪽으로 face ±20.
- **talkshow**: 의자 네 개. 모두 `"sit": true`.
  - 자리 1 [-3.6, 0.8] face 60 (진행자 bongpal)
  - 자리 2 [-1.2, -0.4] face 20
  - 자리 3 [1.2, -0.4] face -20
  - 자리 4 [3.6, 0.8] face -60
  한 편 안에서 자리를 바꾸지 않는다.
- 콩트 세트: x -8~8, z -3.5~7. 두 사람이 마주 보면 왼쪽 face 60, 오른쪽 face -60.

## 배우 필드
- `id`, `at` [x, z] (필수)
- `face`: 도. 0 = 카메라, 90 = 화면 오른쪽, -90 = 왼쪽.
- `talk`: 말하는 배우는 true.
- `sit`: talkshow 에서는 모두 true.
- `pose`: `idle`, `point`, `wave`, `cheer`, `shock`, `angry`, `laugh`, `sad`, `cry`, `hug`, `sleep`, `fall`, `eat`. (`walk`/`run` 은 `to` 가 있어야 하고 콩트에서만.) 앉은 배우는 point, shock, angry, laugh, sad, wave 정도만.
- `mood`: `normal`, `happy`, `sad`, `shock`, `cry`, `angry`, `sleep`.
- `hold`: 손에 든 소품 `note`, `phone`, `book`, `coin`, `box`, `trophy`, `key`, `star`, `heart` 등. `label`: 머리 위 5자 이하 글자나 숫자.
