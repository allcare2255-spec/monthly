import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { addDays, buildCycleAnchors, cumulativeWeek, resolveCycleStart } from "@/lib/dates";
import { listSubmissionsByWeekAnyForm, listPreSubmissions, getNoteByWeek, getMidtermResult } from "@/lib/consulting/store";
import { weekStateFromWeek, isFirstMeetingWeek } from "@/lib/consulting/week";
import {
  FORM_TITLE,
  showsMidterm,
  midtermExamKey,
  MIDTERM_EXAM_LABEL,
  MIDTERM_FIELD,
  showsFinal,
  finalExamKey,
  FINAL_EXAM_LABEL,
} from "@/lib/consulting/forms";
import { isEmptyNoteHtml } from "@/lib/consulting/note-html";
import type { ConsultingSubmission, ConsultingNote, ConsultingFormType } from "@/types";
import { ConsultWorkspace } from "./consult-workspace";
import { MidtermPanel } from "./midterm-panel";
import { MoveWeekButton } from "./move-week-button";
import { WeeklyRoutineCard } from "./weekly-routine";
import { loadWeeklyRoutine } from "@/lib/consulting/routines-store";

export const dynamic = "force-dynamic";

export default async function ConsultPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cycle?: string; week?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const cycle = Number(sp.cycle || 1);
  const week = Number(sp.week || 1);

  const session = await getSession();
  if (!session?.mentorId && session?.role !== "admin") return null;

  const supabase = getServiceClient();
  const { data: student } = await supabase
    .from("coaching_students")
    .select("id, name, grade, coaching_start_date, mentor_id, mentor:coaching_mentors(name)")
    .eq("id", id)
    .maybeSingle();
  if (!student) return notFound();
  if (session.role !== "admin" && student.mentor_id !== session.mentorId) return notFound();

  const cumWeek = cumulativeWeek(cycle, week);

  const [{ data: restarts }, { data: cycleRows }, submissions, noteResult] = await Promise.all([
    supabase.from("coaching_restarts").select("cycle_number, start_date").eq("student_id", id),
    // 이후 월차가 이어지도록 전체 월차 오버라이드를 가져온다
    supabase.from("coaching_cycles").select("cycle_number, start_date, end_date").eq("student_id", id),
    // 같은 주차에 여러 번 제출됐어도 전부 가져온다 (이전 제출이 가려지지 않게)
    listSubmissionsByWeekAnyForm(id, cumWeek).catch(() => [] as ConsultingSubmission[]),
    // 마이그레이션 미적용 시에도 페이지가 죽지 않도록 방어
    getNoteByWeek(id, cumWeek).then(
      (n) => ({ ready: true, note: n }),
      () => ({ ready: false, note: null as ConsultingNote | null }),
    ),
  ]);

  // 라벨·중간고사 참고용으로는 가장 최근 제출을 쓴다 (화면에는 전부 보여준다)
  const submission = submissions[0] ?? null;

  // 멘토가 바뀐 뒤 첫 만남 주차: 처음 낸 사전 질문지를 맨 앞에 함께 보여준다 (원본은 원래 주차에 그대로)
  const preSubmissions = isFirstMeetingWeek(id, cumWeek)
    ? await listPreSubmissions(id).catch(() => [] as ConsultingSubmission[])
    : [];
  const shownSubmissions = [
    ...preSubmissions,
    ...submissions.filter((s) => !preSubmissions.some((p) => p.id === s.id)),
  ];
  const shownFirst = shownSubmissions[0] ?? null;

  // 재시작 + 월차 시작일 오버라이드를 앵커로 삼아, 수정한 월차 이후가 자동으로 이어지게 한다
  const anchors = buildCycleAnchors(restarts, cycleRows);

  const start = student.coaching_start_date;
  const effectiveStart = start ? resolveCycleStart(start, cycle, anchors) : null;
  const weekStart = effectiveStart ? addDays(effectiveStart, (week - 1) * 7) : null;
  const weekEnd = weekStart ? addDays(weekStart, 6) : null;

  // 중간고사 고정 섹션.
  //
  // 한 번 적은 내용은 그 주차에 영구히 남는다, 시험 기간이 끝나도 사라지지 않는다.
  // 그래서 기간 판정과 무관하게 저장된 내용을 먼저 읽고,
  //   - 내용이 있으면  → 언제나 띄운다 (기록 보존)
  //   - 내용이 없으면  → 시험 기간 + 대상 학년(고1·고2)일 때만 띄운다 (새로 적는 칸)
  // 덕분에 시험이 끝나면 빈 칸은 조용히 사라지고, 적어둔 기록만 남는다.
  //
  // 테이블이 아직 없으면(마이그레이션 미적용) 저장만 막고 화면은 그대로 띄운다.
  const midtermKey = midtermExamKey(cumWeek);
  const saved = await getMidtermResult(id, midtermKey).then(
    (content) => ({ ready: true, content }),
    () => ({ ready: false, content: "" }),
  );
  // 폼 종류와 무관하게 컨설팅 화면에 뜨므로 기간 판정은 weekly 기준으로 한다
  const midtermOn = saved.content.trim() !== "" || showsMidterm("weekly", student.grade);
  const midterm = midtermOn ? saved : null;

  // 기말고사 칸 (일회성): 적어둔 내용이 있으면 언제나, 없으면 대상 13명의 12/21 주차에만.
  const finalKey = finalExamKey(cumWeek);
  const finalSaved = await getMidtermResult(id, finalKey).then(
    (content) => ({ ready: true, content }),
    () => ({ ready: false, content: "" }),
  );
  const finalOn = finalSaved.content.trim() !== "" || showsFinal(id, weekStart, weekEnd);
  const finalExam = finalOn ? finalSaved : null;

  // 이 주차에 예정된 폼 종류 (제출물이 없을 때 안내용)
  const state = weekStateFromWeek(cumWeek);
  const expectedType: ConsultingFormType =
    state.kind === "form" ? state.formType : "weekly";

  const routine = await loadWeeklyRoutine(id).catch(() => null);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <Link href={`/mentor/students/${id}`} className="text-sm text-ink/55 hover:text-indigo">
          ← {student.name}
        </Link>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold mt-3">
          Consulting · {cumWeek}주차
        </div>
        <h1 className="text-4xl font-extrabold text-gradient mt-1">
          {student.name} <span className="text-ink/30 font-bold">·</span> {cumWeek}주차 컨설팅
        </h1>
        <p className="text-ink mt-2 text-sm">
          코칭 {cycle}개월차
          {weekStart && weekEnd ? ` · ${weekStart} ~ ${weekEnd}` : ""}
          <span className="ml-2 text-ink/50">
            ({FORM_TITLE[shownFirst?.form_type ?? expectedType]})
          </span>
        </p>
      </div>

      {/* 주차 이동 탭 */}
      <div className="flex gap-1 bg-white border border-ink/5 p-1 rounded-xl w-fit shadow-sm no-print">
        {[1, 2, 3, 4].map((w) => (
          <Link
            key={w}
            href={`/mentor/students/${id}/consult?cycle=${cycle}&week=${w}`}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              w === week
                ? "bg-gradient-to-r from-indigo to-violet text-white shadow-md shadow-indigo/30"
                : "text-ink/60 hover:bg-indigo/5"
            }`}
          >
            {cumulativeWeek(cycle, w)}주차
          </Link>
        ))}
        <Link
          href={`/mentor/students/${id}/weekly?cycle=${cycle}&week=${week}`}
          className="ml-2 px-4 py-2 rounded-lg text-sm font-semibold text-ink/60 hover:bg-indigo/5"
        >
          레포트 →
        </Link>
        <MoveWeekButton
          studentId={id}
          cumWeek={cumWeek}
          cycle={cycle}
          hasSubmission={!!submission}
          submissionLabel={submission ? FORM_TITLE[submission.form_type] : ""}
          hasNote={!isEmptyNoteHtml(noteResult.note?.note ?? "")}
        />
      </div>

      {!noteResult.ready && (
        <div className="rounded-2xl bg-gradient-to-br from-sunset/10 to-rose/10 border border-sunset/30 p-5 text-sm text-ink/75 no-print">
          멘토 메모 저장 기능은 DB 마이그레이션(
          <code className="text-xs">20260804_consulting_notes.sql</code>) 적용 후 사용할 수 있습니다.
        </div>
      )}

      {midterm && (
        <MidtermPanel
          studentId={id}
          examKey={midtermKey}
          examLabel={MIDTERM_EXAM_LABEL}
          initialContent={midterm.content}
          reportReceived={submission?.answers?.[MIDTERM_FIELD.key] ?? null}
          savable={midterm.ready}
        />
      )}

      {finalExam && (
        <MidtermPanel
          title="기말고사 결과"
          studentId={id}
          examKey={finalKey}
          examLabel={FINAL_EXAM_LABEL}
          initialContent={finalExam.content}
          savable={finalExam.ready}
        />
      )}

      {midterm && !midterm.ready && (
        <div className="rounded-2xl bg-gradient-to-br from-sunset/10 to-rose/10 border border-sunset/30 p-5 text-sm text-ink/75 no-print">
          중간고사 결과 저장 기능은 DB 마이그레이션(
          <code className="text-xs">20261013_midterm_results.sql</code>) 적용 후 사용할 수 있습니다.
        </div>
      )}

      {/* 학생 주간 일정표 (등록된 학생만) */}
      {routine && <WeeklyRoutineCard routine={routine} />}

      <ConsultWorkspace
        key={cumWeek}
        studentId={id}
        studentName={student.name}
        mentorName={(student as unknown as { mentor?: { name: string } | null }).mentor?.name || ""}
        cumWeek={cumWeek}
        cycle={cycle}
        weekStart={weekStart}
        weekEnd={weekEnd}
        submissions={shownSubmissions}
        expectedType={expectedType}
        initialNote={noteResult.note?.note ?? ""}
        noteSavable={noteResult.ready}
      />
    </div>
  );
}
