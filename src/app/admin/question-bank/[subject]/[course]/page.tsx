import Link from "next/link";
import { notFound } from "next/navigation";
import { findBankSubject } from "../../subjects";
import { findCourse, questionsOf, treeOf, viewsOf } from "@/lib/question-bank/units";
import { UnitTree } from "./unit-tree";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function decode(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** 관리자: 문제 은행 세부 과목, 단원 트리 */
export default async function BankCoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ subject: string; course: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { subject, course } = await params;
  const { view = "" } = await searchParams;
  const s = findBankSubject(subject);
  if (!s) notFound();
  const c = findCourse(s.slug, decode(course));
  if (!c) notFound();
  const views = viewsOf(c);
  const tree = treeOf(c, view) ?? views[0];
  const base = `/admin/question-bank/${s.slug}/${encodeURIComponent(c.course)}`;

  const { data: studentRows } = await getServiceClient()
    .from("coaching_students")
    .select("id, name, coaching_ended, mentor:coaching_mentors(name)")
    .is("deleted_at", null)
    .order("name");
  const students = ((studentRows as any[]) || [])
    .filter((st) => !st.coaching_ended)
    .map((st) => ({ id: st.id as string, name: st.name as string, mentor: (st.mentor?.name as string) ?? null }));

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/admin/question-bank/${s.slug}`} className="text-xs text-ink/45 hover:text-indigo transition">
          ← {s.name}
        </Link>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold mt-3">
          Question Bank · {s.name}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3 mt-2">
          <h1 className="text-4xl font-extrabold text-gradient">{c.course}</h1>
          <Link
            href={`/admin/question-bank/${s.slug}/${encodeURIComponent(c.course)}/stats`}
            className="rounded-full border border-indigo/30 bg-indigo/5 px-4 py-1.5 text-xs font-semibold text-indigo hover:border-indigo transition"
          >
            출제 기록 · 문제별 정답률 →
          </Link>
        </div>
      </div>

      {views.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink/45 mr-1">나눠 보기</span>
          {views.map((v) => (
            <Link
              key={v.id}
              href={v.id ? `${base}?view=${v.id}` : base}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                v.id === tree.id
                  ? "bg-indigo text-white shadow-sm"
                  : "border border-indigo/30 bg-white text-indigo hover:border-indigo"
              }`}
            >
              {v.label}
            </Link>
          ))}
        </div>
      )}

      <UnitTree
        key={tree.id}
        units={tree.units}
        counts={Object.fromEntries(Object.entries(questionsOf(s.slug, c.course, tree.id)).map(([k, v]) => [k, v.length]))}
        subject={s.slug}
        course={c.course}
        view={tree.id}
        students={students}
      />
    </div>
  );
}
