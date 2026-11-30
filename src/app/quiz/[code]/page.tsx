import type { Metadata } from "next";
import { shareMeta } from "@/lib/share-meta";
import { getReviewSetByCode } from "@/lib/review/store";
import { redirect } from "next/navigation";
import { vocabPagePath } from "@/lib/review/vocab";
import QuizView from "./quiz-view";

export const dynamic = "force-dynamic";

// 카톡 미리보기에 테스트지 제목(과목)이 보이게 한다
export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const set = await getReviewSetByCode(code).catch(() => undefined);
  // 미리보기 제목은 "공통영어2 워크북 어법"처럼 과목·단원만: 끝의 날짜 괄호 "(11/24)"는 빼고,
  // "복습 테스트" 같은 말도 덧붙이지 않는다
  const name = (set?.title || "").replace(/\s*\(\d{1,2}\/\d{1,2}(\s*~\s*\d{1,2}\/\d{1,2})?\)\s*$/, "").trim();
  const subject = (set?.subject || "").trim();
  // 과목명과 단원명 사이는 "_" 로: "화법과 언어_표준 발음으로 국어 생활하기"
  const joined =
    subject && name.startsWith(subject + " ") ? `${subject}_${name.slice(subject.length).trim()}` : name;
  const title = joined || subject || "SKY MATE";
  return shareMeta(
    title,
    "SKY MATE 맞춤 복습 테스트입니다. 눌러서 문제를 풀고 바로 채점받아 보세요.",
  );
}

export default async function QuizRoute({ params }: { params: Promise<{ code: string }> }) {
  // 영단어 암기 퀴즈 세트면 전용 페이지로 보낸다 (코드는 주소에 붙여 기록 저장에 사용)
  const { code } = await params;
  const set = await getReviewSetByCode(code).catch(() => undefined);
  const vocab = set ? vocabPagePath(set) : null;
  // v= 배포 버전: 카톡 안 브라우저가 예전 페이지를 기억해 두고 다시 보여주는 것을 막는다
  const ver = (process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())).slice(0, 7);
  if (set && vocab) redirect(`${vocab}?code=${encodeURIComponent(set.code)}&v=${ver}`);
  return <QuizView />;
}
