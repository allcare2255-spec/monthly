/**
 * 학생별 요청 사항 (학생 화면 오른쪽, 주간 일정 아래). 한 줄에 하나.
 * 클라이언트·서버 공용 타입과 상수. 저장은 requests-store.ts
 */

export const REQUEST_SOURCES = [
  { key: "parent", label: "학부모", chip: "bg-rose-50 text-rose-700 border-rose-200" },
  { key: "student", label: "학생", chip: "bg-sky-50 text-sky-700 border-sky-200" },
  { key: "manager", label: "매니저", chip: "bg-amber-50 text-amber-800 border-amber-200" },
  { key: "ceo", label: "대표님", chip: "bg-violet-50 text-violet-700 border-violet-200" },
  { key: "mentor", label: "멘토 메모", chip: "bg-emerald-50 text-emerald-700 border-emerald-200" },
] as const;

export type RequestSource = (typeof REQUEST_SOURCES)[number]["key"];

export const REQUEST_SOURCE_KEYS = REQUEST_SOURCES.map((s) => s.key) as RequestSource[];

export function requestSourceOf(key: string) {
  return REQUEST_SOURCES.find((s) => s.key === key) ?? REQUEST_SOURCES[4];
}

export type StudentRequest = {
  id: string;
  source: RequestSource;
  /** 요청한 날짜 yyyy-mm-dd, 모르면 빈 값 */
  date: string;
  /** 목록에 보이는 한 줄 요약 */
  text: string;
  /** 펼치면 보이는 세부 내용 (원문 등), 없으면 빈 값 */
  detail: string;
};
