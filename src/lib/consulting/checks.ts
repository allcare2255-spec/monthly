/**
 * 학생별 확인 필요 사항 (학생 화면 오른쪽, 요청 사항 위). 한 줄에 하나.
 * 확인하면 체크하고 결과를 적어 둔다. 클라이언트·서버 공용 타입. 저장은 checks-store.ts
 */

export type CheckItem = {
  id: string;
  /** 확인할 것 (예: 방학 시작일) */
  text: string;
  /** 확인한 결과 (예: 12/31), 없으면 빈 값 */
  answer: string;
  done: boolean;
};
