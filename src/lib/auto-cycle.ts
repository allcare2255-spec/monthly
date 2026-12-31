import { addDays, daysBetween, mondayOf, resolveCycleStart, type CycleAnchor } from "@/lib/dates";
import type { DayData } from "@/types";
import type { getServiceClient } from "@/lib/supabase";

export function emptyDayData(dates: string[]): DayData[] {
  return dates.map((d) => ({
    date: d,
    wake_up_time: null,
    study_minutes: null,
    memo: null,
    status: "unset",
  }));
}

/** 사이클 시작 전주 금요일. 주말 컨설팅 전에 다음 사이클이 열려 있어야 한다. */
export function autoOpenDate(cycleStart: string): string {
  return addDays(mondayOf(cycleStart), -3);
}

export type CycleToOpen = { cycle: number; start: string };

/**
 * 오늘 기준으로 자동으로 열 월차를 고른다 (없으면 빈 배열).
 * 시작일은 "다음 사이클 시작" 버튼과 같은 기준(직전 월차 시작일 + 28일, 직접 정한 시작일 우선)이다.
 * 1개월차는 자동으로 열지 않는다.
 */
export function planAutoCycles(
  coachingStart: string,
  lastCycle: number,
  anchors: CycleAnchor[],
  today: string,
): CycleToOpen[] {
  const open: CycleToOpen[] = [];
  if (lastCycle < 1) return open;
  for (let cycle = lastCycle + 1; ; cycle++) {
    const start = resolveCycleStart(coachingStart, cycle, anchors);
    if (daysBetween(autoOpenDate(start), today) < 0) return open;
    open.push({ cycle, start });
  }
}

/** 월차를 연다. "다음 사이클 시작" 버튼과 똑같이 1주차 빈 레포트를 만든다. 실제로 열린 월차만 돌려준다. */
export async function openCycles(
  supabase: ReturnType<typeof getServiceClient>,
  studentId: string,
  open: CycleToOpen[],
): Promise<number[]> {
  if (!open.length) return [];
  const { error } = await supabase.from("coaching_weekly_reports").upsert(
    open.map(({ cycle, start }) => ({
      student_id: studentId,
      cycle_number: cycle,
      week_number: 1,
      start_date: start,
      end_date: addDays(start, 6),
      day_data: emptyDayData(Array.from({ length: 7 }, (_, i) => addDays(start, i))),
    })),
    // 두 사람이 동시에 화면을 열어도 한 번만 만들어진다
    { onConflict: "student_id,cycle_number,week_number", ignoreDuplicates: true },
  );
  if (error) {
    console.error("다음 사이클 자동 시작 실패", studentId, error.message);
    return [];
  }
  return open.map((o) => o.cycle);
}
