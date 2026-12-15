/**
 * 학생별 주간 일정표 (컨설팅 화면의 학생 제출 내용 위에 표시).
 * 지금은 화면에서 고치는 기능 없이 여기서 직접 관리한다. 일정이 바뀌면 이 파일을 고친다.
 */

export type RoutineKind = "school" | "academy" | "study" | "talk" | "consult" | "move";

export type RoutineItem = {
  time: string; // "08:00~17:30", "22:00" 처럼 화면에 보이는 그대로
  label: string;
  kind: RoutineKind;
  note?: string;
};

export type WeeklyRoutine = {
  asOf: string; // "12/15"
  period?: string; // "기말 끝 ~ 방학 전"
  /** 매일 공통 (위쪽 띠) */
  daily: { label: string; value: string; sub?: string }[];
  /** 월~일 (0=월) */
  days: RoutineItem[][];
};

const WEEKDAY_BASE: RoutineItem[] = [
  { time: "08:00~17:30", label: "학교", kind: "school", note: "자습: 수학 + 영어 지문 2개" },
  { time: "17:00~18:00", label: "질문 시간", kind: "talk" },
  { time: "17:30~18:00", label: "석식", kind: "school" },
  { time: "저녁", label: "요일 과목 1개", kind: "study" },
];

const ROUTINES: Record<string, WeeklyRoutine> = {
  // 윤승윤
  "231a922c-37c9-4074-acb7-d7dde8c30eaf": {
    asOf: "12/15",
    period: "기말 끝 ~ 방학 전",
    daily: [
      { label: "기상", value: "7:00", sub: "인증 7:30까지 · 주말 8:00까지" },
      { label: "공부", value: "하루 3시간", sub: "자습 수학·영어 + 저녁 요일 과목" },
      { label: "제출", value: "23:20까지", sub: "플래너 · 사진" },
      { label: "생활", value: "평일 기숙사", sub: "금 귀가 → 일 저녁 복귀" },
    ],
    days: [
      // 월
      [...WEEKDAY_BASE],
      // 화
      [...WEEKDAY_BASE, { time: "22:00~24:00", label: "영어 학원", kind: "academy", note: "영앤탑" }],
      // 수
      [
        WEEKDAY_BASE[0],
        { time: "점심", label: "전화 5분", kind: "talk" },
        ...WEEKDAY_BASE.slice(1),
      ],
      // 목
      [
        ...WEEKDAY_BASE.slice(0, 2),
        { time: "17:30~19:00", label: "영어 학원", kind: "academy", note: "영앤탑" },
        ...WEEKDAY_BASE.slice(2),
      ],
      // 금 (시간 순)
      [
        WEEKDAY_BASE[0],
        { time: "16:30~18:00", label: "영어 학원", kind: "academy", note: "영앤탑" },
        ...WEEKDAY_BASE.slice(1),
        { time: "", label: "집으로 귀가", kind: "move" },
      ],
      // 토
      [],
      // 일
      [
        { time: "저녁", label: "기숙사 복귀", kind: "move" },
        { time: "22:00", label: "주간 컨설팅", kind: "consult" },
      ],
    ],
  },
};

export function getWeeklyRoutine(studentId: string): WeeklyRoutine | null {
  return ROUTINES[studentId] ?? null;
}
