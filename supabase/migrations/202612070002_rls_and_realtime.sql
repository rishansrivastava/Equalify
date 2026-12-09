-- Equalify Phase 5 Migration 0002: Row Level Security, Auto-Profile Triggers,
-- Atomic Split Validation RPC, and Selective Realtime Publication

-- ---------------------------------------------------------------------------
-- Non-recursive SECURITY DEFINER membership / ownership helpers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.groups g
    WHERE g.id = p_group_id
      AND g.created_by = auth.uid()
      AND g.deleted_at IS NULL
  )
  OR EXISTS (
    SELECT 1 FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.group_id = p_group_id
      AND gm.user_id = auth.uid()
      AND g.deleted_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_group_owner(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.groups g
    WHERE g.id = p_group_id
      AND g.created_by = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id = auth.uid()
      AND gm.role IN ('owner', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_expense(p_expense_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = p_expense_id
      AND (
        e.created_by = auth.uid()
        OR e.paid_by_user_id = auth.uid()
        OR (e.group_id IS NOT NULL AND public.is_group_member(e.group_id))
        OR EXISTS (
          SELECT 1 FROM public.expense_splits es
          WHERE es.expense_id = e.id AND es.participant_user_id = auth.uid()
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_modify_expense(p_expense_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = p_expense_id
      AND (
        e.created_by = auth.uid()
        OR (e.group_id IS NOT NULL AND public.is_group_owner(e.group_id))
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Auto-bootstrap profile + preferences on first Google OAuth signup
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_handle text;
BEGIN
  v_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Equalify User'
  );
  v_handle := '@' || regexp_replace(lower(split_part(COALESCE(NEW.email, v_name), '@', 1)), '[^a-z0-9._]', '', 'g') || '.equalify';

  INSERT INTO public.profiles (id, email, full_name, handle, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    v_name,
    v_handle,
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Automatically register the creator as owner in group_members
CREATE OR REPLACE FUNCTION public.auto_add_group_creator()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.group_members (group_id, user_id, member_name, is_self, role, added_by)
  VALUES (NEW.id, NEW.created_by, 'You', true, 'owner', NEW.created_by)
  ON CONFLICT (group_id, member_name) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_groups_add_creator ON public.groups;
CREATE TRIGGER trg_groups_add_creator
  AFTER INSERT ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.auto_add_group_creator();

-- ---------------------------------------------------------------------------
-- Enable Row Level Security on all user tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 1. profiles policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- 2. user_preferences policies
DROP POLICY IF EXISTS "preferences_select_own" ON public.user_preferences;
CREATE POLICY "preferences_select_own" ON public.user_preferences
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "preferences_insert_own" ON public.user_preferences;
CREATE POLICY "preferences_insert_own" ON public.user_preferences
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "preferences_update_own" ON public.user_preferences;
CREATE POLICY "preferences_update_own" ON public.user_preferences
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "preferences_delete_own" ON public.user_preferences;
CREATE POLICY "preferences_delete_own" ON public.user_preferences
  FOR DELETE USING (auth.uid() = user_id);

-- 3. friendships policies (relevant users can read; only owner writes)
DROP POLICY IF EXISTS "friendships_select_involved" ON public.friendships;
CREATE POLICY "friendships_select_involved" ON public.friendships
  FOR SELECT USING (auth.uid() = owner_id OR auth.uid() = friend_user_id);

DROP POLICY IF EXISTS "friendships_insert_owner" ON public.friendships;
CREATE POLICY "friendships_insert_owner" ON public.friendships
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "friendships_update_owner" ON public.friendships;
CREATE POLICY "friendships_update_owner" ON public.friendships
  FOR UPDATE USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "friendships_delete_owner" ON public.friendships;
CREATE POLICY "friendships_delete_owner" ON public.friendships
  FOR DELETE USING (auth.uid() = owner_id);

-- 4. groups policies
DROP POLICY IF EXISTS "groups_select_member" ON public.groups;
CREATE POLICY "groups_select_member" ON public.groups
  FOR SELECT USING (auth.uid() = created_by OR public.is_group_member(id));

DROP POLICY IF EXISTS "groups_insert_creator" ON public.groups;
CREATE POLICY "groups_insert_creator" ON public.groups
  FOR INSERT WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "groups_update_owner" ON public.groups;
CREATE POLICY "groups_update_owner" ON public.groups
  FOR UPDATE USING (public.is_group_owner(id)) WITH CHECK (public.is_group_owner(id));

DROP POLICY IF EXISTS "groups_delete_owner" ON public.groups;
CREATE POLICY "groups_delete_owner" ON public.groups
  FOR DELETE USING (public.is_group_owner(id));

-- 5. group_members policies (users cannot grant themselves access to another user's group)
DROP POLICY IF EXISTS "group_members_select_member" ON public.group_members;
CREATE POLICY "group_members_select_member" ON public.group_members
  FOR SELECT USING (public.is_group_member(group_id));

DROP POLICY IF EXISTS "group_members_insert_owner" ON public.group_members;
CREATE POLICY "group_members_insert_owner" ON public.group_members
  FOR INSERT WITH CHECK (public.is_group_owner(group_id));

DROP POLICY IF EXISTS "group_members_update_owner" ON public.group_members;
CREATE POLICY "group_members_update_owner" ON public.group_members
  FOR UPDATE USING (public.is_group_owner(group_id)) WITH CHECK (public.is_group_owner(group_id));

DROP POLICY IF EXISTS "group_members_delete_owner" ON public.group_members;
CREATE POLICY "group_members_delete_owner" ON public.group_members
  FOR DELETE USING (public.is_group_owner(group_id));

-- 6. expenses policies
DROP POLICY IF EXISTS "expenses_select_authorized" ON public.expenses;
CREATE POLICY "expenses_select_authorized" ON public.expenses
  FOR SELECT USING (public.can_access_expense(id));

DROP POLICY IF EXISTS "expenses_insert_authorized" ON public.expenses;
CREATE POLICY "expenses_insert_authorized" ON public.expenses
  FOR INSERT WITH CHECK (
    auth.uid() = created_by
    AND (group_id IS NULL OR public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "expenses_update_authorized" ON public.expenses;
CREATE POLICY "expenses_update_authorized" ON public.expenses
  FOR UPDATE USING (public.can_modify_expense(id))
  WITH CHECK (
    public.can_modify_expense(id)
    AND (group_id IS NULL OR public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "expenses_delete_authorized" ON public.expenses;
CREATE POLICY "expenses_delete_authorized" ON public.expenses
  FOR DELETE USING (public.can_modify_expense(id));

-- 7. expense_splits policies
DROP POLICY IF EXISTS "expense_splits_select_authorized" ON public.expense_splits;
CREATE POLICY "expense_splits_select_authorized" ON public.expense_splits
  FOR SELECT USING (public.can_access_expense(expense_id));

DROP POLICY IF EXISTS "expense_splits_insert_authorized" ON public.expense_splits;
CREATE POLICY "expense_splits_insert_authorized" ON public.expense_splits
  FOR INSERT WITH CHECK (public.can_modify_expense(expense_id));

DROP POLICY IF EXISTS "expense_splits_update_authorized" ON public.expense_splits;
CREATE POLICY "expense_splits_update_authorized" ON public.expense_splits
  FOR UPDATE USING (public.can_modify_expense(expense_id))
  WITH CHECK (public.can_modify_expense(expense_id));

DROP POLICY IF EXISTS "expense_splits_delete_authorized" ON public.expense_splits;
CREATE POLICY "expense_splits_delete_authorized" ON public.expense_splits
  FOR DELETE USING (public.can_modify_expense(expense_id));

-- 8. settlements policies
DROP POLICY IF EXISTS "settlements_select_authorized" ON public.settlements;
CREATE POLICY "settlements_select_authorized" ON public.settlements
  FOR SELECT USING (
    auth.uid() = created_by
    OR auth.uid() = payer_user_id
    OR auth.uid() = payee_user_id
    OR (group_id IS NOT NULL AND public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "settlements_insert_authorized" ON public.settlements;
CREATE POLICY "settlements_insert_authorized" ON public.settlements
  FOR INSERT WITH CHECK (
    auth.uid() = created_by
    AND (group_id IS NULL OR public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "settlements_update_authorized" ON public.settlements;
CREATE POLICY "settlements_update_authorized" ON public.settlements
  FOR UPDATE USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by AND (group_id IS NULL OR public.is_group_member(group_id)));

DROP POLICY IF EXISTS "settlements_delete_authorized" ON public.settlements;
CREATE POLICY "settlements_delete_authorized" ON public.settlements
  FOR DELETE USING (auth.uid() = created_by);

-- 9. notifications policies (strictly private to recipient)
DROP POLICY IF EXISTS "notifications_select_recipient" ON public.notifications;
CREATE POLICY "notifications_select_recipient" ON public.notifications
  FOR SELECT USING (auth.uid() = recipient_user_id);

DROP POLICY IF EXISTS "notifications_insert_sender" ON public.notifications;
CREATE POLICY "notifications_insert_sender" ON public.notifications
  FOR INSERT WITH CHECK (auth.uid() = recipient_user_id OR auth.uid() = actor_user_id);

DROP POLICY IF EXISTS "notifications_update_recipient" ON public.notifications;
CREATE POLICY "notifications_update_recipient" ON public.notifications
  FOR UPDATE USING (auth.uid() = recipient_user_id) WITH CHECK (auth.uid() = recipient_user_id);

DROP POLICY IF EXISTS "notifications_delete_recipient" ON public.notifications;
CREATE POLICY "notifications_delete_recipient" ON public.notifications
  FOR DELETE USING (auth.uid() = recipient_user_id);

-- ---------------------------------------------------------------------------
-- Atomic RPC: Upsert expense + splits in one transaction with minor-unit parity validation
-- SECURITY INVOKER ensures caller's RLS policies apply cleanly.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_expense_with_splits(
  p_client_tx_id text,
  p_group_id uuid,
  p_group_name text,
  p_paid_by_name text,
  p_title text,
  p_category text,
  p_notes text,
  p_expense_date date,
  p_time_label text,
  p_split_mode text,
  p_currency text,
  p_total_minor_units bigint,
  p_my_share_minor bigint,
  p_others_owed_minor bigint,
  p_expected_version integer,
  p_splits jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_exp_id uuid;
  v_cur_version integer;
  v_sum_splits bigint := 0;
  v_item jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_total_minor_units IS NULL OR p_total_minor_units <= 0 THEN
    RAISE EXCEPTION 'Expense total_minor_units must be positive';
  END IF;

  IF jsonb_typeof(p_splits) <> 'array' OR jsonb_array_length(p_splits) = 0 THEN
    RAISE EXCEPTION 'At least one split participant is required';
  END IF;

  -- Enforce integer minor-unit split parity before insertion
  SELECT COALESCE(SUM((elem ->> 'computed_minor_units')::bigint), 0)
  INTO v_sum_splits
  FROM jsonb_array_elements(p_splits) AS elem
  WHERE COALESCE((elem ->> 'is_checked')::boolean, true) = true;

  IF v_sum_splits <> p_total_minor_units THEN
    RAISE EXCEPTION 'Split parity error: sum (%) != total (%)', v_sum_splits, p_total_minor_units;
  END IF;

  SELECT id, version
  INTO v_exp_id, v_cur_version
  FROM public.expenses
  WHERE created_by = v_uid AND client_tx_id = p_client_tx_id;

  IF v_exp_id IS NOT NULL THEN
    IF p_expected_version IS NOT NULL AND v_cur_version > p_expected_version THEN
      RETURN jsonb_build_object('status', 'conflict', 'expense_id', v_exp_id, 'server_version', v_cur_version);
    END IF;

    UPDATE public.expenses
    SET
      group_id = p_group_id,
      group_name = COALESCE(NULLIF(p_group_name, ''), 'No Group'),
      paid_by_name = COALESCE(NULLIF(p_paid_by_name, ''), 'You'),
      paid_by_user_id = CASE WHEN p_paid_by_name = 'You' THEN v_uid ELSE NULL END,
      title = p_title,
      category = COALESCE(p_category, '📦 Misc'),
      notes = COALESCE(p_notes, ''),
      expense_date = COALESCE(p_expense_date, CURRENT_DATE),
      time_label = COALESCE(p_time_label, ''),
      split_mode = p_split_mode,
      currency = COALESCE(p_currency, 'INR'),
      total_minor_units = p_total_minor_units,
      my_share_minor = COALESCE(p_my_share_minor, 0),
      others_owed_minor = COALESCE(p_others_owed_minor, 0),
      deleted_at = NULL
    WHERE id = v_exp_id
    RETURNING version INTO v_cur_version;
  ELSE
    INSERT INTO public.expenses (
      client_tx_id, group_id, group_name, created_by, paid_by_user_id, paid_by_name,
      title, category, notes, expense_date, time_label, split_mode, currency,
      total_minor_units, my_share_minor, others_owed_minor
    )
    VALUES (
      p_client_tx_id, p_group_id, COALESCE(NULLIF(p_group_name, ''), 'No Group'),
      v_uid, CASE WHEN p_paid_by_name = 'You' THEN v_uid ELSE NULL END,
      COALESCE(NULLIF(p_paid_by_name, ''), 'You'),
      p_title, COALESCE(p_category, '📦 Misc'), COALESCE(p_notes, ''),
      COALESCE(p_expense_date, CURRENT_DATE), COALESCE(p_time_label, ''),
      p_split_mode, COALESCE(p_currency, 'INR'),
      p_total_minor_units, COALESCE(p_my_share_minor, 0), COALESCE(p_others_owed_minor, 0)
    )
    RETURNING id, version INTO v_exp_id, v_cur_version;
  END IF;

  DELETE FROM public.expense_splits WHERE expense_id = v_exp_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_splits)
  LOOP
    INSERT INTO public.expense_splits (
      expense_id, participant_user_id, participant_name, is_checked, shares, computed_minor_units
    )
    VALUES (
      v_exp_id,
      CASE WHEN (v_item ->> 'participant_name') = 'You' THEN v_uid ELSE NULL END,
      v_item ->> 'participant_name',
      COALESCE((v_item ->> 'is_checked')::boolean, true),
      COALESCE((v_item ->> 'shares')::integer, 1),
      COALESCE((v_item ->> 'computed_minor_units')::bigint, 0)
    );
  END LOOP;

  RETURN jsonb_build_object('status', 'ok', 'expense_id', v_exp_id, 'server_version', v_cur_version);
END;
$$;

-- ---------------------------------------------------------------------------
-- Selective Supabase Realtime Publication
-- ---------------------------------------------------------------------------
ALTER TABLE public.groups REPLICA IDENTITY FULL;
ALTER TABLE public.group_members REPLICA IDENTITY FULL;
ALTER TABLE public.friendships REPLICA IDENTITY FULL;
ALTER TABLE public.expenses REPLICA IDENTITY FULL;
ALTER TABLE public.settlements REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.groups; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.group_members; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.friendships; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.expenses; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.settlements; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END;
$$;
