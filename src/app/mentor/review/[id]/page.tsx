import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getReviewSetById, getStudentNameForSet, listAttemptsBySet } from "@/lib/review/store";
import { vocabPagePath } from "@/lib/review/vocab";
import { listVoices } from "@/lib/review/voice";
import { ReviewDetail } from "./review-detail";

export const dynamic = "force-dynamic";

export default async function ReviewSetDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const { from } = await searchParams;
  const session = await getSession();
  if (!session) return null;

  const set = await getReviewSetById(id);
  if (!set) return notFound();
  if (session.role !== "admin" && set.mentorId !== session.mentorId) return notFound();

  const attempts = await listAttemptsBySet(id);
  // 영단어 퀴즈면 '말하기' 목소리도 단어별로
  const vocab = vocabPagePath(set) !== null;
  const voices = vocab ? await listVoices(set.id, set.questions.length) : [];

  // 관리자는 멘토 목록(관리자 계정엔 비어 있음) 대신 관리자 화면으로 돌아간다
  let back = { href: "/mentor/review", label: "복습 목록" };
  if (session.role === "admin") {
    back =
      from === "status"
        ? { href: "/admin/review-status", label: "복습 테스트 상태" }
        : from === "calendar"
          ? { href: "/admin/send-calendar", label: "복습 테스트 제공 일정" }
          : { href: "/admin/reviews", label: "복습 테스트" };
  }
  // 학생 화면에서 들어왔으면 뒤로가기도 그 학생 화면으로
  if (from === "student" && set.studentId) {
    const name = await getStudentNameForSet(set);
    back = { href: `/mentor/students/${set.studentId}`, label: name ? `${name} 학생` : "학생 화면" };
  }

  return <ReviewDetail set={set} attempts={attempts} vocab={vocab} voices={voices} back={back} isAdmin={session.role === "admin"} />;
}
