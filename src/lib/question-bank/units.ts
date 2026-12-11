import science from "./units-science.json";
import history from "./units-history.json";
import social from "./units-social.json";
import test from "./units-test.json";
import questionsData from "./questions.json";

/** 문제 은행 단원 트리: 대단원 > 중단원 > 소단원 (과목에 따라 2단계도 있음) */
export type UnitNode = { title: string; children?: UnitNode[] };
export type BankCourse = { course: string; units: UnitNode[] };

const BY_SUBJECT: Record<string, BankCourse[]> = {
  science: science as BankCourse[],
  social: social as BankCourse[],
  history: history as BankCourse[],
  test: test as BankCourse[],
};

export function coursesOf(subject: string): BankCourse[] {
  return BY_SUBJECT[subject] ?? [];
}

export function findCourse(subject: string, course: string): BankCourse | undefined {
  return coursesOf(subject).find((c) => c.course === course);
}

/** 단원 수 (가장 아래 단계 기준) */
export function leafCount(nodes: UnitNode[]): number {
  return nodes.reduce((n, u) => n + (u.children?.length ? leafCount(u.children) : 1), 0);
}

/** 문제 은행 문항: code는 영어 대문자와 숫자를 섞은 6자리 고유 코드 */
export type BankQuestion = { code: string; no: number; type: "OX" | "선택" | "빈칸"; body: string; answer: string };
type StoredQuestion = BankQuestion & { sig: string };
const QUESTIONS = questionsData as Record<string, StoredQuestion[]>;

/** 세부 과목의 단원별 문제 (키: 단원 트리 위치 "1-0-1") */
export function questionsOf(subject: string, course: string): Record<string, BankQuestion[]> {
  const prefix = `${subject}|${course}|`;
  const out: Record<string, BankQuestion[]> = {};
  for (const [k, list] of Object.entries(QUESTIONS)) {
    if (!k.startsWith(prefix)) continue;
    out[k.slice(prefix.length)] = list.map(({ code, no, type, body, answer }) => ({ code, no, type, body, answer }));
  }
  return out;
}
