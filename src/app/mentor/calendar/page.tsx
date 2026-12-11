import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { calendarEnabledFor, loadStudentEvents } from "@/lib/schedule/store";
import type { CalendarStudent } from "@/lib/schedule/types";
import { CalendarView } from "./calendar-view";

export const dynamic = "force-dynamic";

export default async function MentorCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ mentorId?: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const sp = await searchParams;
  const isAdmin = session.role === "admin";
  if (!calendarEnabledFor(session.mentorId, isAdmin)) redirect("/mentor");

  const viewingMentorId = isAdmin && sp.mentorId ? sp.mentorId : null;
  const effectiveMentorId = viewingMentorId || session.mentorId;
  if (!effectiveMentorId) redirect(isAdmin ? "/admin/mentors" : "/mentor");

  const supabase = getServiceClient();
  const [{ data: students }, { data: mentor }] = await Promise.all([
    supabase
      .from("coaching_students")
      .select("id, name, high_school, coaching_ended")
      .eq("mentor_id", effectiveMentorId)
      .eq("coaching_ended", false)
      .is("deleted_at", null)
      .order("name"),
    supabase.from("coaching_mentors").select("name").eq("id", effectiveMentorId).maybeSingle(),
  ]);

  const list: CalendarStudent[] = (students || []).map((s: any) => ({
    id: s.id,
    name: s.name,
    school: s.high_school ?? null,
  }));
  const events = (await Promise.all(list.map((s) => loadStudentEvents(s.id)))).flat();

  const backHref = viewingMentorId ? `/mentor?mentorId=${viewingMentorId}` : "/mentor";

  return (
    <div className="space-y-6">
      <div>
        <Link href={backHref} className="text-sm text-ink/55 hover:text-indigo">
          ← 담당 학생
        </Link>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold mt-2">
          Schedule
        </div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-gradient mt-2">
          {viewingMentorId ? `${mentor?.name ?? ""} 멘토 · 학생 일정 달력` : "학생 일정 달력"}
        </h1>
        <p className="text-ink/55 mt-2 text-sm">
          시험·수행평가·과제·학원·컨설팅 일정을 학생별로 한곳에 모아 봅니다. 날짜를 누르면 그날 일정을 보고 추가할 수 있어요.
        </p>
      </div>
      <CalendarView students={list} initialEvents={events} />
    </div>
  );
}
