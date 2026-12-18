-- 관리자 '예약 메시지 일정' 주간 화면: 날짜별 자유 메모
create table if not exists send_day_memos (
  day date primary key,
  body text not null default '',
  updated_at timestamptz not null default now()
);
alter table send_day_memos enable row level security;
