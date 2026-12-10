import Link from "next/link";
import { notFound } from "next/navigation";
import { findBankSubject } from "../../../subjects";
import { findCourse } from "@/lib/question-bank/units";
import { bankAssignLog, bankStats } from "@/lib/question-bank/assign";
import { StatsView } from "./stats-view";

export const dynamic = "force-dynamic";

function decode(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** 관리자: 세부 과목의 출제 기록과 문제별 정답률 */
export default async function BankStatsPage({ params }: { params: Promise<{ subject: string; course: string }> }) {
  const { subject, course } = await params;
  const s = findBankSubject(subject);
  if (!s) notFound();
  const c = findCourse(s.slug, decode(course));
  if (!c) notFound();
  const [rows, log] = await Promise.all([bankStats(s.slug, c.course), bankAssignLog(c.course)]);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href={`/admin/question-bank/${s.slug}/${encodeURIComponent(c.course)}`}
          className="text-xs text-ink/45 hover:text-indigo transition"
        >
          ← {c.course} 단원
        </Link>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold mt-3">
          Question Bank · {s.name} · {c.course}
        </div>
        <h1 className="text-4xl font-extrabold text-gradient mt-2">출제 기록</h1>
      </div>
      <StatsView rows={rows} log={log} />
    </div>
  );
}
