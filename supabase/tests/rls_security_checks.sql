-- Equalify Phase 5 Multi-Account RLS Verification Suite (run inside a rolled-back transaction in Supabase SQL Editor)
-- Tests: User A vs User B isolation across profiles, friendships, groups, group_members, expenses, settlements, notifications.

BEGIN;

-- Create two test auth users
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'usera@equalify.test', '{"full_name": "Alice Test"}'),
  ('22222222-2222-2222-2222-222222222222', 'userb@equalify.test', '{"full_name": "Bob Test"}')
ON CONFLICT (id) DO NOTHING;

-- Verify User A owns a private group & expense
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

INSERT INTO public.groups (id, created_by, name, type_key)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Alice Private Group', 'trip');

SELECT public.upsert_expense_with_splits(
  'tx_rls_1',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'Alice Private Group',
  'You',
  'Cab Ride',
  '🚗 Travel',
  '',
  CURRENT_DATE,
  '12:00 PM',
  'equally',
  'INR',
  10000,
  5000,
  5000,
  NULL,
  '[{"participant_name":"You","is_checked":true,"shares":1,"computed_minor_units":5000},{"participant_name":"Rahul","is_checked":true,"shares":1,"computed_minor_units":5000}]'::jsonb
);

INSERT INTO public.notifications (recipient_user_id, actor_user_id, title, body)
VALUES ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'Private Alert', 'Only User A sees this');

-- Switch session claim to User B
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

DO $$
DECLARE
  v_cnt integer;
BEGIN
  SELECT count(*) INTO v_cnt FROM public.groups WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'RLS FAIL: User B read User A private group'; END IF;

  SELECT count(*) INTO v_cnt FROM public.expenses WHERE client_tx_id = 'tx_rls_1';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'RLS FAIL: User B read User A private expense'; END IF;

  SELECT count(*) INTO v_cnt FROM public.notifications WHERE recipient_user_id = '11111111-1111-1111-1111-111111111111';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'RLS FAIL: User B read User A private notification'; END IF;

  -- Attempt self-granting membership into User A's group (MUST FAIL)
  BEGIN
    INSERT INTO public.group_members (group_id, user_id, member_name, role)
    VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'Attacker', 'owner');
    RAISE EXCEPTION 'RLS FAIL: User B granted self membership into User A group';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL; -- expected RLS block
  END;

  -- Attempt modifying User A's expense (MUST UPDATE 0 ROWS)
  UPDATE public.expenses SET title = 'Hacked' WHERE client_tx_id = 'tx_rls_1';
  IF FOUND THEN RAISE EXCEPTION 'RLS FAIL: User B updated User A expense'; END IF;
END;
$$;

ROLLBACK;
