/**
 * 학생별 인강·교재(문제집) 표 (학생 화면 오른쪽, 주간 일정과 요청 사항 사이).
 * 클라이언트·서버 공용 타입. 저장은 materials-store.ts
 */

export type Lecture = {
  subject: string;
  /** 강좌 (예: EBS 수학 강의 (함수 파트)) */
  course: string;
};

export type BookRow = {
  subject: string;
  /** 교재·문제집, 쉼표로 여럿 (예: 교과서, 쎈 공통수학2) */
  books: string;
  /** 서재에 표지로 보일 교과서 (textbooks.ts 의 이름, 예: "천재(김수학) 공통국어2"), 없으면 빈 값 */
  textbook?: string;
};

export type StudyMaterials = {
  lectures: Lecture[];
  books: BookRow[];
};

export const EMPTY_MATERIALS: StudyMaterials = { lectures: [], books: [] };
