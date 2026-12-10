import Link from "next/link";
import { notFound } from "next/navigation";
import { BANK_SUBJECTS, findBankSubject } from "../subjects";
import { coursesOf, leafCount } from "@/lib/question-bank/units";

export function generateStaticParams() {
  return BANK_SUBJECTS.map((s) => ({ subject: s.slug }));
}

/** 관리자: 문제 은행 과목 페이지, 세부 과목을 고른다 */
export default async function BankSubjectPage({ params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  const s = findBankSubject(subject);
  if (!s) notFound();
  const courses = coursesOf(s.slug);

  return (
    <div className="space-y-10">
      <div>
        <Link href="/admin/question-bank" className="text-xs text-ink/45 hover:text-indigo transition">
          ← 문제 은행
        </Link>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold mt-3">Question Bank</div>
        <h1 className="text-4xl font-extrabold mt-2 flex items-center gap-3">
          <span>{s.emoji}</span>
          <span className="text-gradient">{s.name}</span>
        </h1>
        <p className="text-ink/55 mt-2 text-sm">세부 과목을 골라 단원을 봅니다</p>
      </div>

      {courses.length === 0 ? (
        <p className="text-center text-ink/40 py-16 text-sm">아직 등록된 세부 과목이 없습니다.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map((c) => (
            <Link
              key={c.course}
              href={`/admin/question-bank/${s.slug}/${encodeURIComponent(c.course)}`}
              className={`group relative overflow-hidden rounded-2xl bg-white border border-ink/5 p-5 hover:shadow-xl ${s.shadow} transition`}
            >
              <div
                className={`absolute -right-12 -top-12 w-32 h-32 rounded-full bg-gradient-to-br ${s.blob} blur-2xl group-hover:scale-125 transition duration-500`}
              />
              <div className="relative">
                <div className="text-ink font-bold text-lg">{c.course} →</div>
                <p className="text-ink/50 text-xs mt-1">
                  대단원 {c.units.length}개 · 단원 {leafCount(c.units)}개
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
