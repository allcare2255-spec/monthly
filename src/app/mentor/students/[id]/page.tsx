import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { addDays, buildCycleAnchors, currentWeekWithAnchors, resolveCycleStart, todaySeoul } from "@/lib/dates";
import { openCycles, planAutoCycles } from "@/lib/auto-cycle";
import { NewCycleButton } from "./new-cycle-button";
import { CycleCards, type CycleInfo } from "./cycle-cards";
import { listReviewSetsByStudent, type ReviewStatus } from "@/lib/review/store";
import { ensureToken, listSubmissionsByStudent, listTrashedSubmissions } from "@/lib/consulting/store";
import { weekStateForStudent } from "@/lib/consulting/week";
import { ConsultingSection } from "./consulting-section";
import { loadDailyRules, loadWeeklyRoutine, normalizeRules } from "@/lib/consulting/routines-store";
import { RoutinePanel } from "./routine-panel";
import { DailyRulesPanel } from "./daily-rules-panel";
import { RequestsPanel } from "./requests-panel";
import { ChecksPanel } from "./checks-panel";
import { SectionTabs, type SectionTab } from "./section-tabs";
import { MoreToggle } from "./more-toggle";
import { ReviewStatusBadge } from "@/app/mentor/review/status-badge";
import { ReviewList } from "../../review/review-list";
import { CalendarView } from "../../calendar/calendar-view";
import { MaterialsPanel } from "./materials-panel";
import { loadMaterials, normalizeMaterials } from "@/lib/consulting/materials-store";
import { loadRequests } from "@/lib/consulting/requests-store";
import { loadChecks } from "@/lib/consulting/checks-store";
import { calendarEnabledFor, loadStudentEvents } from "@/lib/schedule/store";
import type { ScheduleEvent } from "@/lib/schedule/types";
import { MiniCalendar } from "./mini-calendar";
import { WidePage } from "./wide-page";

export const dynamic = "force-dynamic";

export default async function StudentHubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return null;
  const supabase = getServiceClient();
  const { data: student } = await supabase
    .from("coaching_students")
    .select("id, name, grade, high_school, phone, parent_phone, coaching_start_date, coaching_ended, deleted_at, mentor_id, mentor:coaching_mentors(name)")
    .eq("id", id)
    .maybeSingle();
  if (!student) return notFound();
  if (session.role !== "admin" && student.mentor_id !== session.mentorId) return notFound();
  const isAdmin = session.role === "admin";
  const start = student.coaching_start_date;

  // 학생별 독립 조회를 병렬 실행 (기존에는 순차 await 로 DB 라운드트립이 누적됐음)
  const [
    { data: weeklyRows },
    { data: monthlyRows },
    { data: cycleRows },
    { data: restartRows },
    reviewSets,
    consulting,
    calendarEvents,
    routine,
    dailyRules,
    requests,
    materials,
    checks,
  ] = await Promise.all([
    // 사이클 목록, weekly/monthly reports에 존재하는 모든 cycle_number
    supabase.from("coaching_weekly_reports").select("cycle_number, week_number").eq("student_id", id),
    supabase.from("coaching_monthly_reports").select("cycle_number").eq("student_id", id),
    // [수정 9] 월차별 날짜 오버라이드 / 메모
    supabase.from("coaching_cycles").select("cycle_number, start_date, end_date, memo").eq("student_id", id),
    // [변경 3] 재시작 앵커
    supabase.from("coaching_restarts").select("cycle_number, start_date").eq("student_id", id),
    // 이 학생에게 연결된 복습 세트
    listReviewSetsByStudent(id) as Promise<{
      id: string; code: string; title: string; subject: string | null; created_at: string; status: ReviewStatus;
      scheduledSendAt: string | null;
    }[]>,
    // 컨설팅 폼, 공개 링크 토큰 + 제출 내역 (마이그레이션 미적용 시에도 페이지가 죽지 않도록 방어)
    (async () => {
      try {
        const token = await ensureToken(id);
        const [subs, trashed] = await Promise.all([
          listSubmissionsByStudent(id),
          listTrashedSubmissions(id),
        ]);
        return { ready: true, token, subs, trashed };
      } catch {
        return {
          ready: false,
          token: null as string | null,
          subs: [] as Awaited<ReturnType<typeof listSubmissionsByStudent>>,
          trashed: [] as Awaited<ReturnType<typeof listSubmissionsByStudent>>,
        };
      }
    })(),
    // 오른쪽 작은 달력용 이 학생 일정 (달력을 쓰는 멘토만, 실패해도 페이지는 그대로)
    calendarEnabledFor(session.mentorId, session.role === "admin")
      ? loadStudentEvents(id).catch(() => [] as ScheduleEvent[])
      : Promise.resolve(null),
    // 주간 일정 (저장된 것, 없으면 처음 값)
    loadWeeklyRoutine(id).catch(() => null),
    // 기상·과제 제출 시간 (주간 일정 아래)
    loadDailyRules(id).catch(() => normalizeRules(null)),
    // 요청 사항 (주간 일정 아래)
    loadRequests(id).catch(() => []),
    // 인강·교재 (주간 일정과 요청 사항 사이)
    loadMaterials(id).catch(() => normalizeMaterials(null)),
    // 확인 필요 (요청 사항 위)
    loadChecks(id).catch(() => []),
  ]);

  const overrides: Record<number, { start_date: string | null; end_date: string | null; memo: string | null }> = {};
  (cycleRows || []).forEach((r) => {
    overrides[r.cycle_number] = { start_date: r.start_date, end_date: r.end_date, memo: r.memo };
  });

  // 재시작 + 월차 시작일 오버라이드를 앵커로 삼아, 수정한 월차 이후가 자동으로 이어지게 한다
  const anchors = buildCycleAnchors(restartRows, cycleRows);

  const cycleSet = new Set<number>();
  (weeklyRows || []).forEach((r) => cycleSet.add(r.cycle_number));
  (monthlyRows || []).forEach((r) => cycleSet.add(r.cycle_number));

  // 다음 사이클은 시작 전주 금요일부터 자동으로 열린다 (코칭 종료·휴지통 학생 제외)
  const autoPlan =
    start && !student.coaching_ended && !student.deleted_at && weeklyRows && monthlyRows && cycleRows && restartRows
      ? planAutoCycles(
          start,
          Math.max(0, ...cycleSet),
          anchors,
          Object.fromEntries(cycleRows.map((r) => [r.cycle_number, r.end_date])),
          todaySeoul(),
        )
      : null;
  if (autoPlan) {
    for (const cycle of await openCycles(supabase, id, autoPlan.open)) {
      cycleSet.add(cycle);
      weeklyRows?.push({ cycle_number: cycle, week_number: 1 });
    }
  }

  const cycles = Array.from(cycleSet).sort((a, b) => a - b);
  const nextCycle = cycles.length ? Math.max(...cycles) + 1 : 1;

  // [수정 1] 첫 코칭 시작일 ~ 오늘(KST) 누적 주차.
  // 한 주를 통으로 쉬어 월차 시작일을 미룬 학생은 날짜만 세면 실제보다 앞서 나가므로,
  // 월차 앵커(재시작 / 월차 시작일 오버라이드)를 반영해 오늘이 속한 주차를 구한다.
  const currentWeek = currentWeekWithAnchors(start, anchors);

  // 사이클별 week 진행 카운트 (몇 주차까지 시작됐는지)
  const weekCountByCycle: Record<number, number> = {};
  (weeklyRows || []).forEach((r) => {
    weekCountByCycle[r.cycle_number] = Math.max(
      weekCountByCycle[r.cycle_number] || 0,
      r.week_number,
    );
  });

  const consultingToken: string | null = consulting.token;
  const submissions = consulting.subs;
  const trashedSubmissions = consulting.trashed;
  const consultingReady = consulting.ready;

  const hasSide = !!calendarEvents || !!routine || requests.length > 0 || checks.length > 0;

  const weekState = weekStateForStudent(start, anchors);
  const consultingCurrent =
    weekState.kind === "form"
      ? { state: "form" as const, week: weekState.week, formType: weekState.formType }
      : { state: "other" as const };

  // 이름 옆 카테고리 (보이는 칸만)
  const sectionTabs: SectionTab[] = [
    // 학생 정보는 전체 보기에서만 (따로 버튼 없음)
    { key: "consult", label: "질문지 제출" },
    { key: "coaching", label: "컨설팅·계획표·레포트" },
    { key: "review", label: "복습 테스트" },
    ...(hasSide
      ? [...(calendarEvents ? [{ key: "calendar", label: "달력" }] : []), { key: "routine", label: "시간표" }]
      : []),
    { key: "rules", label: "인증 시간" },
    ...(hasSide
      ? [
          { key: "books", label: "교과서·문제집" },
          { key: "lectures", label: "인강" },
          { key: "checks", label: "확인 필요" },
          { key: "requests", label: "요청 사항" },
        ]
      : []),
  ];

  return (
    <div className="space-y-8" data-student-page>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="relative">
        <Link href={isAdmin ? "/admin/students" : "/mentor"} className="text-sm text-ink/55 hover:text-indigo">
          ← {isAdmin ? "학생 관리" : "학생 목록"}
        </Link>
        {/* [수정 2] 이름 옆 학년 표시, 이름 아래 학교명 제거 */}
        <h1 className="text-4xl font-extrabold text-gradient mt-2">
          {student.name}
          {student.grade ? `(${student.grade})` : ""}
        </h1>
        {/* 시간표 카테고리에서만 보이는 안내 (section-tabs 에서 숨김 처리).
            제목 줄 높이를 바꾸지 않도록 띄워서 아래 여백 자리에 놓는다 (버튼 줄이 다른 카테고리와 같은 높이) */}
        <p data-routine-note className="absolute left-0 top-full mt-1.5 whitespace-nowrap text-sm text-ink/60">
          주간 고정 일정입니다. 일정 변경 시 자유롭게 수정해주셔도 됩니다.
        </p>
        {isAdmin && (student as any).mentor?.name && (
          <p className="text-ink/55 mt-2 text-sm">담당 {(student as any).mentor.name} 멘토</p>
        )}
      </div>
      <div className="flex-1 min-w-0 pb-1">
        <SectionTabs tabs={sectionTabs} storageKey={`student-view-${id}`} />
      </div>
      </div>

      {/* 2단: 왼쪽은 기존 내용, 오른쪽은 달력 + 주간 일정 (보여줄 게 있을 때만) */}
      {hasSide && <WidePage />}
      <div data-cols className={hasSide ? "grid grid-cols-1 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-6 items-start" : ""}>
      <div className="space-y-8 min-w-0" data-col="info rules review consult coaching">
      <section data-sec="info" className="space-y-3">
        <h2 className="text-base font-bold text-ink">학생 정보</h2>
        <div className="rounded-2xl bg-white border border-ink/5 p-5 shadow-sm">
        {/* [수정 2-3] 고등학교 / 학생 전화번호 / 첫 코칭 시작일 순 */}
        {/* 학교·전화번호·코칭 시작일 한 줄 (관리자는 학부모 연락처까지 네 칸) */}
        <div className={`grid ${isAdmin ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"} gap-4 text-sm`}>
          <Info label="학교" value={student.high_school} />
          <Info label="학생 전화번호" value={student.phone} />
          <Info label="코칭 시작일" value={student.coaching_start_date} />
          {isAdmin && <Info label="학부모 연락처" value={student.parent_phone} />}
        </div>
        </div>
      </section>

      {/* 기상·과제 제출·질문 시간 (학생 정보와 따로) */}
      <div data-sec="rules">
        <DailyRulesPanel studentId={id} initial={dailyRules} />
      </div>

      {/* 복습, 이 학생용 출제/기록 */}
      <section data-sec="review" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">복습 테스트</h2>
          <Link
            href={`/mentor/review/new?studentId=${id}`}
            className="btn-gradient rounded-xl px-4 py-2 text-sm font-semibold"
          >
            + 새 복습 출제
          </Link>
        </div>
        {/* 전체 학생 테스트와 같은 표 (출제일별, 상태 칩, 검색) */}
        {/* 전체 보기: 카드 8개 + 더 보기 / '복습 테스트' 카테고리: 전체 학생 테스트와 같은 표 */}
        <div data-rev-cards>
          {reviewSets.length === 0 ? (
            <p className="text-sm text-ink/45 py-5 text-center rounded-2xl bg-white border border-ink/5">
              아직 출제한 복습이 없습니다.
            </p>
          ) : (
            <>
              <ReviewGrid items={reviewSets.slice(0, REVIEW_VISIBLE)} />
              {reviewSets.length > REVIEW_VISIBLE && (
                <MoreToggle label={`이전 복습 ${reviewSets.length - REVIEW_VISIBLE}개 더 보기`}>
                  <ReviewGrid items={reviewSets.slice(REVIEW_VISIBLE)} />
                </MoreToggle>
              )}
            </>
          )}
        </div>
        <div data-rev-table>
        <ReviewList
          oneStudent
          pageSize={REVIEW_VISIBLE}
          rows={reviewSets.map((s) => ({
            id: s.id,
            title: s.title,
            subject: s.subject,
            created_at: s.created_at,
            status: s.status,
            studentName: student.name,
            scheduledSendAt: s.scheduledSendAt,
          }))}
        />
        </div>
      </section>

      {/* 컨설팅 폼, 학생 제출 링크 + 줌 컨설팅 prep */}
      <div data-sec="consult">
      {consultingReady && consultingToken ? (
        <ConsultingSection
          token={consultingToken}
          submissions={submissions}
          trashed={trashedSubmissions}
          current={consultingCurrent}
        />
      ) : (
        <section className="rounded-2xl bg-gradient-to-br from-sunset/10 to-rose/10 border border-sunset/30 p-5 text-sm text-ink/75">
          컨설팅 제출 기능은 DB 마이그레이션(<code className="text-xs">20260615_consulting.sql</code>) 적용 후 사용할 수 있습니다.
        </section>
      )}
      </div>

      <div data-sec="coaching">
      {!start ? (
        <div className="rounded-2xl bg-gradient-to-br from-sunset/10 to-rose/10 border border-sunset/30 p-6 text-sm text-ink/80">
          이 학생은 아직 코칭 시작일이 등록되지 않아 레포트를 작성할 수 없습니다.
          관리자에게 시작일 등록을 요청해주세요.
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">
              코칭 진행 <span className="text-ink/40">({currentWeek > 0 ? `${currentWeek}주차 진행 중` : "곧 시작"})</span>
            </h2>
            <NewCycleButton studentId={id} nextCycle={nextCycle} />
          </div>

          {autoPlan?.mismatch && (
            <div className="rounded-2xl bg-sunset/10 border border-sunset/30 px-5 py-4 text-sm text-ink/80">
              코칭 {autoPlan.mismatch.cycle}개월차를 자동으로 열지 않았습니다. {autoPlan.mismatch.cycle - 1}개월차 종료일(
              {autoPlan.mismatch.prevEnd})과 {autoPlan.mismatch.cycle}개월차 시작 예정일({autoPlan.mismatch.start})이 이어지지 않습니다.
              {" "}{autoPlan.mismatch.cycle - 1}개월차 종료일을 고치거나, 다음 사이클 시작을 누른 뒤 시작일을 수정해주세요.
            </div>
          )}

          {cycles.length === 0 && (
            <div className="rounded-2xl bg-gradient-to-br from-indigo/5 to-fuchsia/5 border border-indigo/15 p-8 text-center">
              <p className="text-ink/70 text-sm">아직 시작된 코칭이 없습니다.</p>
              <p className="text-ink/50 text-xs mt-1">
                코칭 1개월차부터 시작해주세요. (시작일 {start} 기준)
              </p>
              <div className="mt-5">
                <NewCycleButton studentId={id} nextCycle={1} primary />
              </div>
            </div>
          )}

          <CycleCards
            studentId={id}
            studentName={student.name}
            currentWeek={currentWeek}
            cycles={cycles.map<CycleInfo>((cyc) => {
              const cycleStart = resolveCycleStart(start, cyc, anchors);
              return {
                cycle: cyc,
                defaultStart: cycleStart,
                defaultEnd: addDays(cycleStart, 27),
                weekProgress: weekCountByCycle[cyc] || 0,
              };
            })}
            initialOverrides={overrides}
            today={todaySeoul()}
            monthlyDone={(monthlyRows || []).map((r) => r.cycle_number)}
          />
        </section>
      )}
      </div>
      </div>

      {hasSide && (
        <aside className="space-y-6 min-w-0" data-col="calendar routine books lectures checks requests">
          {calendarEvents && (
            <>
              {/* 전체 보기: 작은 달력 / '달력' 카테고리: 전체 학생 달력과 같은 큰 달력(오늘·다가오는 2주 포함) */}
              <div data-sec="calendar" data-cal-mini>
                <MiniCalendar studentId={id} events={calendarEvents} />
              </div>
              <div data-sec="calendar" data-cal-full>
                <CalendarView
                  students={[{ id, name: student.name, school: student.high_school ?? null }]}
                  initialEvents={calendarEvents}
                />
              </div>
            </>
          )}
          <div data-sec="routine">
            <RoutinePanel studentId={id} initial={routine} />
          </div>
          <div data-sec="books">
            <MaterialsPanel studentId={id} part="books" initial={materials.books} initialTrash={materials.bookTrash} />
          </div>
          <div data-sec="lectures">
            <MaterialsPanel studentId={id} part="lectures" initial={materials.lectures} />
          </div>
          <div data-sec="checks">
            <ChecksPanel studentId={id} initial={checks} />
          </div>
          <div data-sec="requests">
            <RequestsPanel studentId={id} initial={requests} />
          </div>
        </aside>
      )}
      </div>
    </div>
  );
}

/** 학생 화면에 처음부터 보이는 복습 개수 (최근 것부터), 나머지는 '더 보기'로 접는다 */
const REVIEW_VISIBLE = 8;


function Info({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <div className="text-[11px] text-ink/55 uppercase tracking-[0.12em] font-semibold">{label}</div>
      <div className="font-medium mt-1">{value || "-"}</div>
    </div>
  );
}

function ReviewGrid({
  items,
}: {
  items: { id: string; title: string; subject: string | null; status: ReviewStatus; scheduledSendAt?: string | null }[];
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {items.map((r) => (
        <Link
          key={r.id}
          href={`/mentor/review/${r.id}?from=student`}
          className="rounded-2xl bg-white border border-ink/5 p-4 hover:shadow-lg hover:shadow-indigo/10 transition"
        >
          <div className="text-sm font-medium text-ink line-clamp-1">{r.title}</div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px]">
            <ReviewStatusBadge status={r.status} scheduledAt={r.scheduledSendAt} />
            {r.subject && <span className="bg-ink/5 text-ink/60 rounded-full px-2.5 py-1">{r.subject}</span>}
          </div>
        </Link>
      ))}
    </div>
  );
}
