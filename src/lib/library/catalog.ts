/**
 * 관리자 서재: 계획표·교재 칸의 글에서 문제집과 인강을 알아보는 목록.
 * 새 책이나 강의가 생기면 여기에 한 줄 추가한다. 표지는 public/workbook-covers/<이름>.webp (시리즈 대표 한 권)
 */

export type LibraryKind = "workbook" | "lecture" | "textbook";

type CatalogItem = {
  name: string;
  re: RegExp;
  /** 과목이 정해진 책. 없으면 글의 앞뒤 말로 과목을 정한다 */
  subject?: string;
  /** 표지 파일 이름. 과목마다 표지가 다르면 과목별로 적는다 */
  cover?: string | Record<string, string>;
};

export const WORKBOOKS: CatalogItem[] = [
  { name: "마더텅", re: /마더텅|빨더텅|검더텅/, cover: { 국어: "matheotong-kor", 영어: "matheotong-eng", 과학: "matheotong-sci", 사회: "matheotong-soc" } },
  { name: "자이스토리", re: /자이\s?스토리|(?<![가-힣])자이(?=[는 ]|$)/, cover: { 국어: "xistory-kor", 수학: "xistory-math" } },
  { name: "EBS 수능특강 라이트", re: /수특\s?(라이트|라(?![가-힣])|Light)|수능\s?특강\s*(라이트|Light)/i, subject: "영어", cover: "suneung-light" },
  { name: "EBS 수능특강", re: /수특(?!\s?(라이트|라(?![가-힣])|Light))|수능\s?특강(?!\s*(라이트|Light))/i, cover: { 국어: "suneung-teukgang-kor", 영어: "suneung-teukgang-eng", 사회: "suneung-teukgang-soc" } },
  { name: "EBS 수능완성", re: /수완(?![가-힣])|수능\s?완성/, cover: { 국어: "wanseong-kor" } },
  { name: "EBS 올림포스", re: /올림포스/, cover: { 수학: "olympos-math" } },
  { name: "EBS 개념완성", re: /EBS.*개념\s?완성|(?<!반가웅 )개념완성\s*(세계|\d|사료|물리|화학)/ },
  { name: "EBS 고등예비과정", re: /고등\s?예비/, cover: { 국어: "yebi-kor", 영어: "yebi-eng", 수학: "yebi-math", 사회: "yebi-soc", 과학: "yebi-sci" } },
  { name: "EBS 수능기출의 미래", re: /기출의\s?미래/, cover: { 수학: "mirae" } },
  { name: "평가문제집", re: /평가\s?문제집|평문(?![가-힣])/ },
  { name: "자습서", re: /자습서/ },
  { name: "족보닷컴", re: /족보\s?닷컴/ },
  { name: "씨뮬", re: /씨뮬/, cover: "ssimul" },

  { name: "매3비·매3문", re: /매\s?[3삼]\s?[비문]/, subject: "국어", cover: "mae3bi" },
  { name: "피램", re: /피램|생각의 전개|생각의 발단/, subject: "국어", cover: "piram" },
  { name: "마닳", re: /마닳/, subject: "국어" },
  { name: "이감", re: /이감/, subject: "국어", cover: "igam" },
  { name: "한수 모의고사", re: /한수 (모고|모의|\d)/, subject: "국어" },
  { name: "간쓸개", re: /간쓸개/, subject: "국어", cover: "gansseul" },
  { name: "국정원", re: /국정원/, subject: "국어", cover: "gukjeongwon" },
  { name: "국일만", re: /국일만|국치독/, subject: "국어", cover: "gukilman" },
  { name: "강민철 기출DB", re: /기출\s?DB|이기분/, subject: "국어" },

  { name: "쎈", re: /[쎈쏀]/, subject: "수학", cover: "ssen" },
  { name: "개념원리", re: /개념\s?원리/, cover: { 수학: "gaenyeom" } },
  { name: "RPM", re: /RPM|알피엠/i, subject: "수학", cover: "rpm" },
  { name: "고쟁이", re: /고쟁이/, subject: "수학", cover: "gojaengi" },
  { name: "블랙라벨", re: /블랙\s?라벨/, subject: "수학", cover: "blacklabel" },
  { name: "마플", re: /마플/, subject: "수학", cover: "mapl" },
  { name: "일품", re: /일품/, subject: "수학", cover: "ilpum" },
  { name: "어삼쉬사", re: /어삼쉬사/, subject: "수학", cover: "eosam" },
  { name: "수분감", re: /수분감/, subject: "수학" },
  { name: "너기출", re: /너기출/, subject: "수학", cover: "neogichul" },
  { name: "N기출", re: /N\s?기출/i, subject: "수학", cover: "ngichul" },
  { name: "기출생각집(기생집)", re: /기생집|기출생각집/, subject: "수학" },
  { name: "짱 쉬운·짱 중요한 유형", re: /짱\s?(쉬|중요)/, subject: "수학", cover: "jjang" },
  { name: "한완수·한완기", re: /한완[수기]/, subject: "수학", cover: "hanwansu" },
  { name: "이해원 N제", re: /이해원/, subject: "수학", cover: "leehaewon" },
  { name: "4의 규칙", re: /4의\s?규칙/, subject: "수학" },
  { name: "하사십", re: /하사십/, subject: "수학" },
  { name: "일등급 수학", re: /일등급 수학/, subject: "수학", cover: "ildeunggeup" },
  { name: "풍산자", re: /풍산자/, subject: "수학" },

  { name: "워드마스터", re: /워드\s?마스터|워마(?![가-힣])|수능\s?2000/, subject: "영어", cover: "wordmaster" },
  { name: "천일문", re: /천일문/, subject: "영어", cover: "cheonilmun" },
  { name: "능률보카", re: /능률\s?(voca|보카)|능보/i, subject: "영어", cover: "neungyul" },
  { name: "매3영", re: /매\s?[3삼]\s?영/, subject: "영어", cover: "mae3young" },
  { name: "어휘끝", re: /어휘끝/, subject: "영어", cover: "eohwikkeut" },

  { name: "완자 기출픽", re: /기출\s?(픽|PICK)/i, cover: { 과학: "pick-sci", 사회: "pick-soc", 한국사: "pick-his" } },
  { name: "완자", re: /완자(?!\s*(화학|생명)?\s*기출\s?(픽|PICK))/i, cover: { 과학: "wanja-sci", 사회: "wanja-soc" } },
  { name: "하이탑", re: /하이탑|high\s?top/i, subject: "과학", cover: "hightop" },
  { name: "오투", re: /오투/, subject: "과학", cover: "otoo" },
  { name: "1등급 만들기", re: /[1일]\s?등급\s?만들기/, cover: { 사회: "il-soc", 한국사: "il-his" } },
  { name: "기시감", re: /기시감/, subject: "사회", cover: "gisigam" },
  { name: "현자의 돌", re: /현자의\s?돌/, subject: "사회" },
];

export const LECTURES: CatalogItem[] = [
  { name: "강민철 (강기분·새기분 등)", re: /강민철|[강새]기분|강기본|강E분/i, subject: "국어" },
  { name: "김승리 (올오카·매월승리 등)", re: /김승리|올오카|매월\s?승리|매승|김승모|아수라/, subject: "국어" },
  { name: "인셉션", re: /인셉션/, subject: "국어" },
  { name: "개념의 나비효과 (윤혜정)", re: /나비\s?효과/, subject: "국어", cover: "nabi" },
  { name: "명문장", re: /명문장/, subject: "국어" },
  { name: "KBS", re: /KBS/, subject: "국어" },
  { name: "독기본서·훈련도감", re: /독기본서|훈련도감/, subject: "국어" },
  { name: "앱스키마", re: /앱스키마/, subject: "국어" },
  { name: "박석준", re: /박석준/, subject: "국어" },

  { name: "아이디어", re: /(수학|수1|수2|확통|미적분?|확률과 통계)\s*아이디어|아이디어 (수\d|확통)|IDEA/, subject: "수학" },
  { name: "시발점", re: /시발점/, subject: "수학" },
  { name: "뉴런", re: /(?<!중학 1 )뉴런|Brand New-?Run/i, subject: "수학" },
  { name: "현우진 노베", re: /현우진|노베 공수/, subject: "수학" },
  { name: "드릴", re: /드릴 수/, subject: "수학" },
  { name: "N티켓", re: /N티켓/, subject: "수학" },
  { name: "미친개념", re: /미친\s?개념/, subject: "수학" },
  { name: "개때잡", re: /개때잡/, subject: "수학" },
  { name: "알파테크닉", re: /알파테크닉/, subject: "수학" },
  { name: "개념에센스", re: /개센스|개념에센스/, subject: "수학" },
  { name: "DB·실전메타", re: /(?<!기출\s?)DB \d|실전메타/, subject: "수학" },
  { name: "파운데이션", re: /파운데이션/, subject: "수학" },
  { name: "기출구", re: /기출구/, subject: "수학" },

  { name: "이영수 (유베가는길·자동암기)", re: /유[베배]\s?가는\s?길|이영수|영수\s?(자동|단어)/, subject: "영어" },
  { name: "V시리즈 (V단어·V구문·V올인원)", re: /V\s?(단어|구문|올인원|유형독해)/, subject: "영어" },
  { name: "조정식 (시작해·확실해)", re: /조정식|기출정식|확실해 (순삽|\d)|인강 시작해|시작해 (인강|복습|\d)/, subject: "영어" },
  { name: "해석공식", re: /해석\s?공식/, subject: "영어" },
  { name: "신택스", re: /syntax|신택스/i, subject: "영어" },
  { name: "키스키마·키스로직", re: /키스키마|키스로직/, subject: "영어" },
  { name: "O보카·O그램", re: /[O0]\s?(보카|그램)/, subject: "영어" },
  { name: "리앤로", re: /리앤로/, subject: "영어" },
  { name: "키세이브", re: /키세이브/, subject: "영어" },
  { name: "또선생", re: /또선생/, subject: "영어" },
  { name: "경선식", re: /경선식/, subject: "영어" },

  { name: "엠스킬", re: /엠스킬|m[- ]?skill|M스킬/i, subject: "사회" },
  { name: "10지선다", re: /10지선다/, subject: "사회" },
  { name: "불후의 명강", re: /불명(?![가-힣])|불후의/, subject: "사회" },
  { name: "명기분", re: /명기분/, subject: "사회" },
  { name: "임팩트", re: /임팩트/, subject: "사회" },
  { name: "리밋", re: /(사문|윤사|생윤) 리밋|Limit/, subject: "사회" },
  { name: "잘생긴 윤리", re: /잘생긴 윤리/, subject: "사회" },
  { name: "Zola 생윤", re: /zola/i, subject: "사회" },
  { name: "손쉬운 도표", re: /손쉬운 도표/, subject: "사회" },
  { name: "통계게임·선거게임", re: /통계게임|선거게임/, subject: "사회" },
  { name: "이기다·이것이 위치다", re: /이기다 |이것이 위치다/, subject: "사회" },

  { name: "백호", re: /백호/, subject: "과학" },
  { name: "훈구T", re: /훈구/, subject: "과학" },
  { name: "크리티컬 포인트", re: /크리티컬 포인트/, subject: "과학" },
  { name: "케미스토리", re: /케미스토리/, subject: "과학" },
  { name: "스개완·매기분", re: /스개완|매기분/, subject: "과학" },
  { name: "섬개완", re: /섬개완/, subject: "과학" },
  { name: "고석용", re: /고석용/, subject: "과학" },
  { name: "김성재 물리", re: /김성재/, subject: "과학" },
  { name: "장풍", re: /장풍/, subject: "과학" },
  { name: "메가스터디 개념통과", re: /개념\s?통과/, subject: "과학" },
];

export const UNKNOWN_SUBJECT = "과목 미확인";

/** 위에서부터 먼저 맞는 과목. 과목 이름이 단원 이름보다 앞에 온다 */
const SUBJECT_RULES: [string, RegExp][] = [
  ["영어", /영어|영독|영듣|영단어/],
  ["한국사", /한국사/],
  ["국어", /국어|독서(?!실)|비문학|문학|언매|화작|화법/],
  ["수학", /수학|수1|수2|수I|미적|확통|확률과|대수|공수|기하/],
  ["과학", /과학|과탐|생명|화학(?!식)|물리|지구|통과|공과/],
  ["사회", /사회|사문|생윤|윤사|현윤|윤리|정법|경제|세지|한지|지리|동사(?!형)|통사|공사|역사|세계사|정치/],
  ["국어", /문법|현대시|현대소설|고전|갈래|발음/],
  ["수학", /함수|명제|미분|적분|수열|삼각|로그|방정식|극한|집합|등차|등비|순열|확률|평면좌표/],
  ["영어", /독해|듣기|빈칸|단어\s*\d/],
  ["과학", /세포|산화|산염기|몰 |몰$|양적|원소|생물|지질|물질|변이|광합성|엔탈피|헤스|발효|에너지|작용/],
  ["사회", /인구|도표|지선다|인권|헌법/],
];
const subjectIn = (t: string) => SUBJECT_RULES.find(([, re]) => re.test(t))?.[0] ?? null;
const SEP = /[/+,&→>]/;

/** 책 이름이 적힌 자리에서 가장 가까운 과목: 같은 칸, 바로 앞 칸, 앞 전체, 뒤 순서 */
function subjectAt(t: string, i: number, len: number): string | null {
  let a = i;
  let b = i + len;
  while (a > 0 && !SEP.test(t[a - 1])) a--;
  while (b < t.length && !SEP.test(t[b])) b++;
  return (
    subjectIn(t.slice(a, b)) ??
    subjectIn(t.slice(0, a).split(SEP).pop() ?? "") ??
    subjectIn(t.slice(0, i)) ??
    subjectIn(t.slice(b))
  );
}

export type Found = { kind: LibraryKind; name: string; subject: string | null };

function findIn(list: CatalogItem[], kind: LibraryKind, text: string): Found[] {
  const out: Found[] = [];
  for (const it of list) {
    const re = new RegExp(it.re.source, it.re.flags + "g");
    for (const m of text.matchAll(re)) {
      const subject = it.subject ?? subjectAt(text, m.index, m[0].length);
      if (!out.some((f) => f.name === it.name && f.subject === subject)) out.push({ kind, name: it.name, subject });
    }
  }
  return out;
}

export const findWorkbooks = (text: string) => findIn(WORKBOOKS, "workbook", text);
export const findLectures = (text: string) => findIn(LECTURES, "lecture", text);

/** 대표 표지 주소, 없으면 null */
export function catalogCover(kind: LibraryKind, name: string, subject: string): string | null {
  const it = (kind === "lecture" ? LECTURES : WORKBOOKS).find((x) => x.name === name);
  const file = typeof it?.cover === "string" ? it.cover : it?.cover?.[subject];
  return file ? `/workbook-covers/${file}.webp` : null;
}
