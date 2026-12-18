-- 2026-12-18 복습 테스트 링크 복사 기록 (복사할 때마다 한 줄씩 쌓임)
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 RUN 하세요.
-- review_sets.shared_at 은 '마지막으로 복사한 시각' 하나만 남으므로,
-- 언제 언제 보냈는지(리마인드 포함) 전부 보려고 따로 쌓는다.

create table if not exists review_share_log (
  id bigserial primary key,
  review_set_id uuid not null references review_sets(id) on delete cascade,
  shared_at timestamptz not null default now(),
  -- 누가 복사했는지: '관리자' 또는 멘토 이름
  shared_by text
);

create index if not exists review_share_log_set_idx
  on review_share_log (review_set_id, shared_at);

-- 서버(서비스 키)에서만 읽고 쓴다
alter table review_share_log enable row level security;

-- 지금까지 남아 있던 공유 시각(처음 복사 또는 마지막 복사 한 번)을 첫 기록으로 옮겨 둔다
insert into review_share_log (review_set_id, shared_at, shared_by)
select s.id, s.shared_at, '(이전 기록)'
from review_sets s
where s.shared_at is not null
  and not exists (select 1 from review_share_log l where l.review_set_id = s.id);

-- 류이준 '통합사회2_불평등 현상의 해결과 정의의 실현 (12/3)'(7PDP4C): 처음 복사 12/8 12:48 기록이
-- 12/18 리마인드 때 덮어써졌으므로 되살린다
insert into review_share_log (review_set_id, shared_at, shared_by)
select 'f6db24a9-b8e8-4274-954f-147c9ef269be', '2026-12-08T03:48:30.065Z', '(이전 기록)'
where exists (select 1 from review_sets where id = 'f6db24a9-b8e8-4274-954f-147c9ef269be')
  and not exists (
    select 1 from review_share_log
    where review_set_id = 'f6db24a9-b8e8-4274-954f-147c9ef269be' and shared_at = '2026-12-08T03:48:30.065Z'
  );
