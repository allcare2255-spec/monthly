import { Shell } from "@/components/Shell";
import { getSession } from "@/lib/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <Shell
      role="admin"
      who="총괄 관리자"
      nav={[
        { href: "/admin", label: "대시보드" },
        { href: "/admin/mentors", label: "멘토 관리" },
        { href: "/admin/students", label: "학생 관리" },
        { href: "/admin/library", label: "서재" },
        { href: "/admin/reviews", label: "복습 테스트" },
        { href: "/admin/review-status", label: "복습 테스트 상태" },
        { href: "/admin/send-calendar", label: "복습 테스트 제공 일정" },
        { href: "/admin/question-bank", label: "문제 은행" },
        { href: "/admin/demo", label: "개인 링크 & 집계" },
      ]}
    >
      {children}
    </Shell>
  );
}
