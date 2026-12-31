import { Shell } from "@/components/Shell";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { calendarEnabledFor } from "@/lib/schedule/store";

export default async function MentorLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/");
  if (session.role !== "mentor" && session.role !== "admin") redirect("/");

  const isAdmin = session.role === "admin";
  return (
    <Shell
      role={isAdmin ? "admin" : "mentor"}
      who={isAdmin ? "관리자 (학생 조회)" : session.mentorName || "멘토"}
      nav={
        isAdmin
          ? [
              { href: "/admin", label: "관리자 홈" },
              { href: "/admin/students", label: "학생 관리" },
              { href: "/admin/reviews", label: "복습 테스트" },
              { href: "/admin/review-status", label: "복습 테스트 상태" },
              { href: "/admin/send-calendar", label: "복습 테스트 제공 일정" },
            ]
          : [
              { href: "/mentor", label: "전체 학생 목록" },
              { href: "/mentor/review", label: "전체 학생 테스트" },
              ...((await calendarEnabledFor(session.mentorId, false))
                ? [{ href: "/mentor/calendar", label: "전체 학생 달력" }]
                : []),
            ]
      }
    >
      {children}
    </Shell>
  );
}
