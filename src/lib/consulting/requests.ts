/**
 * 학생별 요청 사항 (학생 화면 오른쪽, 주간 일정 아래). 한 줄에 하나.
 * 클라이언트·서버 공용 타입과 상수. 저장은 requests-store.ts
 */

// 태그 색은 노션 태그처럼: 테두리 없이 옅은 바탕 + 진한 글씨, 모서리는 살짝만 둥글게
export const REQUEST_SOURCES = [
  { key: "parent", label: "학부모님", chip: "bg-rose/10 text-rose" },
  { key: "student", label: "학생", chip: "bg-indigo/10 text-indigo" },
  { key: "manager", label: "매니저", chip: "bg-sunset/15 text-[#C2410C]" },
  { key: "ceo", label: "대표님", chip: "bg-fuchsia/10 text-fuchsia" },
  { key: "mentor", label: "멘토 메모", chip: "bg-ink/[0.06] text-ink/55" },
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
  /** 날짜를 모를 때 날짜 자리에 보이는 말 (예: 신청 전 상담) */
  dateNote: string;
  /** 목록에 보이는 한 줄 요약 */
  text: string;
  /** 펼치면 보이는 세부 내용 (원문 등), 없으면 빈 값 */
  detail: string;
};
