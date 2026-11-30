import { NextResponse } from "next/server";
import { getReviewSetByCode, saveAttempt } from "@/lib/review/store";
import { vocabPagePath } from "@/lib/review/vocab";
import type { GradeResult, GradedItem } from "@/types";

export const runtime = "nodejs";

/**
 * 영단어 암기 퀴즈(정적 페이지) 완료 기록. 공개(로그인 불필요).
 * 단어별로 "한 번도 안 틀리고 넘어갔는지"를 정답 여부로 저장한다.
 * 틀린 문제는 페이지 안에서 맞힐 때까지 다시 나오므로, 완료 자체가 25개 전부 맞힌 상태다.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const set = await getReviewSetByCode(String(body.code || ""));
    if (!set || !vocabPagePath(set)) {
      return NextResponse.json({ error: "해당 코드의 단어 퀴즈를 찾을 수 없습니다." }, { status: 404 });
    }
    const wrong: Record<string, unknown> = body.wrong && typeof body.wrong === "object" ? body.wrong : {};
    const rawDur = Number(body.durationSec);
    const durationSec = Number.isFinite(rawDur) && rawDur >= 0 && rawDur <= 86400 ? Math.round(rawDur) : null;

    const items: GradedItem[] = set.questions.map((q, i) => {
      const n = Math.max(0, Math.min(99, Math.floor(Number(wrong[i]) || 0)));
      return {
        index: i,
        type: q.type,
        question: q.question,
        studentAnswer: n ? `${n}번 틀린 뒤 맞힘` : "한 번에 맞힘",
        correctAnswer: q.answer,
        isCorrect: n === 0,
        score: n === 0 ? 1 : 0,
        explanation: q.explanation,
        feedback: "",
      };
    });
    const correct = items.filter((it) => it.isCorrect).length;
    const result: GradeResult = {
      total: items.length,
      correct,
      scorePercent: items.length ? Math.round((correct / items.length) * 100) : 0,
      items,
    };
    await saveAttempt(set, String(body.name || ""), result, durationSec);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("[/api/review/submit-vocab]", e);
    return NextResponse.json({ error: e?.message || "기록 저장 실패" }, { status: 500 });
  }
}
