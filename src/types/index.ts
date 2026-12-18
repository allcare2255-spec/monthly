export type Mentor = {
  id: string;
  name: string;
  mentor_code: string;
  unique_number: number | null;      // [수정 9] 관리자가 부여하는 고유 번호
  first_coaching_date: string | null; // [수정 9] 첫 코칭 시작일 (yyyy-mm-dd)
  created_at: string;
  is_test?: boolean | null;          // 테스트 멘토 (관리자 화면에서 별도 표)
};

export type Student = {
  id: string;
  name: string;
  age: number | null;
  grade: string | null;
  phone: string | null;
  parent_phone: string | null;
  high_school: string | null;
  mentor_id: string | null;
  coaching_start_date: string | null;
  coaching_ended: boolean;
  consulting_token: string | null;   // 학생 컨설팅 폼 공개 링크 토큰 (/c/[token])
  created_at: string;
  updated_at: string;
};

// ── 컨설팅 폼 제출 ───────────────────────────────────────────
export type ConsultingFormType = "weekly" | "monthly" | "pre";

/** 업로드된 이미지 1장 (file_paths JSON에 저장). */
export type ConsultingFile = {
  url: string;   // public URL
  path: string;  // storage object path
};

export type ConsultingSubmission = {
  id: string;
  student_id: string;
  week_number: number;
  form_type: ConsultingFormType;
  submitted_at: string;
  answers: Record<string, string>;            // { 장문 질문키: 답변 }
  file_paths: Record<string, ConsultingFile[]>; // { 이미지 질문키: [업로드들] }
  agreements: Record<string, boolean>;         // { 동의항목키: true }
  memo: string | null;
  deleted_at?: string | null;                  // 값이 있으면 휴지통에 있는 제출물
  deleted_by?: string | null;                  // 휴지통으로 보낸 사람 (멘토명 / "관리자")
};

/** 멘토가 컨설팅 중에 작성하는 메모 (학생 + 누적 주차 1건). */
export type ConsultingNote = {
  id: string;
  student_id: string;
  week_number: number;
  note: string;
  author_name: string | null;
  created_at: string;
  updated_at: string;
};

export type CoachingCycle = {
  id: string;
  student_id: string;
  cycle_number: number;
  start_date: string | null;
  end_date: string | null;
  memo: string | null;
  created_at: string;
  updated_at: string;
};

export type DayStatus = "submitted" | "incomplete" | "missed" | "paused" | "unset";

export type DayPhoto = {
  url: string;   // public URL
  path: string;  // storage object path (삭제용)
};

export type DayData = {
  date: string;                        // "2026-05-27"
  wake_up_time: string | null;         // "06:30"
  wake_cert_off?: boolean;             // 기상 인증 X (레거시, 미사용)
  study_minutes: number | null;        // 실제 순공 시간 (분)
  target_study_minutes?: number | null; // 목표 순공 시간 (분)
  memo: string | null;                 // 학생 셀프 피드백
  mentor_memo?: string | null;         // 멘토 피드백 요약
  student_question?: string | null;    // Q&A - 학생 질문
  mentor_answer?: string | null;       // Q&A - 멘토 답변
  status: DayStatus;
  photos?: DayPhoto[];                 // 일별 공부 인증 사진 (최대 4장/일)
};

export type WeeklyReport = {
  id: string;
  student_id: string;
  cycle_number: number;
  week_number: number;           // 1~4
  start_date: string;
  end_date: string;
  day_data: DayData[];           // 7개
  good_points: string | null;
  improvement_points: string | null;
  next_week_actions: string | null;
  created_at: string;
  updated_at: string;
};

export type MonthlyReport = {
  id: string;
  student_id: string;
  cycle_number: number;
  month_summary: string | null;
  next_month_direction: string | null;
  created_at: string;
  updated_at: string;
};

// [수정 3] 주간 계획표
export type PlanTask = { id: string; text: string; done: boolean };

export type PlanDay = {
  notes: string;
  tasks: PlanTask[];
};

export type WeekdayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type WeeklyPlanData = {
  weekly_goals: PlanTask[];
  main_test: string[];
  days: Record<WeekdayKey, PlanDay>;
  summary: { achievement: string; feedback: string };
};

export type WeeklyPlan = {
  id: string;
  student_id: string;
  cycle_number: number;
  week_number: number;
  plan_data: WeeklyPlanData;
  created_at: string;
  updated_at: string;
};

export type Session = {
  role: "admin" | "mentor";
  mentorId?: string;
  mentorName?: string;
};

// ── 복습(Review) 기능 ───────────────────────────────────────────
export type QuestionType = "multiple_choice" | "ox" | "short_answer" | "essay" | "cloze";

/**
 * 복합형(cloze) 문항의 한 칸.
 * - input: 직접 입력. answers 중 하나와 같으면 정답. prefix(첫 글자 힌트)는 붙여 써도/빼고 써도 정답.
 *          group 이 같은 칸끼리는 "순서 무관"으로 채점한다.
 * - pick : [ A / B ] 중 하나를 터치해서 고르기 (OX 포함).
 * - order: 단어 카드를 터치 순서대로 배열.
 */
export type ClozePart =
  | { kind: "input"; answers: string[]; prefix?: string; group?: string; math?: boolean }
  | { kind: "pick"; options: string[]; answer: string }
  | { kind: "order"; tokens: string[]; answer: string; answers?: string[] };

/** 학생에게 내려보내는 칸, 정답 제거. */
export type PublicClozePart =
  | { kind: "input"; prefix?: string; size: "s" | "m" | "l" }
  | { kind: "pick"; options: string[] }
  | { kind: "order"; tokens: string[] };

export interface ReviewQuestion {
  type: QuestionType;
  question: string;
  /** 객관식 보기. OX는 ["O","X"], 단답/서술형은 빈 배열. */
  options: string[];
  /** 정답. 객관식=정답 보기 텍스트, OX="O"/"X", 단답=대표 정답, 서술형=모범답안. */
  answer: string;
  /** 단답형에서 정답으로 인정할 다른 표현들. */
  acceptedAnswers: string[];
  /** 해설 (오답 시 학생에게 보여줌). */
  explanation: string;
  difficulty: "easy" | "medium" | "hard";
  /** 멘토 비공개 메모 (문제별). 학생에게 노출 금지. */
  mentorNote?: string;
  /** 문제 은행에서 낸 문항의 문제 코드 (출제 기록·문제별 정답률 집계용). */
  bankCode?: string;
  // ── cloze 전용 ──
  /** 소단원 등 작은 꼬리표 (예: "받침의 발음"). */
  tag?: string;
  /** 우리말 해석·자료 설명 등 회색 안내문. */
  context?: string;
  /** 표 자료 (첫 행 = 머리글). */
  table?: string[][];
  /** 본문. {{0}}, {{1}} … 자리에 parts[n] 칸이 들어간다. **굵게**, __밑줄__ 지원. */
  body?: string;
  parts?: ClozePart[];
}

export interface ReviewQuiz {
  title: string;
  questions: ReviewQuestion[];
  /** 멘토 비공개 메모 (테스트 전체). 학생에게 노출 금지. */
  mentorNote?: string;
  /** 학생에게 보이는 테스트 맨 위 안내문 (예: 교재 지문을 보고 풀라는 문구) */
  notice?: string | null;
}

/** 저장된 복습 세트(DB review_sets). */
export interface ReviewSet extends ReviewQuiz {
  id: string;
  code: string;
  mentorId?: string | null;
  studentId?: string | null;
  subject?: string | null;
  /** 관리자가 넣은 발송 예약 시각 (카톡 예약 메시지). 이 시각 전까지 '발송 대기 중' */
  scheduledSendAt?: string | null;
  createdAt: string;
}

/** 학생에게 내려보내는, 정답이 제거된 문제. */
export interface PublicReviewQuestion {
  type: QuestionType;
  question: string;
  options: string[];
  difficulty: ReviewQuestion["difficulty"];
  tag?: string;
  context?: string;
  table?: string[][];
  body?: string;
  parts?: PublicClozePart[];
}

export interface PublicReviewQuiz {
  code: string;
  title: string;
  subject?: string | null;
  /** 연결된 학생 이름 (이름 칸 미리 채우기용). */
  studentName?: string | null;
  /** 테스트 맨 위 안내문 */
  notice?: string | null;
  questions: PublicReviewQuestion[];
}

/** 학생 답안, cloze 는 칸별 문자열 배열. */
export type ReviewAnswer = string | string[];

/** 채점 결과 (문제별). */
export interface GradedItem {
  index: number;
  type: QuestionType;
  question: string;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  /** 서술형 등 부분점수 (0~1). */
  score: number;
  explanation: string;
  feedback: string;
  /** cloze: 본문을 한 줄로 (칸은 ①②…). */
  detail?: string;
  /** cloze: 칸별 채점. */
  parts?: { student: string; correct: string; ok: boolean }[];
}

export interface GradeResult {
  total: number;
  correct: number;
  scorePercent: number;
  items: GradedItem[];
}

/** 응시 기록(DB review_attempts) 요약, 멘토 조회용. */
export interface ReviewAttempt {
  id: string;
  review_set_id: string;
  student_id: string | null;
  student_name: string | null;
  subject: string | null;
  title: string | null;
  score_percent: number;
  total: number;
  correct: number;
  result: GradedItem[];
  completed_at: string;
  /** 첫 답 입력부터 제출까지 걸린 시간(초). 기록 전 응시는 null. */
  duration_sec?: number | null;
}
