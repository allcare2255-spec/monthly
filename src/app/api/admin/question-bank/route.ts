import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { assignFromBank, remainingByStudent } from "@/lib/question-bank/assign";

export const runtime = "nodejs";

/** 관리자: 문제 은행 출제 (action=assign) 또는 학생별 남은 문제 수 조회 (action=remaining) */
export async function POST(req: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "권한 없음" }, { status: 403 });
  try {
    const b = await req.json();
    const subject = String(b.subject || "");
    const course = String(b.course || "");
    const view = String(b.view || "");
    const unitKeys: string[] = Array.isArray(b.unitKeys) ? b.unitKeys.map(String) : [];
    const studentIds: string[] = Array.isArray(b.studentIds) ? b.studentIds.map(String) : [];
    if (!unitKeys.length || !studentIds.length) {
      return NextResponse.json({ error: "단원과 학생을 골라 주세요." }, { status: 400 });
    }
    if (b.action === "remaining") {
      return NextResponse.json({ remaining: await remainingByStudent(subject, course, unitKeys, studentIds, view) });
    }
    const count = Math.floor(Number(b.count));
    if (!(count >= 1 && count <= 200)) return NextResponse.json({ error: "문제 수는 1~200 사이로 정해 주세요." }, { status: 400 });
    const date = String(b.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "출제일을 골라 주세요." }, { status: 400 });
    const order = b.order === "easy" || b.order === "random" ? b.order : "study";
    const results = await assignFromBank({ subject, course, view, unitKeys, studentIds, count, date, order });
    return NextResponse.json({ results });
  } catch (e: any) {
    console.error("[/api/admin/question-bank]", e);
    return NextResponse.json({ error: e?.message || "출제 중 오류가 발생했습니다." }, { status: 500 });
  }
}
