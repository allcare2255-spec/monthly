import science from "./units-science.json";
import history from "./units-history.json";
import social from "./units-social.json";

/** 문제 은행 단원 트리: 대단원 > 중단원 > 소단원 (과목에 따라 2단계도 있음) */
export type UnitNode = { title: string; children?: UnitNode[] };
export type BankCourse = { course: string; units: UnitNode[] };

const BY_SUBJECT: Record<string, BankCourse[]> = {
  science: science as BankCourse[],
  social: social as BankCourse[],
  history: history as BankCourse[],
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
