import type { ReviewSet } from "@/types";

/**
 * 영단어 암기 퀴즈 세트 표시.
 * 세트 전체 메모(mentor_note, 학생 비공개)가 "VOCAB:/quiz/xxx.html" 이면
 * 일반 복습 화면 대신 그 정적 퀴즈 페이지로 보낸다.
 */
const PREFIX = "VOCAB:";

export function vocabPagePath(set: Pick<ReviewSet, "mentorNote">): string | null {
  const note = (set.mentorNote || "").trim();
  if (!note.startsWith(PREFIX)) return null;
  const path = note.slice(PREFIX.length).trim();
  // 같은 사이트의 /quiz/ 아래 html 파일만 허용
  return /^\/quiz\/[a-z0-9-]+\.html$/.test(path) ? path : null;
}
