/**
 * 학생별 인강·교재(문제집) 표 (학생 화면 오른쪽, 주간 일정과 요청 사항 사이).
 * 클라이언트·서버 공용 타입. 저장은 materials-store.ts
 */

export type Lecture = {
  subject: string;
  /** 강좌 (예: EBS 수학 강의 (함수 파트)) */
  course: string;
  /** 기록 (예: 개념이 막힐 때만 듣기로 함) */
  note: string;
};

export type BookRow = {
  subject: string;
  /** 교재·문제집, 쉼표로 여럿 (예: 교과서, 쎈 공통수학2) */
  books: string;
};

export type StudyMaterials = {
  lectures: Lecture[];
  books: BookRow[];
};

export const EMPTY_MATERIALS: StudyMaterials = { lectures: [], books: [] };
