import { NextResponse } from "next/server";
import { getReviewSetByCode } from "@/lib/review/store";
import { vocabPagePath } from "@/lib/review/vocab";
import { saveVoice } from "@/lib/review/voice";

export const runtime = "nodejs";

/** 영단어 퀴즈 '말하기' 목소리 저장. 공개(로그인 불필요), 단어 퀴즈 세트 코드가 있어야 한다. */
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const set = await getReviewSetByCode(url.searchParams.get("code") || "");
    if (!set || !vocabPagePath(set)) return NextResponse.json({ error: "없는 코드" }, { status: 404 });
    const index = Number(url.searchParams.get("i"));
    if (!Number.isInteger(index) || index < 0 || index >= set.questions.length) {
      return NextResponse.json({ error: "단어 번호 오류" }, { status: 400 });
    }
    const len = Number(req.headers.get("content-length") || 0);
    if (len > 1_500_000) return NextResponse.json({ error: "너무 김" }, { status: 413 });
    await saveVoice(set.id, index, req.headers.get("content-type") || "", await req.arrayBuffer());
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("[/api/review/submit-voice]", e?.message || e);
    return NextResponse.json({ error: "저장 실패" }, { status: 400 });
  }
}
