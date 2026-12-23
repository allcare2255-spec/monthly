import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { buildLibrary } from "@/lib/library/build";
import { LibraryView } from "./library-view";

export const dynamic = "force-dynamic";

/** 관리자 전용 서재: 모든 학생이 쓰는 교재와 인강 */
export default async function AdminLibraryPage() {
  const session = await getSession();
  if (session?.role !== "admin") redirect("/");
  const { entries, students } = await buildLibrary();
  return <LibraryView entries={entries} students={students} />;
}
