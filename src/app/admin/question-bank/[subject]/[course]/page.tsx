import Link from "next/link";
import { notFound } from "next/navigation";
import { findBankSubject } from "../../subjects";
import { findCourse, questionsOf } from "@/lib/question-bank/units";
import { UnitTree } from "./unit-tree";

function decode(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** 관리자: 문제 은행 세부 과목, 단원 트리 */
export default async function BankCoursePage({ params }: { params: Promise<{ subject: string; course: string }> }) {
  const { subject, course } = await params;
  const s = findBankSubject(subject);
  if (!s) notFound();
  const c = findCourse(s.slug, decode(course));
  if (!c) notFound();

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/admin/question-bank/${s.slug}`} className="text-xs text-ink/45 hover:text-indigo transition">
          ← {s.name}
        </Link>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold mt-3">
          Question Bank · {s.name}
        </div>
        <h1 className="text-4xl font-extrabold text-gradient mt-2">{c.course}</h1>
      </div>

      <UnitTree units={c.units} counts={Object.fromEntries(Object.entries(questionsOf(s.slug, c.course)).map(([k, v]) => [k, v.length]))} />
    </div>
  );
}
