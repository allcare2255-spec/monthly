-- 2026-12-01 복습 테스트 맨 위 안내문
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 RUN 하세요.
-- 학생 화면 제목 바로 아래에 보이는 문구 (예: 교과서·문제집 지문을 보고 풀라는 안내). 비어 있으면 표시 안 함.

alter table review_sets
  add column if not exists notice text;
