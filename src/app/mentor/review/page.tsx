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
        <div>
          <h1 className="text-3xl font-extrabold text-gradient">복습 출제·관리</h1>
          <p className="text-ink/65 mt-1.5 text-sm">
            자료(사진/PDF)를 올리면 AI가 복습 테스트를 만들어 줍니다. 링크를 학생에게 전달하세요.
          </p>
        </div>
        <Link
          href="/mentor/review/new"
          className="btn-gradient rounded-xl px-5 py-2.5 font-semibold whitespace-nowrap"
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
