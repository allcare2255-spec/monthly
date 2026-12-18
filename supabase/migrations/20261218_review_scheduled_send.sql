-- 2026-12-18 복습 테스트 '발송 대기 중' (카톡 예약 메시지로 보낼 때)
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 RUN 하세요.
-- 관리자가 테스트 상세 화면에서 발송 예약 시각을 넣으면, 그 시각 전까지는 '발송 대기 중'
-- (태그: 12/20(일) 발송 예정), 시각이 지나면 자동으로 '문제 풀이 중'이 되고 리마인드 24시간도 그때부터 센다.

alter table review_sets
  add column if not exists scheduled_send_at timestamptz;
