/**
 * 학생별 교과서·문제집, 인강 표 (학생 화면 오른쪽, 고정 일정과 요청 사항 사이).
 * 클라이언트·서버 공용 타입. 저장은 materials-store.ts
 */

/** 과목은 이 7개 중 하나. 일본어·정보 같은 과목은 기타 */
export const MATERIAL_SUBJECTS = ["국어", "영어", "수학", "사회", "과학", "한국사", "기타"] as const;

/** 예전에 적은 과목 이름(통합사회, 공통수학2, 물리학 등)을 7개 중 하나로 맞춘다 */
export function toMaterialSubject(name: string): string {
  const n = name.replace(/\s/g, "");
  if (!n) return "";
  if ((MATERIAL_SUBJECTS as readonly string[]).includes(n)) return n;
  if (n.includes("한국사")) return "한국사";
  if (/국어|문학|독서|화법|작문|언어와매체/.test(n)) return "국어";
  if (/영어|English/i.test(n)) return "영어";
  if (/수학|대수|미적분|기하|확률|통계/.test(n)) return "수학";
  if (/과학|물리|화학|생명|지구|역학|에너지|세포|유전|행성/.test(n)) return "과학";
  if (/사회|윤리|지리|정치|경제|법|세계사|동아시아|역사/.test(n)) return "사회";
  return "기타";
}

/** 과목 순서대로 정렬 (같은 과목끼리는 적은 순서 유지) */
export const subjectOrder = (s: string) => {
  const i = (MATERIAL_SUBJECTS as readonly string[]).indexOf(s);
  return i < 0 ? MATERIAL_SUBJECTS.length : i;
};

/** 책 진행 상태 (대시보드 배지 색) */
export const BOOK_STATUSES = [
  { key: "planned", label: "예정", cls: "bg-ink/[0.06] text-ink/55" },
  { key: "doing", label: "진행 중", cls: "bg-sunset/15 text-[#C2410C]" },
  { key: "done", label: "완료", cls: "bg-indigo/10 text-indigo" },
  { key: "stopped", label: "중단", cls: "bg-rose/10 text-rose" },
] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number]["key"];

/** 책 구분: 학교 교과서, 학원 교재, 혼자 푸는 책(자습). 책 표지 위에 표시 */
export const BOOK_KINDS = [
  { key: "school", label: "학교", cls: "bg-ink/[0.07] text-ink/60" },
  { key: "academy", label: "학원", cls: "bg-emerald-50 text-emerald-700" },
  { key: "self", label: "자습", cls: "bg-sky-50 text-sky-700" },
] as const;
export type BookKind = (typeof BOOK_KINDS)[number]["key"];

/** 따로 고르지 않은 책은 교과서면 학교, 이름에 (학원)이 있으면 학원, 나머지는 자습 */
export function bookKindOf(r: Pick<BookRow, "kind">, name: string): BookKind {
  const k = r.kind?.[name];
  if (k) return k;
  if (name === "교과서") return "school";
  if (/\(학원\)/.test(name)) return "academy";
  return "self";
}

export type Lecture = {
  subject: string;
  /** 강의 (예: EBS 수학 강의 (함수 파트)) */
  course: string;
  /** 기록 (예: 개념이 막힐 때만 듣기로 함), 없으면 빈 값 */
  note?: string;
  /** 진행 상태 (교재와 같은 예정·진행 중·완료·중단), 없으면 표시 안 함 */
  status?: BookStatus;
};

export type BookRow = {
  subject: string;
  /** 교재·문제집, 쉼표로 여럿 (예: 교과서, 쎈 공통수학2) */
  books: string;
  /** 서재에 표지로 보일 교과서 (textbooks.ts 의 이름, 예: "천재(김수학) 공통국어2"), 없으면 빈 값 */
  textbook?: string;
  /** 책 이름(교과서는 "교과서")별 진행 상태. 없으면 표시 안 함 */
  status?: Record<string, BookStatus>;
  /** 책 이름별 구분(학교·학원·자습). 없으면 bookKindOf 로 정함 */
  kind?: Record<string, BookKind>;
  /** 책 이름별로 직접 올린 표지 사진 파일 (예: "kd83jf02ab.webp"). 있으면 교과서 표지보다 먼저 쓴다 */
  photos?: Record<string, string>;
};

/** 직접 올린 표지 파일 이름 모양 */
export const PHOTO_FILE_RE = /^[a-z0-9]{8,40}\.(webp|jpg|png)$/;
/** 직접 올린 표지 사진 주소 (권한 확인을 거쳐 비공개 버킷에서 꺼내 준다) */
export const photoUrl = (studentId: string, file: string) =>
  `/api/materials/cover?s=${encodeURIComponent(studentId)}&f=${encodeURIComponent(file)}`;

/** 서재에서 뺀 책 (교과서·문제집 휴지통). 복원하면 원래 과목 선반에 상태·구분·사진과 함께 돌아간다 */
export type TrashedBook = {
  id: string;
  subject: string;
  name: string;
  /** 교과서였으면 표지 교과서 이름 */
  textbook?: string;
  status?: BookStatus;
  kind?: BookKind;
  photo?: string;
  /** 뺀 시각 (ISO) */
  at: string;
};

export type StudyMaterials = {
  lectures: Lecture[];
  books: BookRow[];
  bookTrash: TrashedBook[];
};

export const EMPTY_MATERIALS: StudyMaterials = { lectures: [], books: [], bookTrash: [] };
