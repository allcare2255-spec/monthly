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

export type AutoCyclePlan = {
  /** 지금 열어야 할 월차 (없으면 빈 배열) */
  open: { cycle: number; start: string }[];
  /** 종료일과 다음 시작일이 이어지지 않아 열지 않은 월차. 화면에 날짜 확인 안내를 띄운다. */
  mismatch: { cycle: number; prevEnd: string; start: string } | null;
};

/**
 * 오늘 기준으로 자동으로 열 월차를 고른다.
 * 종료일만 손으로 고친 월차는 다음 시작일(시작일 + 28일)과 어긋나므로 열지 않고 알린다.
 * 다음 월차 시작일을 직접 정해 둔 경우(재시작 포함)는 의도한 공백이므로 그대로 연다.
 * 1개월차는 자동으로 열지 않는다.
 */
export function planAutoCycles(
  coachingStart: string,
  lastCycle: number,
  anchors: CycleAnchor[],
  endOverrides: Record<number, string | null | undefined>,
  today: string,
): AutoCyclePlan {
  const open: AutoCyclePlan["open"] = [];
  if (lastCycle < 1) return { open, mismatch: null };
  for (let cycle = lastCycle + 1; ; cycle++) {
    const start = resolveCycleStart(coachingStart, cycle, anchors);
    const prevEnd = endOverrides[cycle - 1];
    const startIsSet = anchors.some((a) => a.cycle === cycle);
    if (prevEnd && !startIsSet && addDays(prevEnd, 1) !== start) {
      const expected = addDays(prevEnd, 1);
      const noticeFrom = autoOpenDate(expected < start ? expected : start);
      return {
        open,
        mismatch: daysBetween(noticeFrom, today) >= 0 ? { cycle, prevEnd, start } : null,
      };
    }
    if (daysBetween(autoOpenDate(start), today) < 0) return { open, mismatch: null };
    open.push({ cycle, start });
  }
}

/** 월차를 연다. "다음 사이클 시작" 버튼과 똑같이 1주차 빈 레포트를 만든다. 실제로 열린 월차만 돌려준다. */
export async function openCycles(
  supabase: ReturnType<typeof getServiceClient>,
  studentId: string,
  open: AutoCyclePlan["open"],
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
