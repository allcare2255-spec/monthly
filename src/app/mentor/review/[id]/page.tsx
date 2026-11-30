import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getReviewSetById, listAttemptsBySet } from "@/lib/review/store";
import { vocabPagePath } from "@/lib/review/vocab";
import { listVoices } from "@/lib/review/voice";
import { ReviewDetail } from "./review-detail";

export const dynamic = "force-dynamic";

export default async function ReviewSetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return null;

  const set = await getReviewSetById(id);
  if (!set) return notFound();
  if (session.role !== "admin" && set.mentorId !== session.mentorId) return notFound();

  const attempts = await listAttemptsBySet(id);
  // 영단어 퀴즈면 '말하기' 목소리도 단어별로
  const vocab = vocabPagePath(set) !== null;
  const voices = vocab ? await listVoices(set.id, set.questions.length) : [];

  return <ReviewDetail set={set} attempts={attempts} vocab={vocab} voices={voices} />;
}
