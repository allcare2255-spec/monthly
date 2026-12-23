import "server-only";
import { getServiceClient } from "@/lib/supabase";
import { loadMaterials } from "@/lib/consulting/materials-store";
import { photoUrl, type BookStatus } from "@/lib/consulting/materials";
import { coverUrl } from "@/lib/consulting/textbooks";
import { catalogCover, findLectures, findWorkbooks, UNKNOWN_SUBJECT, type Found, type LibraryKind } from "./catalog";

export type LibraryUse = {
  studentId: string;
  /** 교재 칸에 등록돼 있는지 */
  shelf: boolean;
  /** 교재 칸에 적힌 이름과 상태 (예: 쎈 공통수학2) */
  shelfNames: string[];
  status?: BookStatus;
  /** 계획표에 적힌 횟수 */
  planCount: number;
  /** 계획표에 적힌 예 (어느 권인지 알아보는 용도) */
  samples: string[];
};

export type LibraryEntry = {
  key: string;
  kind: LibraryKind;
  subject: string;
  name: string;
  cover: string | null;
  uses: LibraryUse[];
};

export type LibraryStudent = { id: string; name: string; grade: string; mentor: string; ended: boolean };

const PAGE = 1000;

/** 주간 계획표 전부 (한 번에 1000줄까지만 오므로 나눠 받는다) */
async function loadPlans(): Promise<{ student_id: string; plan_data: unknown }[]> {
  const out: { student_id: string; plan_data: unknown }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await getServiceClient()
      .from("coaching_weekly_plans")
      .select("student_id, plan_data")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return out;
  }
}

/** 계획표 안의 글을 줄마다 꺼낸다 (id 는 뺀다) */
function planLines(v: unknown, key = "", out: string[] = []): string[] {
  if (typeof v === "string") {
    if (key !== "id") for (const l of v.split("\n")) if (l.trim()) out.push(l.trim());
  } else if (Array.isArray(v)) {
    for (const x of v) planLines(x, key, out);
  } else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) planLines(x, k, out);
  }
  return out;
}

/** 모든 학생의 교재 칸과 주간 계획표를 책·강의별로 모은다 (테스트·삭제 학생 제외) */
export async function buildLibrary(): Promise<{ entries: LibraryEntry[]; students: LibraryStudent[] }> {
  const supabase = getServiceClient();
  const [{ data: rows, error }, plans, { data: files }] = await Promise.all([
    supabase
      .from("coaching_students")
      .select("id, name, grade, coaching_ended, mentor:coaching_mentors(name)")
      .is("deleted_at", null)
      .eq("is_test", false),
    loadPlans(),
    supabase.storage.from("student-schedules").list("materials", { limit: 1000 }),
  ]);
  if (error) throw new Error(error.message);

  const students: LibraryStudent[] = (rows ?? []).map((r) => {
    const m = r.mentor as unknown as { name?: string } | { name?: string }[] | null;
    return {
      id: r.id,
      name: r.name,
      grade: r.grade ?? "",
      mentor: (Array.isArray(m) ? m[0]?.name : m?.name) ?? "",
      ended: !!r.coaching_ended,
    };
  });
  const known = new Set(students.map((s) => s.id));

  const entries = new Map<string, LibraryEntry>();
  const entryFor = (kind: LibraryKind, subject: string, name: string, studentId: string, cover?: string | null) => {
    const key = `${kind}|${subject}|${name}`;
    let e = entries.get(key);
    if (!e) {
      e = { key, kind, subject, name, cover: cover ?? catalogCover(kind, name, subject), uses: [] };
      entries.set(key, e);
    }
    if (!e.cover && cover) e.cover = cover;
    let u = e.uses.find((x) => x.studentId === studentId);
    if (!u) {
      u = { studentId, shelf: false, shelfNames: [], planCount: 0, samples: [] };
      e.uses.push(u);
    }
    return u;
  };

  // 1) 교재 칸
  const ids = (files ?? []).map((f) => f.name.replace(/\.json$/, "")).filter((id) => known.has(id));
  const shelves = await Promise.all(ids.map(async (id) => [id, await loadMaterials(id)] as const));
  for (const [id, m] of shelves) {
    for (const r of m.books) {
      const names = r.books.split(",").map((x) => x.trim()).filter(Boolean);
      if (r.textbook && !names.includes("교과서")) names.unshift("교과서");
      for (const n of names) {
        const photo = r.photos?.[n] ? photoUrl(id, r.photos[n]) : null;
        const isTextbook = n === "교과서";
        const found = isTextbook ? undefined : findWorkbooks(n)[0];
        const u = isTextbook
          ? entryFor("textbook", r.subject, r.textbook || "교과서 (출판사 미입력)", id, r.textbook ? coverUrl(r.textbook) : photo)
          : entryFor("workbook", r.subject, found?.name ?? n, id, found && catalogCover("workbook", found.name, r.subject) ? null : photo);
        u.shelf = true;
        if (!isTextbook) u.shelfNames.push(n);
        u.status ??= r.status?.[n];
      }
    }
    for (const l of m.lectures) {
      if (!l.course) continue;
      const u = entryFor("lecture", l.subject, findLectures(l.course)[0]?.name ?? l.course, id);
      u.shelf = true;
      u.shelfNames.push(l.course);
      u.status ??= l.status;
    }
  }

  // 2) 주간 계획표: 과목을 못 알아낸 줄은 그 학생이 같은 책을 한 과목에서만 쓰면 그 과목으로 본다
  const byStudent = new Map<string, string[]>();
  for (const p of plans) {
    if (!known.has(p.student_id)) continue;
    const list = byStudent.get(p.student_id) ?? [];
    planLines(p.plan_data, "", list);
    byStudent.set(p.student_id, list);
  }
  for (const [id, lines] of byStudent) {
    const hits: (Found & { line: string })[] = [];
    for (const line of lines) for (const f of [...findWorkbooks(line), ...findLectures(line)]) hits.push({ ...f, line });
    const subjects = new Map<string, Set<string>>();
    for (const h of hits) {
      if (!h.subject) continue;
      const k = `${h.kind}|${h.name}`;
      subjects.set(k, (subjects.get(k) ?? new Set()).add(h.subject));
    }
    for (const h of hits) {
      const own = [...(subjects.get(`${h.kind}|${h.name}`) ?? [])];
      if (!h.subject && own.length > 1) continue; // 이미 과목별로 들어가 있어 새로 알려 줄 것이 없다
      const u = entryFor(h.kind, h.subject ?? own[0] ?? UNKNOWN_SUBJECT, h.name, id);
      u.planCount++;
      const s = h.line.slice(0, 80);
      if (u.samples.length < 3 && !u.samples.includes(s)) u.samples.push(s);
    }
  }

  return { entries: [...entries.values()], students };
}
