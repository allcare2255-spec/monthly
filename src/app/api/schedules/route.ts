import { NextResponse } from "next/server";
import crypto from "crypto";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { calendarEnabledFor, loadStudentEvents, saveStudentEvents } from "@/lib/schedule/store";
import { CATEGORY_KEYS, doneDatesOf, type ScheduleEvent } from "@/lib/schedule/types";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || null;
};

/** 이 세션이 학생 일정을 고칠 수 있는지: 관리자, 또는 시범 적용 멘토가 담당하는 학생 */
async function canEdit(studentId: string) {
  const session = await getSession();
  if (!session) return false;
  const isAdmin = session.role === "admin";
  if (!(await calendarEnabledFor(session.mentorId, isAdmin))) return false;
  if (isAdmin) return true;
  const { data } = await getServiceClient()
    .from("coaching_students")
    .select("mentor_id")
    .eq("id", studentId)
    .maybeSingle();
  return !!data && data.mentor_id === session.mentorId;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const action = body?.action;
  const studentId = String(body?.studentId || body?.event?.studentId || "");
  if (!studentId) return NextResponse.json({ error: "학생을 골라주세요" }, { status: 400 });
  if (!(await canEdit(studentId))) return NextResponse.json({ error: "권한이 없습니다" }, { status: 403 });

  const events = await loadStudentEvents(studentId);

  if (action === "delete") {
    const id = String(body?.id || "");
    await saveStudentEvents(studentId, events.filter((e) => e.id !== id));
    return NextResponse.json({ ok: true });
  }

  if (action === "upsert") {
    const e = body?.event || {};
    const title = clean(e.title, 100);
    const date = typeof e.date === "string" && DATE_RE.test(e.date) ? e.date : null;
    if (!title) return NextResponse.json({ error: "일정 이름을 적어주세요" }, { status: 400 });
    if (!date) return NextResponse.json({ error: "날짜를 골라주세요" }, { status: 400 });
    const category = CATEGORY_KEYS.includes(e.category) ? e.category : "homework";
    let endDate = typeof e.endDate === "string" && DATE_RE.test(e.endDate) && e.endDate > date ? e.endDate : null;
    const repeatWeekly = !!e.repeatWeekly;
    const repeatUntil =
      repeatWeekly && typeof e.repeatUntil === "string" && DATE_RE.test(e.repeatUntil) && e.repeatUntil >= date
        ? e.repeatUntil
        : null;
    if (repeatWeekly) endDate = null;

    const ev: ScheduleEvent = {
      id: typeof e.id === "string" && e.id ? e.id : crypto.randomUUID(),
      studentId,
      category,
      categoryLabel: category === "etc" ? clean(e.categoryLabel, 20) : null,
      title,
      date,
      endDate,
      time: clean(e.time, 30),
      memo: clean(e.memo, 2000),
      repeatWeekly,
      repeatUntil,
      // 반복 일정은 완료를 날짜별로 저장한다
      done: repeatWeekly ? false : !!e.done,
      doneDates: repeatWeekly
        ? doneDatesOf({ date, done: !!e.done, doneDates: e.doneDates })
            .filter((d) => typeof d === "string" && DATE_RE.test(d))
            .slice(0, 400)
        : null,
      updatedAt: new Date().toISOString(),
    };

    // 학생을 바꿔 저장한 경우: 원래 학생 파일에서 빼낸다
    const fromStudentId = typeof body?.fromStudentId === "string" ? body.fromStudentId : null;
    if (fromStudentId && fromStudentId !== studentId && (await canEdit(fromStudentId))) {
      const prev = await loadStudentEvents(fromStudentId);
      await saveStudentEvents(fromStudentId, prev.filter((x) => x.id !== ev.id));
    }

    const i = events.findIndex((x) => x.id === ev.id);
    if (i >= 0) events[i] = ev;
    else events.push(ev);
    await saveStudentEvents(studentId, events);
    return NextResponse.json({ ok: true, event: ev });
  }

  return NextResponse.json({ error: "알 수 없는 요청" }, { status: 400 });
}
