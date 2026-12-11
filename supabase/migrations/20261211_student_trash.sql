-- 2026-12-11 학생 휴지통 (소프트 삭제) + 테스트 멘토/학생 구분
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 RUN 하세요.

-- 1) 학생 휴지통
-- 관리자가 학생을 삭제하면 행을 지우지 않고 deleted_at 을 찍어 휴지통으로 보낸다.
-- 학생 행이 남아 있으므로 주간/월간 레포트, 사이클, 컨설팅 기록도 그대로 보존된다.
-- 휴지통에서 '복구'하면 원래 자리로 돌아온다. 보관 기간은 무기한.
alter table coaching_students
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by text;

create index if not exists coaching_students_active_idx
  on coaching_students (mentor_id)
  where deleted_at is null;

-- 2) 테스트 표시: 관리자 화면에서 등록 멘토/학생과 별도 표로 보여준다.
alter table coaching_mentors
  add column if not exists is_test boolean not null default false;
alter table coaching_students
  add column if not exists is_test boolean not null default false;

-- 이름에 '테스트'가 들어간 기존 멘토(예: 김멘토(테스트용))는 테스트로 표시
update coaching_mentors set is_test = true where name like '%테스트%';
