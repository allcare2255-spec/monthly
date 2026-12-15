import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { normalizeRoutine, saveWeeklyRoutine } from "@/lib/consulting/routines-store";

export const dynamic = "force-dynamic";

/** 학생 주간 일정 저장: 관리자, 또는 그 학생 담당 멘토 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const studentId = String(body?.studentId || "");
  if (!studentId) return NextResponse.json({ error: "학생이 없습니다" }, { status: 400 });

  if (session.role !== "admin") {
    const { data } = await getServiceClient()
      .from("coaching_students")
      .select("mentor_id")
      .eq("id", studentId)
      .maybeSingle();
    if (!data || data.mentor_id !== session.mentorId) {
      return NextResponse.json({ error: "권한이 없습니다" }, { status: 403 });
    }
  }

  // routine: null 이면 주간 일정 삭제
  const routine = body?.routine === null ? null : normalizeRoutine(body?.routine);
  if (body?.routine !== null && !routine) return NextResponse.json({ error: "잘못된 일정입니다" }, { status: 400 });

  try {
    await saveWeeklyRoutine(studentId, routine);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "저장 실패" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, routine });
}
