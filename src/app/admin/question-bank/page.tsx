import Link from "next/link";
import { BANK_SUBJECTS } from "./subjects";

/** 관리자: 문제 은행 (과목별 페이지, 내용은 함께 구성 예정) */
export default function AdminQuestionBankPage() {
  return (
    <div className="space-y-10">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold">Question Bank</div>
        <h1 className="text-4xl font-extrabold text-gradient mt-2">문제 은행</h1>
        <p className="text-ink/55 mt-2 text-sm">과목을 골라 들어갑니다</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {BANK_SUBJECTS.map((s) => (
          <Link
            key={s.slug}
            href={`/admin/question-bank/${s.slug}`}
            className={`group relative overflow-hidden rounded-2xl bg-white border border-ink/5 p-6 hover:shadow-xl ${s.shadow} transition`}
          >
            <div
              className={`absolute -right-12 -top-12 w-40 h-40 rounded-full bg-gradient-to-br ${s.blob} blur-2xl group-hover:scale-125 transition duration-500`}
            />
            <div className="relative">
              <div className="text-2xl">{s.emoji}</div>
              <div className="text-ink font-bold text-lg mt-3">{s.name} →</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
