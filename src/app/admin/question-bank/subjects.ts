/** 문제 은행 과목 (내용은 함께 구성 예정) */
export const BANK_SUBJECTS = [
  { slug: "science", name: "과학", emoji: "🔬", shadow: "hover:shadow-indigo/15", blob: "from-indigo/15 to-violet/20" },
  { slug: "social", name: "사회", emoji: "🌏", shadow: "hover:shadow-fuchsia/15", blob: "from-fuchsia/15 to-rose/20" },
  { slug: "history", name: "한국사", emoji: "📜", shadow: "hover:shadow-sunset/15", blob: "from-sunset/15 to-rose/15" },
  { slug: "test", name: "테스트", emoji: "🧪", shadow: "hover:shadow-violet/15", blob: "from-violet/15 to-indigo/15" },
] as const;

export type BankSubject = (typeof BANK_SUBJECTS)[number];

export function findBankSubject(slug: string): BankSubject | undefined {
  return BANK_SUBJECTS.find((s) => s.slug === slug);
}
