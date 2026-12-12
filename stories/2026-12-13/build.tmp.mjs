// 임시 생성기: 대본 JSON 세 편을 만든 뒤 지운다.
import { readFileSync, writeFileSync } from 'node:fs'
const root = '/home/runner/work/pi/pi'
const allCast = JSON.parse(readFileSync(`${root}/prompts/cast.json`, 'utf8'))
const pick = (ids) => Object.fromEntries(ids.map((i) => [i, allCast[i]]))
const top = (title, captions, ids, shots) => ({
  title, mode: 'dialogue', look: 'studio', captions,
  show: { name: '애국 시사극장', color: '#c8102e' }, cast: pick(ids), shots,
})

function D(speaker, say, o = {}) {
  const { bp = {}, mn = {}, cam, ...rest } = o
  return {
    say, speaker, set: 'newsdesk', cam: cam ?? `close:${speaker}`, ...rest,
    actors: [
      { id: 'bongpal', at: [-1.6, 0.6], face: speaker === 'bongpal' ? 0 : 20, ...(speaker === 'bongpal' ? { talk: true } : {}), ...bp },
      { id: 'mina', at: [1.6, 0.6], face: speaker === 'mina' ? 0 : -20, ...(speaker === 'mina' ? { talk: true } : {}), ...mn },
    ],
  }
}
function S(say, o = {}) {
  const { a = {}, cam, ...rest } = o
  return { say, speaker: 'sunduk', set: 'newsdesk', cam: cam ?? 'close:sunduk', ...rest, actors: [{ id: 'sunduk', at: [0, 0.6], face: 0, talk: true, ...a }] }
}
function K(speaker, say, o = {}) {
  const { g = {}, s = {}, cam, ...rest } = o
  return {
    say, speaker, set: 'street', cam: cam ?? `close:${speaker}`, ...rest,
    actors: [
      { id: 'gapsu', at: [-2.2, 0.8], face: 60, ...(speaker === 'gapsu' ? { talk: true } : {}), ...g },
      { id: 'sunduk', at: [2.0, 0.8], face: -60, ...(speaker === 'sunduk' ? { talk: true } : {}), ...s },
    ],
  }
}
const G = (say, o = {}) => { const { a = {}, cam, ...rest } = o; return { say, speaker: 'gangcheol', set: 'street', cam: cam ?? 'close:gangcheol', ...rest, actors: [{ id: 'gangcheol', at: [0, 1.0], face: 0, talk: true, ...a }] } }
const shopS = (say, o = {}) => { const { a = {}, cam, ...rest } = o; return { say, speaker: 'sunduk', set: 'shop', cam: cam ?? 'close:sunduk', ...rest, actors: [{ id: 'sunduk', at: [0, -2.3], face: 0, talk: true, ...a }] } }

const news = [
  D('mina', "남의 스쿨존 위반 4번엔 '난폭 운전'이라고 했습니다. 본인이 8번이면, 뭐라고 해야 할까요?", { cam: 'face:mina', card: '2024년: 남 4번 → "난폭 운전" / 2026년: 본인 8번 → ?', music: 'tense', sfx: 'thud', mn: { pose: 'shock', mood: 'shock' } }),
  D('bongpal', '12월 13일 일요일 아침, 애국 시사극장 아침뉴스 봉팔입니다.', { cam: 'mid', headline: '애국 시사극장 아침뉴스', bp: { pose: 'wave' } }),
  D('mina', '미나입니다. 오늘의 헤드라인 세 줄, 먼저 보시죠.', { cam: 'mid', mn: { pose: 'wave' } }),
  D('bongpal', "하나. 남의 스쿨존 위반엔 '난폭 운전', 본인 8건엔 '송구하다'. 문체부 장관 후보자 청문회입니다.", { card: '① 스쿨존 8건 장관 후보자 "송구"', sfx: 'pop' }),
  D('mina', "둘. 대학가 시국선언에 민주당이 '무겁게 새기겠다'고 했습니다. 그런데 다음 문장이 '허나'였습니다.", { card: '② "무겁게 새기겠다" → "허나"', sfx: 'pop' }),
  D('bongpal', "셋. 대통령 출국 직전 '국익' 공방, 그리고 한준호 후보자를 두고 여당 안에서도 '결단'이 나왔습니다.", { card: '③ 출국 직전 국익 공방 · 여당서도 "결단해야"', sfx: 'pop' }),

  D('bongpal', '첫 소식입니다. 강유정 문화체육관광부 장관 후보자의 인사청문회가 지난 11일 열렸습니다.', { headline: '강유정 문체부 장관 후보자, 스쿨존 위반 8건 사과', sfx: 'whoosh' }),
  D('bongpal', '강 후보자는 어린이보호구역, 스쿨존 교통법규 위반에 거듭 고개를 숙였습니다.', { cam: 'mid' }),
  D('mina', '숫자부터 보시죠. 국민의힘 김석기 의원실이 경찰청에서 받은 자료입니다.', { mn: { pose: 'point' } }),
  D('mina', '강 후보자 명의 차량이 2022년부터 2025년까지 스쿨존에서 속도·신호 위반으로 8건 적발됐습니다.', { card: '스쿨존 속도·신호 위반 8건 (2022~2025, 김석기 의원실·경찰청 자료)', sfx: 'ding' }),
  D('mina', '도로교통법 위반은 모두 26건, 과태료는 123만 6천 원이었다고 헤럴드경제가 전했습니다.', { card: '도로교통법 위반 26건 · 과태료 123만6000원 (헤럴드경제)' }),
  D('bongpal', '후보자 입장부터 들어 보겠습니다. 청문회에서 강 후보자는 이렇게 답했습니다.', { cam: 'mid' }),
  D('bongpal', "'모두 제가 운전한 것은 아니지만 법규를 위반한 부분에 대해서는 송구하다.'", { card: '강유정 "모두 제가 운전한 것은 아니지만 … 송구하다"' }),
  D('mina', '국회에 들어온 뒤로는 자기 차를 남편이 거의 운전했다고도 설명했습니다.', { cam: 'mid' }),
  D('bongpal', '여기까지면 흔한 사과입니다. 그런데 미나 기자, 2024년 기록이 하나 있다면서요?', { bp: { pose: 'point' } }),
  D('mina', '기록은 거짓말을 안 합니다. 2024년 11월, 박장범 KBS 사장 후보자의 스쿨존 위반이 알려졌습니다.', { cam: 'face:mina', mn: { hold: 'note' } }),
  D('mina', "4차례였습니다. 당시 민주당 원내대변인이던 강 후보자는 '스쿨존에서 난폭 운전을 일삼았다'고 했습니다.", { card: '2024년 강유정 "스쿨존에서 난폭 운전을 일삼았다"', mn: { hold: 'note' } }),
  D('mina', "그리고 '송곳 검증으로 반드시 사장 선임을 막아내겠다'고 했습니다.", { card: '2024년 "송곳 검증으로 반드시 사장 선임을 막아내겠다"', mn: { hold: 'note', pose: 'point' } }),
  D('bongpal', '잠깐만요. 남은 4번이 난폭 운전이고, 본인은 8번인데요?', { cam: 'face:bongpal', sfx: 'boing', bp: { pose: 'shock', mood: 'shock' } }),
  D('mina', '정리하면 이렇습니다. 남이 4번이면 난폭 운전, 내가 8번이면 송구합니다.', { cam: 'face:mina', card: '남: 4번 → "난폭 운전" / 나: 8번 → "송구하다"', sfx: 'fail', punch: true }),
  D('bongpal', '송곳 검증이라더니, 본인 차례가 오니 송곳이 솜방망이로 바뀌었습니다.', { cam: 'mid', bp: { pose: 'laugh' } }),
  D('mina', "청문회에서 배현진 의원은 '준법의식이 마비된 상습 무법 운전자로 비칠 수밖에 없는 기록'이라고 했습니다.", { card: '배현진 "…상습 무법 운전자로 비칠 수밖에 없는 기록"' }),
  D('bongpal', '과태료는 차 주인에게 나오니 누가 운전했는지는 확인되지 않았습니다. 명의자 책임은 후보자도 인정했습니다.', { cam: 'mid' }),
  S("아이고, 남의 집 애가 한 번 넘어지면 '애를 어떻게 키웠냐' 하더니, 자기 애는 여덟 번인디 '송구하다'여?", { cam: 'face:sunduk', headline: '할머니 한 말씀', sfx: 'pop', a: { pose: 'shock', mood: 'shock' } }),
  S('시장에서 그렇게 장사하면 사흘 만에 망혀! 남의 저울은 송곳으로 재고, 내 저울은 눈대중이여?', { sfx: 'boing', a: { pose: 'point', hold: 'coin' } }),

  D('bongpal', '청문회에선 돈 이야기도 나왔습니다. 의원직을 그만두며 남은 후원금을 보좌진에게 나눠 준 일입니다.', { headline: '후원금 1억5천만 원 전별금…"30분 만에 실직자"', sfx: 'whoosh' }),
  D('mina', '금액은 1억 5113만여 원, 받은 사람은 보좌진 9명입니다.', { card: '남은 후원금 1억 5113만여 원 → 보좌진 9명 전별금', sfx: 'ding' }),
  D('mina', '이 일은 정치자금법 위반 혐의로 고발돼 경찰이 수사하고 있습니다. 아직 혐의 단계입니다.', { cam: 'mid' }),
  D('bongpal', "후보자는 '매우 예외적인 상황'이었다고 해명했습니다. 선관위 유권해석과 대법원 판례도 참고했다고 했습니다.", {}),
  D('bongpal', "그러면서 이렇게 말했습니다. '보좌진들은 30분 만에 실직자가 됐다.'", { card: '강유정 "보좌진들은 30분 만에 실직자가 됐다"' }),
  D('mina', '대통령 취임식 직후 오전 11시 반에 보좌진에게 알리고, 오후 2시에 대통령실로 출근했다는 설명입니다.', { cam: 'mid' }),
  D('bongpal', '30분 만의 실직에 1억 5천만 원. 이런 위로금이면 줄 서서 실직하겠다는 분 많겠습니다.', { cam: 'face:bongpal', sfx: 'boing', bp: { pose: 'laugh' } }),
  D('mina', "같은 당 최민희 의원도 '후원금을 보좌진 전별금으로 쓰는 게 원칙은 아니'라고 했습니다.", { card: '최민희 "후원금을 보좌진 전별금으로 쓰는 게 원칙은 아니"' }),
  D('mina', "'남으면 국고에 귀속하거나 당에 내는 게 기본'이라고도 했죠. 그런데 바로 이어서요.", { mn: { pose: 'point' } }),
  D('mina', '후보자의 경우는 특별한 정황상 이해가 된다는 취지로 말했습니다.', { card: '최민희 "후보자(의 경우)는 특별한 정황상 이해가 된다"', sfx: 'ding' }),
  D('bongpal', '원칙은 아닌데 이해는 된다. 원칙에도 우리 편 전용 할인 쿠폰이 있는 모양입니다.', { cam: 'face:bongpal', sfx: 'fail', mn: { pose: 'laugh' } }),
  D('bongpal', '사실만 전해드렸습니다. 판단은 여러분 몫입니다.', {}),

  D('bongpal', '다음 소식입니다. 대법원장 탄핵소추 뒤 대학가에서 반대 시국선언이 잇따르고 있습니다.', { cam: 'mid', headline: '대학가 시국선언에 민주당 "무겁게 새기겠다…허나"', sfx: 'whoosh' }),
  D('mina', '데일리안 집계로 수도권 대학 11곳, 지방 대학 12곳, 고등학교 3곳까지 나왔습니다.', { card: '시국선언: 수도권 11곳 · 지방 12곳 · 고교 3곳 (데일리안 집계)', sfx: 'ding' }),
  D('mina', '서울대, 고려대, 연세대 등 15개 대학 학생 대표들은 전국 공동행동 기구를 꾸리기로 했습니다.', {}),
  D('mina', "뉴스1은 '민주 텃밭' 전남·광주에서도 목포대, 순천대 총학생회 등이 성명을 냈다고 전했습니다.", { cam: 'mid' }),
  D('bongpal', '민주당이 어제 답을 내놨습니다. 봉건우 상근부대변인의 브리핑입니다.', {}),
  D('bongpal', "'진심이 담긴 시국선언과 목소리들을 낮은 자세로 무겁게 새기겠다.'", { card: '봉건우(민주) "…낮은 자세로 무겁게 새기겠다"' }),
  D('mina', '여기까지는 좋았습니다. 그런데 바로 다음 문장입니다.', { cam: 'face:mina', mn: { pose: 'point' } }),
  D('mina', "'허나, 삼권분립과 사법부의 독립 침해 등의 문제제기는 민주당의 탄핵소추 취지에는 부합하지 않는 주장이다.'", { card: '"허나, …문제제기는 민주당의 탄핵소추 취지에는 부합하지 않는 주장이다"', sfx: 'thud' }),
  D('bongpal', '무겁게 새긴 시간, 정확히 한 문장이었습니다.', { cam: 'face:bongpal', sfx: 'boing', punch: true, bp: { pose: 'shock', mood: 'shock' } }),
  D('mina', "민주당은 이번 탄핵이 헌법 제65조에 따른 '국회의 정당한 견제 장치'라는 입장입니다.", { cam: 'mid' }),
  D('bongpal', '학생들 목소리는 무겁게 새기되, 내용은 틀렸다. 새긴 게 아니라 지우개로 지운 것 같습니다.', { sfx: 'fail' }),
  D('mina', '국민의힘은 어제 울산에서 탄핵 규탄대회를 열었습니다. 국민의힘 추산 약 5천 명이 모였습니다.', { headline: '국민의힘, 울산서 대법원장 탄핵 규탄대회' }),
  D('mina', '장동혁 대표는 김상환 헌법재판소장의 형이 민주당 김준환 의원이라는 점을 들었습니다.', { cam: 'mid' }),
  D('mina', "'형이 찬성해서 헌재로 보낸 탄핵안을 동생이 소장인 헌재가 판결하게 생겼다'며 '봉숭아 학당'이라고 했습니다.", { card: '장동혁 "형이 찬성해서 헌재로 보낸 탄핵안을 동생이 소장인 헌재가 판결"' }),
  D('bongpal', '공정성 문제는 국민의힘의 주장입니다. 판단은 헌재가, 그리고 국민이 합니다.', {}),
  S("그러니께 한마디로 이거여. '잘못했소, 허나' 하는 사과는 사과가 아니여.", { cam: 'face:sunduk', headline: '할머니 한 말씀', sfx: 'pop', a: { pose: 'point' } }),
  S("우리 가게서 손님한테 '죄송합니다, 허나 손님이 틀렸어요' 해 봐. 그 손님 다시는 안 와!", { sfx: 'boing', a: { pose: 'laugh', mood: 'happy' } }),

  D('bongpal', "세 번째 소식. 이재명 대통령이 오늘 G20 순방길에 오릅니다. 출국 직전 '국익' 공방이 붙었습니다.", { cam: 'mid', headline: '외교장관 청문보고서 불발…출국 직전 "국익" 공방', sfx: 'whoosh' }),
  D('mina', '임웅순 외교부 장관 후보자의 청문보고서가 채택되지 못했습니다. 국민의힘 소속 외통위원장이 11일 회의를 열지 않았습니다.', {}),
  D('mina', "민주당 이주희 원내대변인은 '국민의힘에 국익은 없다'고 했습니다.", { card: '이주희(민주) "국민의힘에 국익은 없다"' }),
  D('bongpal', "국민의힘 박성훈 수석대변인은 '그토록 국익이 걱정된다면 대법원장 탄핵 강행에 대해 국민 앞에 사죄하고'", { card: '박성훈(국힘) "그토록 국익이 걱정된다면 … 국민 앞에 사죄하고"' }),
  D('bongpal', '정국 정상화를 위한 책임 있는 조치부터 내놓으라고 받아쳤습니다.', { cam: 'mid' }),
  D('mina', '날짜를 볼까요. 대법원장 탄핵안 가결은 10일, 대통령 출국은 13일. 사흘 차이입니다.', { card: '10일 대법원장 탄핵 가결 → 13일 대통령 G20 출국', sfx: 'ding', mn: { pose: 'point' } }),
  D('bongpal', '출국 사흘 전에 헌정사 첫 대법원장 탄핵을 처리해 놓고, 이틀 뒤에 국익을 찾습니다.', {}),
  D('bongpal', "집에 큰 공사판을 벌여 놓고, 손님 오기 전날 '왜 청소 안 도와주냐' 하는 격입니다.", { cam: 'face:bongpal', sfx: 'boing', mn: { pose: 'laugh' } }),

  D('bongpal', '마지막 소식입니다. 한준호 행안부 장관 후보자를 두고 이번엔 여당 안에서 목소리가 갈렸습니다.', { cam: 'mid', headline: '한준호 후보자, 여당 안에서도 "결단해야"', sfx: 'whoosh' }),
  D('mina', "YTN에 따르면 한 민주당 의원은 후보자가 '스스로 거취를 결단해야' 한다고 했습니다.", { card: '민주당 의원 "스스로 거취를 결단해야"' }),
  D('mina', "반면 지도부 관계자는 '결격 사유는 아니라고 본다'며 임명 강행 수순을 내다봤습니다.", { card: '지도부 관계자 "결격 사유는 아니라고 본다"' }),
  D('bongpal', "국민의힘은 '오만의 극치'라고 했습니다.", {}),
  D('bongpal', "한 지붕 아래 '결단하라'와 '문제없다'. 이 집은 가훈이 두 개인가 봅니다.", { cam: 'face:bongpal', sfx: 'fail', bp: { pose: 'laugh' } }),
  S('장사꾼은 다 알어. 자기 식구도 고개 젓는 물건을, 손님한테는 꼭 팔겄다고?', { cam: 'face:sunduk', headline: '할머니 한 말씀', sfx: 'pop', a: { pose: 'shock', mood: 'shock' } }),

  D('bongpal', '자, 쉬어 가는 시간. 곽갑수 1분 극장! 물론 가상의 인물, 가상의 이야기입니다.', { cam: 'mid', headline: '곽갑수 1분 극장 (가상 콩트)', music: 'happy', sfx: 'whoosh', bp: { pose: 'point' } }),
  K('gapsu', '어린이 안전 지킴이 곽갑수입니다! 학교 앞 과속 차량, 송곳처럼 잡아내겠습니다!', { cam: 'wide', headline: '', g: { pose: 'cheer', mood: 'happy' } }),
  K('sunduk', '곽 의원님, 마침 잘 왔네. 이 학교 앞 과태료 딱지, 차 번호가 의원님 차여.', { s: { pose: 'point', hold: 'note' } }),
  K('gapsu', '제 차가요? 제가 언제 그랬습니까?', { cam: 'face:gapsu', sfx: 'boing', g: { pose: 'shock', mood: 'shock' } }),
  K('sunduk', '한 장이 아니여. 여덟 장이여.', { cam: 'mid', sfx: 'ding', s: { hold: 'note', label: '8장' } }),
  K('gapsu', '그건 그때고, 지금은 지금입니다! 그리고 운전은 제가 한 게 아닙니다!', { g: { pose: 'point' } }),
  K('sunduk', '그럼 누가 했는디?', { s: { mood: 'angry' } }),
  K('gapsu', '차가 알아서 갔습니다! 요즘 차가 얼마나 똑똑한데요!', { sfx: 'fail', g: { pose: 'cheer', mood: 'happy' } }),
  K('sunduk', '그럼 그 똑똑한 차를 지킴이로 뽑지, 왜 의원님을 뽑았댜!', { cam: 'mid', sfx: 'boing', punch: true, s: { pose: 'angry', mood: 'angry' }, g: { pose: 'fall' } }),

  D('bongpal', '오늘의 한 줄입니다. 남의 4번은 난폭 운전, 내 8번은 송구합니다.', { headline: '오늘의 한 줄', music: 'tense', card: '남의 4번 = "난폭 운전" / 내 8번 = "송구"' }),
  D('mina', '할머니, 오늘 내로남불 지수는 몇 점입니까?', { cam: 'mid', mn: { face: 20 } }),
  S('이건 내로남불 지수 별 넷이여!', { cam: 'face:sunduk', stamp: { score: 4, what: '남 4번 난폭, 내 8번 송구' }, sfx: 'thud', a: { pose: 'angry', mood: 'angry' } }),
  S('다섯 주려다, 청문회서 송구하다고 사과는 했으니께 하나 깎았어.', { a: { pose: 'point' } }),
  D('bongpal', '송곳은 남한테만, 솜방망이는 나한테만. 사실만 전해드렸습니다. 판단은 여러분 몫입니다.', { cam: 'face:bongpal', sfx: 'fail', punch: true }),

  D('mina', '오늘 저녁 8시 토크쇼에서는 강철 논객과 순덕 할머니가 오늘 소식을 더 맵게 파헤칩니다.', { cam: 'mid', headline: '오늘 저녁 8시 토크쇼', music: 'happy' }),
  D('bongpal', '구독, 좋아요, 그리고 알림 설정까지 눌러 주시면 매일 아침 8시에 찾아갑니다.', { bp: { pose: 'point' } }),
  D('mina', '주말 아침, 오늘도 안전하게 출발하세요. 학교 앞에선 천천히요.', { cam: 'mid', mn: { pose: 'wave' } }),
  D('bongpal', '지금까지 애국 시사극장 아침뉴스, 봉팔이었습니다. 내일 아침에 뵙겠습니다.', { cam: 'mid', bp: { pose: 'wave' } }),
  D('mina', '미나였습니다. 감사합니다!', { cam: 'wide', bp: { pose: 'wave' }, mn: { pose: 'wave' } }),
]

const clip1 = [
  D('mina', "스쿨존 4번 위반을 '난폭 운전'이라던 사람, 본인은 몇 번이었을까요?", { cam: 'face:mina', card: '남 4번 = "난폭 운전" / 본인은 몇 번?', music: 'tense', sfx: 'thud', mn: { pose: 'shock', mood: 'shock' } }),
  D('bongpal', '강유정 문체부 장관 후보자입니다. 2024년, 박장범 KBS 사장 후보자의 스쿨존 위반 4번을 두고 한 말입니다.', {}),
  D('mina', "'스쿨존에서 난폭 운전을 일삼았다.' '송곳 검증으로 반드시 사장 선임을 막아내겠다.'", { card: '2024년 강유정 "스쿨존에서 난폭 운전을 일삼았다"', mn: { hold: 'note' } }),
  D('bongpal', '그런데 본인 명의 차량은 스쿨존에서만 8건 적발됐습니다. 국민의힘 김석기 의원실 자료입니다.', { card: '본인 명의 차량 스쿨존 위반 8건 (김석기 의원실·경찰청 자료)', sfx: 'ding', bp: { pose: 'shock', mood: 'shock' } }),
  D('mina', "11일 청문회에서 후보자는 '모두 제가 운전한 것은 아니지만 법규를 위반한 부분에 대해서는 송구하다'고 했습니다.", {}),
  G('아니, 이게 말이 됩니까! 남이 4번이면 난폭 운전이고, 내가 8번이면 송구합니까!', { cam: 'face:gangcheol', sfx: 'boing', punch: true, a: { pose: 'angry', mood: 'angry' } }),
  D('mina', '의원직을 그만두며 남은 후원금 1억 5천여만 원을 보좌진 9명에게 준 일도 고발돼 경찰이 수사 중입니다.', { cam: 'mid', card: '후원금 1억 5113만여 원 → 보좌진 9명 (정치자금법 위반 혐의 고발)' }),
  D('bongpal', "후보자는 '보좌진들은 30분 만에 실직자가 됐다'며 예외적인 상황이었다고 해명했습니다.", {}),
  S('이건 내로남불 지수 별 넷이여! 사과는 했으니께 하나 깎았어.', { cam: 'face:sunduk', stamp: { score: 4, what: '남 4번 난폭, 내 8번 송구' }, sfx: 'thud', a: { pose: 'angry', mood: 'angry' } }),
  D('mina', '매일 아침 8시 애국 시사극장, 구독하고 받아 보세요!', { cam: 'mid', bp: { pose: 'wave' }, mn: { pose: 'wave' } }),
]

const clip2 = [
  shopS("'무겁게 새기겠다' 해 놓고, 바로 다음 말이 '허나'여. 누가 그랬게?", { cam: 'face:sunduk', card: '"무겁게 새기겠다" → 바로 다음 문장 "허나"', music: 'tense', sfx: 'thud', a: { pose: 'shock', mood: 'shock' } }),
  D('bongpal', '민주당입니다. 대법원장 탄핵소추에 반대하는 대학가 시국선언이 이어지자, 어제 내놓은 답입니다.', {}),
  D('mina', '데일리안 집계로 수도권 대학 11곳, 지방 대학 12곳, 고교 3곳. 텃밭 호남의 전남대도 있습니다.', { card: '시국선언: 수도권 11곳 · 지방 12곳 · 고교 3곳 (데일리안 집계)', sfx: 'ding' }),
  D('bongpal', "봉건우 상근부대변인은 '시국선언과 목소리들을 낮은 자세로 무겁게 새기겠다'고 했습니다.", { card: '봉건우(민주) "…낮은 자세로 무겁게 새기겠다"' }),
  D('mina', "그리고 바로 '허나, 삼권분립과 사법부의 독립 침해 등의 문제제기는'", { cam: 'face:mina', mn: { pose: 'point' } }),
  D('mina', "'민주당의 탄핵소추 취지에는 부합하지 않는 주장이다'라고 했습니다.", { card: '"허나, …탄핵소추 취지에는 부합하지 않는 주장이다"', sfx: 'thud' }),
  D('bongpal', "민주당은 탄핵이 '국회의 정당한 견제 장치'라는 입장입니다. 그런데 무겁게 새긴 시간, 딱 한 문장이었습니다.", { cam: 'face:bongpal', sfx: 'fail' }),
  G('아니, 이게 말이 됩니까! 새긴 게 아니라 연필로 쓰고 바로 지운 거지요!', { cam: 'face:gangcheol', sfx: 'boing', punch: true, a: { pose: 'angry', mood: 'angry' } }),
  shopS('이건 내로남불 지수 별 셋이여! 듣는 척은 했으니께 둘 깎았어.', { stamp: { score: 3, what: '새기겠다 직후 허나' }, sfx: 'thud', a: { pose: 'point', mood: 'angry' } }),
  D('mina', '매일 아침 8시 애국 시사극장, 구독하고 받아 보세요!', { cam: 'mid', bp: { pose: 'wave' }, mn: { pose: 'wave' } }),
]

const T = {
  news: '"난폭 운전"이라더니 본인은 스쿨존 8번? 장관 후보자 "송구"…민주당은 "무겁게 새기겠다, 허나"',
  clip1: '스쿨존 4번에 "난폭 운전"이라더니 본인은 8번? 문체부 장관 후보자 청문회서 "송구하다"',
  clip2: '"무겁게 새기겠다" 다음 문장이 "허나"? 대학가 탄핵 반대 시국선언에 민주당 답변',
}
const dir = `${root}/stories/2026-12-13`
const out = (f, o) => writeFileSync(`${dir}/${f}`, JSON.stringify(o, null, 1) + '\n')
out('news.json', top(T.news, 'bar', ['bongpal', 'mina', 'sunduk', 'gapsu'], news))
out('news-clip1.json', top(T.clip1, 'big', ['bongpal', 'mina', 'gangcheol', 'sunduk'], clip1))
out('news-clip2.json', top(T.clip2, 'big', ['bongpal', 'mina', 'gangcheol', 'sunduk'], clip2))
for (const [k, v] of Object.entries(T)) console.log(k, 'title len', v.length)
news.forEach((s, i) => { if (/^face:(sunduk|gangcheol|mina)/.test(s.cam)) console.log('face shot', i + 1, s.cam) })
for (const [n, arr] of [['news', news], ['clip1', clip1], ['clip2', clip2]])
  arr.forEach((s, i) => { const c = s.say.replace(/\s/g, '').length; if (c > 70) console.log(n, i + 1, 'say', c); if (s.card && s.card.length > 60) console.log(n, i + 1, 'card', s.card.length) })
