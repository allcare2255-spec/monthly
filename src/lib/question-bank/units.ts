import science from "./units-science.json";
import history from "./units-history.json";
import social from "./units-social.json";
import test from "./units-test.json";
import questionsData from "./questions.json";

/** 문제 은행 단원 트리: 대단원 > 중단원 > 소단원 (과목에 따라 2단계도 있음) */
export type UnitNode = { title: string; children?: UnitNode[] };
/** 같은 문제를 다른 기준으로 나눈 트리 (예: 연도별 / 단원별) */
export type BankView = { id: string; label: string; units: UnitNode[] };
/** units 가 기본 트리, label 은 기본 트리 이름, views 는 다른 트리들 */
export type BankCourse = { course: string; units: UnitNode[]; label?: string; views?: BankView[] };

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

/** 세부 과목의 트리 목록. 첫째(id "")가 기본 트리 */
export function viewsOf(c: BankCourse): BankView[] {
  return [{ id: "", label: c.label ?? "기본", units: c.units }, ...(c.views ?? [])];
}

/** 트리 하나 고르기. 없는 id 면 undefined */
export function treeOf(c: BankCourse, view = ""): BankView | undefined {
  return viewsOf(c).find((v) => v.id === view);
}

/** 출제 순서: 공부 순서 / 쉬운 순 / 무작위 */
export type BankOrder = "study" | "easy" | "random";
/** 출제 순서를 고를 수 있는 과목 (공부 순서·난이도가 매겨진 과목) */
export function hasStudyOrder(subject: string): boolean {
  return subject === "test";
}

/** 단원 수 (가장 아래 단계 기준) */
export function leafCount(nodes: UnitNode[]): number {
  return nodes.reduce((n, u) => n + (u.children?.length ? leafCount(u.children) : 1), 0);
}

/**
 * 문제 은행 문항: code는 영어 대문자와 숫자를 섞은 6자리 고유 코드.
 * 테스트 과목은 no 가 공부 순서 번호이고 level 은 난이도 (1 쉬움 / 2 보통 / 3 어려움)
 */
export type BankQuestion = { code: string; no: number; type: "OX" | "선택" | "빈칸"; body: string; answer: string; level?: number };
type StoredQuestion = BankQuestion & { sig: string };
const QUESTIONS = questionsData as Record<string, StoredQuestion[]>;

/** 세부 과목의 단원별 문제 (키: 단원 트리 위치 "1-0-1"). view 를 주면 그 트리 기준 */
export function questionsOf(subject: string, course: string, view = ""): Record<string, BankQuestion[]> {
  const prefix = `${subject}|${course}${view ? "~" + view : ""}|`;
  const out: Record<string, BankQuestion[]> = {};
  for (const [k, list] of Object.entries(QUESTIONS)) {
    if (!k.startsWith(prefix)) continue;
    out[k.slice(prefix.length)] = list.map(({ code, no, type, body, answer, level }) => ({ code, no, type, body, answer, ...(level ? { level } : {}) }));
  }
  return out;
}
