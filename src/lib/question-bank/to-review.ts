import type { ReviewQuestion } from "@/types";
import type { BankQuestion } from "./units";

const OX_Q = "다음 설명이 옳으면 O, 옳지 않으면 X를 고르시오.";
const PICK_Q = "( ) 안에서 알맞은 말을 고르시오.";
const BLANK_Q = "빈칸에 알맞은 말을 쓰시오.";

/** "답 (설명)" → ["답", "설명"] (맨 뒤 괄호 하나만 설명으로 본다) */
function splitTail(s: string): [string, string] {
  const m = s.match(/^(.*?)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/);
  return m && m[1] ? [m[1].trim(), m[2].trim()] : [s.trim(), ""];
}

/** 본문에서 맨 뒤 보기 묶음 "( 가 / 나 )" 의 위치와 보기들. 바깥 괄호 기준으로 " / " 를 나눈다. */
function lastChoiceGroup(body: string): { start: number; end: number; options: string[] } | null {
  const stack: number[] = [];
  let found: { start: number; end: number; options: string[] } | null = null;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "(") stack.push(i);
    else if (body[i] === ")" && stack.length) {
      const open = stack.pop()!;
      const inner = body.slice(open + 1, i);
      // 안쪽 괄호를 지운 뒤에도 " / " 가 있어야 보기 묶음
      const flat = inner.replace(/\([^()]*\)/g, (m) => "_".repeat(m.length));
      if (!/\s\/\s/.test(flat)) continue;
      const opts: string[] = [];
      let from = 0;
      for (const m of flat.matchAll(/\s+\/\s+/g)) {
        opts.push(inner.slice(from, m.index).trim());
        from = m.index! + m[0].length;
      }
      opts.push(inner.slice(from).trim());
      found = { start: open, end: i + 1, options: opts.filter(Boolean) };
    }
  }
  return found;
}

/**
 * 문제 은행 문항을 복습 테스트 문항(cloze)으로 바꾼다.
 * - OX: 본문 아래 O/X 고르기
 * - 선택: 본문의 ( 가 / 나 / 다 ) 자리를 고르기 칸으로
 * - 빈칸: (          ) 자리를 입력 칸으로. 해설의 "○○도 정답"은 정답으로 인정
 * 바꿀 수 없으면 null.
 */
export function bankToReview(q: BankQuestion, tag: string): ReviewQuestion | null {
  const base = { options: [], difficulty: "medium" as const, tag, bankCode: q.code };

  if (q.type === "OX") {
    const [ans, why] = splitTail(q.answer);
    const a = ans.charAt(0);
    if (a !== "O" && a !== "X") return null;
    return {
      ...base,
      type: "cloze",
      question: OX_Q,
      body: `${q.body}\n{{0}}`,
      parts: [{ kind: "pick", options: ["O", "X"], answer: a }],
      answer: a,
      acceptedAnswers: [],
      explanation: why,
    };
  }

  if (q.type === "선택") {
    // 맨 뒤의 ( 가 / 나 ) 묶음이 보기. 보기 안에 (가)-(나) 같은 괄호가 있어도 된다
    const g = lastChoiceGroup(q.body);
    if (!g) return null;
    const options = g.options;
    const answer = options
      .filter((o) => q.answer === o || q.answer.startsWith(o + " ") || q.answer.startsWith(o + "("))
      .sort((a, b) => b.length - a.length)[0];
    if (!answer) return null;
    const why = splitTail(q.answer.slice(answer.length).trim() ? q.answer : answer)[1];
    const body = q.body.slice(0, g.start) + "{{0}}" + q.body.slice(g.end);
    return {
      ...base,
      type: "cloze",
      question: PICK_Q,
      body,
      parts: [{ kind: "pick", options, answer }],
      answer,
      acceptedAnswers: [],
      explanation: q.answer.slice(answer.length).trim() ? why : "",
    };
  }

  // 빈칸
  const blank = q.body.match(/\(\s{3,}\)/);
  if (!blank || blank.index == null) return null;
  const [ans, tail] = splitTail(q.answer);
  // "(○○도 정답)", "(가·나도 정답)", "(쉼표 없이 써도 정답)" 은 정답으로 인정
  const noComma = /^쉼표 없이 써도 정답$/.test(tail);
  const extra = noComma ? null : tail.match(/^(.+?)도 정답$/);
  const answers = [ans, ...(extra ? extra[1].split("·").map((s) => s.trim()).filter(Boolean) : [])];
  // 숫자 답은 쉼표를 넣거나 빼도 정답
  for (const a of [...answers]) {
    if (/^\d{1,3}(,\d{3})+$/.test(a)) answers.push(a.replace(/,/g, ""));
    else if (/^\d{4,}$/.test(a)) answers.push(Number(a).toLocaleString("en-US"));
  }
  const uniq = [...new Set(answers)];
  return {
    ...base,
    type: "cloze",
    question: BLANK_Q,
    body: q.body.slice(0, blank.index) + "{{0}}" + q.body.slice(blank.index + blank[0].length),
    parts: [{ kind: "input", answers: uniq }],
    answer: ans,
    acceptedAnswers: [],
    explanation: extra || noComma ? "" : tail,
  };
}
