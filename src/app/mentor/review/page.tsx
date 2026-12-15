import Link from "next/link";
import { getSession } from "@/lib/session";
import { listReviewSetsByMentor } from "@/lib/review/store";
import { ReviewList, type ReviewRow } from "./review-list";

export const dynamic = "force-dynamic";

export default async function ReviewListPage() {
  const session = await getSession();
  if (!session) return null;

  const sets = session.mentorId ? await listReviewSetsByMentor(session.mentorId) : [];

  const rows: ReviewRow[] = (sets as any[]).map((s) => ({
    id: s.id,
    title: s.title,
    subject: s.subject ?? null,
    created_at: s.created_at,
    status: s.status,
    studentName: s.student?.name ?? null,
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-ink tracking-tight">복습 출제·관리</h1>
        <Link
          href="/mentor/review/new"
          className="rounded-lg bg-indigo px-4 py-2 text-sm font-semibold text-white whitespace-nowrap hover:bg-violet transition"
        >
          + 새 복습 출제
        </Link>
      </div>

      {!session.mentorId ? (
        <div className="rounded-2xl bg-gradient-to-br from-sunset/10 to-rose/10 border border-sunset/30 p-6 text-sm text-ink/80">
          관리자 계정은 출제 목록이 없습니다. 멘토 계정으로 로그인해 출제하세요.
        </div>
      ) : (
        <ReviewList rows={rows} />
      )}
    </div>
  );
}
