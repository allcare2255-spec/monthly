/**
 * 학생별 주간 일정표 (학생 화면 오른쪽, 컨설팅 화면의 학생 제출 내용 위에 표시).
 * 멘토가 학생 화면에서 고치면 저장소(routines-store.ts)에 저장된다.
 * 아래 ROUTINES 는 저장된 게 없을 때 쓰는 처음 값이다. 클라이언트·서버 공용.
 */

export type RoutineKind = "school" | "academy" | "study" | "talk" | "consult" | "move";

/** 고르는 순서와 이름 */
export const ROUTINE_KINDS: { key: RoutineKind; label: string }[] = [
  { key: "school", label: "학교" },
  { key: "academy", label: "학원" },
  { key: "study", label: "공부" },
  { key: "talk", label: "소통" },
  { key: "consult", label: "컨설팅" },
  { key: "move", label: "이동" },
];

export type RoutineItem = {
  time: string; // "08:00~17:30", "22:00" 처럼 화면에 보이는 그대로
  label: string;
  kind: RoutineKind;
  note?: string;
};

export type WeeklyRoutine = {
  asOf: string; // "12/15"
  period?: string; // "기말 끝 ~ 방학 전"
  /** 월~일 (0=월) */
  days: RoutineItem[][];
};

const WEEKDAY_BASE: RoutineItem[] = [
  { time: "08:00~17:30", label: "학교", kind: "school" },
  { time: "17:30~18:00", label: "석식", kind: "school" },
];

const ROUTINES: Record<string, WeeklyRoutine> = {
  // 윤승윤
  "231a922c-37c9-4074-acb7-d7dde8c30eaf": {
    asOf: "12/15",
    period: "기말 끝 ~ 방학 전",
    days: [
      // 월
      [...WEEKDAY_BASE],
      // 화
      [...WEEKDAY_BASE, { time: "22:00~24:00", label: "영어 학원 (영앤탑)", kind: "academy" }],
      // 수
      [
        WEEKDAY_BASE[0],
        { time: "점심", label: "전화 5분", kind: "talk" },
        ...WEEKDAY_BASE.slice(1),
      ],
      // 목
      [
        WEEKDAY_BASE[0],
        { time: "17:30~19:00", label: "영어 학원 (영앤탑)", kind: "academy" },
        ...WEEKDAY_BASE.slice(1),
      ],
      // 금 (시간 순)
      [
        WEEKDAY_BASE[0],
        { time: "16:30~18:00", label: "영어 학원 (영앤탑)", kind: "academy" },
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

/** 저장된 게 없을 때 쓰는 처음 값 */
export function seedWeeklyRoutine(studentId: string): WeeklyRoutine | null {
  return ROUTINES[studentId] ?? null;
}
