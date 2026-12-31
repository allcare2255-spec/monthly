import Link from "next/link";
import { PageTitle } from "@/components/PageTitle";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { calendarEnabledFor, loadStudentEvents } from "@/lib/schedule/store";
import type { CalendarStudent } from "@/lib/schedule/types";
import { CalendarView } from "./calendar-view";
import { WidePage } from "../students/[id]/wide-page";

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
  if (!(await calendarEnabledFor(session.mentorId, isAdmin))) redirect("/mentor");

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
      <WidePage />
      <div>
        {/* 관리자가 멘토 달력을 볼 때만 돌아가기 링크 */}
        {viewingMentorId && (
          <Link href={backHref} className="text-sm text-ink/55 hover:text-indigo">
            ← 학생 목록
          </Link>
        )}
        <div className={viewingMentorId ? "mt-2" : ""}>
          <PageTitle
            eyebrow="Calendar"
            title={viewingMentorId ? `${mentor?.name ?? ""} 멘토 · 전체 학생 달력` : "전체 학생 달력"}
          />
        </div>
      </div>
      <CalendarView students={list} initialEvents={events} />
    </div>
  );
}
