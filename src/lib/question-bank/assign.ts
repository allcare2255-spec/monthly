import "server-only";
import crypto from "crypto";
import { getServiceClient } from "@/lib/supabase";
import { saveReviewSet } from "@/lib/review/store";
import { isRetryAttempt } from "@/lib/review/format";
import { findCourse, hasStudyOrder, questionsOf, treeOf, type BankOrder, type BankQuestion, type UnitNode } from "./units";
import { bankToReview } from "./to-review";

/**
 * 단원 트리 위치("1-0-1") → 단원 이름 (번호 뺀 것).
 * 같은 이름의 단원이 과목 안에 여럿이면 (예: 연도마다 '계산 문제') 위 단원 이름을 앞에 붙인다: "2013년 계산 문제"
 */
export function unitNameOf(units: UnitNode[], key: string): string {
  const strip = (t: string) => t.replace(/^\s*\d+\.\s*/, "");
  let nodes = units;
  const path: UnitNode[] = [];
  for (const i of key.split("-").map(Number)) {
    const node = nodes[i];
    if (!node) break;
    path.push(node);
    nodes = node.children ?? [];
  }
  const leaf = path[path.length - 1];
  if (!leaf) return "";
  const leafNames: string[] = [];
  const walk = (ns: UnitNode[]) => ns.forEach((n) => (n.children?.length ? walk(n.children) : leafNames.push(strip(n.title))));
  walk(units);
  const name = strip(leaf.title);
  const dup = leafNames.filter((n) => n === name).length > 1;
  return dup && path.length > 1 ? `${strip(path[path.length - 2].title)} ${name}` : name;
}

/** 학생들에게 이미 낸 문제 코드 (학생 id → 코드 모음) */
async function usedCodesByStudent(studentIds: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>(studentIds.map((id) => [id, new Set<string>()]));
  if (studentIds.length === 0) return out;
  const { data, error } = await getServiceClient()
    .from("review_sets")
    .select("student_id, questions")
    .in("student_id", studentIds);
  if (error) throw new Error(error.message);
  for (const s of data || []) {
    const set = out.get(s.student_id as string);
    for (const q of (s.questions as any[]) || []) if (q?.bankCode) set?.add(q.bankCode);
  }
  return out;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type AssignResult = {
  studentId: string;
  studentName: string;
  ok: boolean;
  /** 실제로 낸 문제 수 */
  given: number;
  /** 이 학생이 아직 안 받은 문제 수 (출제 전 기준) */
  available: number;
  setId?: string;
  code?: string;
  error?: string;
};

/**
 * 고른 단원의 문제 중 학생마다 아직 안 낸 문제를 count개 골라 복습 테스트로 만든다.
 * 테스트 과목은 공부 순서(기본)·쉬운 순·무작위 중 고르고, 다른 과목은 늘 무작위다.
 * 남은 문제가 count보다 적으면 남은 만큼만 낸다. 테스트는 학생 담당 멘토 목록에 올라간다.
 */
export async function assignFromBank(opts: {
  subject: string;
  course: string;
  /** 트리 보기 id (기본 트리는 "") */
  view?: string;
  unitKeys: string[];
  studentIds: string[];
  count: number;
  /** 출제 순서 (테스트 과목만. 기본 공부 순서) */
  order?: BankOrder;
  /** 출제일 M/D 표시용 YYYY-MM-DD */
  date: string;
}): Promise<AssignResult[]> {
  const c = findCourse(opts.subject, opts.course);
  if (!c) throw new Error("세부 과목을 찾을 수 없습니다.");
  const tree = treeOf(c, opts.view ?? "");
  if (!tree) throw new Error("단원 트리를 찾을 수 없습니다.");
  const byUnit = questionsOf(opts.subject, opts.course, tree.id);
  const keys = opts.unitKeys.filter((k) => byUnit[k]?.length);
  if (keys.length === 0) throw new Error("고른 단원에 문제가 없습니다.");

  const pool: { q: BankQuestion; unit: string; order: number }[] = keys.flatMap((k, order) => {
    const unit = unitNameOf(tree.units, k);
    return byUnit[k].map((q) => ({ q, unit, order }));
  });
  const unitNames = keys.map((k) => unitNameOf(tree.units, k));
  const [, m, d] = opts.date.split("-").map(Number);
  const title = `${c.course}_${unitNames.join(", ")} (${m}/${d})`;

  const sb = getServiceClient();
  const { data: students, error } = await sb
    .from("coaching_students")
    .select("id, name, mentor_id")
    .in("id", opts.studentIds);
  if (error) throw new Error(error.message);
  const used = await usedCodesByStudent(opts.studentIds);
  const order: BankOrder = hasStudyOrder(opts.subject) ? opts.order ?? "study" : "random";
  const byStudy = (a: { q: BankQuestion }, b: { q: BankQuestion }) => a.q.no - b.q.no;
  const byEasy = (a: { q: BankQuestion }, b: { q: BankQuestion }) => (a.q.level ?? 2) - (b.q.level ?? 2) || a.q.no - b.q.no;

  const results: AssignResult[] = [];
  for (const id of opts.studentIds) {
    const st = (students || []).find((s: any) => s.id === id);
    if (!st) {
      results.push({ studentId: id, studentName: "(없는 학생)", ok: false, given: 0, available: 0, error: "학생을 찾을 수 없습니다." });
      continue;
    }
    const seen = used.get(id) ?? new Set<string>();
    const fresh = pool.filter((p) => !seen.has(p.q.code));
    // 공부 순서: 번호가 앞선 문제부터 / 쉬운 순: 난이도 낮은 문제부터 (같으면 공부 순서) / 무작위
    const pick =
      order === "study" ? [...fresh].sort(byStudy).slice(0, opts.count)
      : order === "easy" ? [...fresh].sort(byEasy).slice(0, opts.count)
      : shuffle(fresh).slice(0, opts.count);
    if (pick.length === 0) {
      results.push({ studentId: id, studentName: st.name, ok: false, given: 0, available: 0, error: "고른 단원의 문제를 이미 모두 받았습니다." });
      continue;
    }
    // 무작위로 고른 문제는 단원 순서, 그 안에서는 번호 순서로 낸다. 공부 순서·쉬운 순은 고른 순서 그대로
    if (order === "random") pick.sort((a, b) => a.order - b.order || a.q.no - b.q.no);
    const questions = pick.map((p) => bankToReview(p.q, p.unit)).filter((x) => x !== null);
    try {
      const set = await saveReviewSet(
        { title, questions },
        { mentorId: st.mentor_id ?? null, studentId: id, subject: c.course }
      );
      results.push({ studentId: id, studentName: st.name, ok: true, given: questions.length, available: fresh.length, setId: set.id, code: set.code });
    } catch (e: any) {
      results.push({ studentId: id, studentName: st.name, ok: false, given: 0, available: fresh.length, error: e?.message || "저장 실패" });
    }
  }
  return results;
}

/** 학생별 남은 문제 수 미리 보기 (고른 단원 기준) */
export async function remainingByStudent(subject: string, course: string, unitKeys: string[], studentIds: string[], view = "") {
  const byUnit = questionsOf(subject, course, view);
  const codes = unitKeys.flatMap((k) => (byUnit[k] ?? []).map((q) => q.code));
  const used = await usedCodesByStudent(studentIds);
  return Object.fromEntries(
    studentIds.map((id) => {
      const seen = used.get(id) ?? new Set<string>();
      return [id, codes.filter((c) => !seen.has(c)).length];
    })
  ) as Record<string, number>;
}

/** 문제별 출제·정답 기록 한 줄 */
export type BankStatRow = {
  code: string;
  unitKey: string;
  unit: string;
  no: number;
  type: BankQuestion["type"];
  body: string;
  given: number;
  correct: number;
  wrong: number;
  /** 아직 안 푼 학생 수 */
  pending: number;
  records: { student: string; date: string; result: "맞음" | "틀림" | "안 풂"; setId: string }[];
};

const DATE_TAIL = /\((\d{1,2})\/(\d{1,2})\)\s*$/;

/** 세부 과목의 문제별 출제·정답 기록 (처음 푼 기록 기준, 오답 다시 풀기는 빼고) */
export async function bankStats(subject: string, course: string): Promise<BankStatRow[]> {
  const c = findCourse(subject, course);
  if (!c) return [];
  const byUnit = questionsOf(subject, course);
  const info = new Map<string, { unitKey: string; q: BankQuestion }>();
  for (const [k, list] of Object.entries(byUnit)) for (const q of list) info.set(q.code, { unitKey: k, q });

  const sb = getServiceClient();
  const { data: sets, error } = await sb
    .from("review_sets")
    .select("id, title, created_at, questions, student:coaching_students(name)")
    .eq("subject", course)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const bankSets = (sets || []).filter((s: any) => (s.questions as any[])?.some((q) => q?.bankCode && info.has(q.bankCode)));
  const ids = bankSets.map((s: any) => s.id as string);

  const firstAttempt = new Map<string, any>();
  if (ids.length) {
    const { data: att, error: e2 } = await sb
      .from("review_attempts")
      .select("review_set_id, title, result, completed_at")
      .in("review_set_id", ids)
      .order("completed_at", { ascending: true });
    if (e2) throw new Error(e2.message);
    for (const a of att || []) {
      if (isRetryAttempt(a.title)) continue;
      if (!firstAttempt.has(a.review_set_id)) firstAttempt.set(a.review_set_id, a);
    }
  }

  const rows = new Map<string, BankStatRow>();
  for (const s of bankSets as any[]) {
    const m = DATE_TAIL.exec(s.title || "");
    const date = m ? `${m[1]}/${m[2]}` : new Date(new Date(s.created_at).getTime() + 9 * 3600e3).toISOString().slice(5, 10).replace("-", "/");
    const att = firstAttempt.get(s.id);
    (s.questions as any[]).forEach((q, i) => {
      const meta = q?.bankCode ? info.get(q.bankCode) : undefined;
      if (!meta) return;
      let row = rows.get(q.bankCode);
      if (!row) {
        row = {
          code: q.bankCode,
          unitKey: meta.unitKey,
          unit: unitNameOf(c.units, meta.unitKey),
          no: meta.q.no,
          type: meta.q.type,
          body: meta.q.body,
          given: 0,
          correct: 0,
          wrong: 0,
          pending: 0,
          records: [],
        };
        rows.set(q.bankCode, row);
      }
      const item = att ? (att.result as any[])?.find((it) => it?.index === i) : undefined;
      const result = !att || !item ? "안 풂" : item.isCorrect ? "맞음" : "틀림";
      row.given++;
      if (result === "맞음") row.correct++;
      else if (result === "틀림") row.wrong++;
      else row.pending++;
      row.records.push({ student: s.student?.name ?? "(이름 없음)", date, result, setId: s.id });
    });
  }
  return [...rows.values()];
}

/** 세부 과목 출제 기록 (언제 누구에게 몇 문제) */
export async function bankAssignLog(course: string) {
  const { data, error } = await getServiceClient()
    .from("review_sets")
    .select("id, code, title, created_at, questions, student:coaching_students(name), mentor:coaching_mentors(name)")
    .eq("subject", course)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || [])
    .filter((s: any) => (s.questions as any[])?.some((q) => q?.bankCode))
    .map((s: any) => ({
      id: s.id as string,
      code: s.code as string,
      title: s.title as string,
      createdAt: s.created_at as string,
      student: (s.student?.name as string) ?? null,
      mentor: (s.mentor?.name as string) ?? null,
      count: (s.questions as any[]).length,
    }));
}
