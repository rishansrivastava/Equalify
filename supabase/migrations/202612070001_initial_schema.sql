-- Equalify Phase 5 Migration 0001: Normalized PostgreSQL Schema
-- Preserves integer minor-unit arithmetic (paise / cents), multi-currency isolation,
-- largest-remainder split fidelity, idempotent client_tx_id keys, and soft deletes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Timestamp & version helpers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.bump_row_version()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.version IS NOT DISTINCT FROM OLD.version THEN
    NEW.version = OLD.version + 1;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text NOT NULL DEFAULT 'Equalify User',
  handle text NOT NULL DEFAULT '@user.equalify',
  upi_id text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  avatar_url text,
  avatar_bg text NOT NULL DEFAULT '#101C2C',
  avatar_fg text NOT NULL DEFAULT '#FFFFFF',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. user_preferences
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  default_currency text NOT NULL DEFAULT 'INR' CHECK (default_currency IN ('INR', 'USD', 'EUR', 'GBP', 'AED')),
  display_language text NOT NULL DEFAULT 'English (India)',
  biometric_lock boolean NOT NULL DEFAULT true,
  reminders_enabled boolean NOT NULL DEFAULT true,
  support_tickets jsonb NOT NULL DEFAULT '[]'::jsonb,
  migration_completed boolean NOT NULL DEFAULT false,
  migration_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. friendships
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  friend_name text NOT NULL CHECK (char_length(btrim(friend_name)) > 0),
  contact text NOT NULL DEFAULT '',
  color_bg text NOT NULL DEFAULT '#20B89A',
  color_fg text NOT NULL DEFAULT '#ffffff',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'archived')),
  external_key text,
  version integer NOT NULL DEFAULT 1,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_owner_name_active
  ON public.friendships (owner_id, lower(friend_name))
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_owner_ext_key
  ON public.friendships (owner_id, external_key);

CREATE INDEX IF NOT EXISTS idx_friendships_friend_user
  ON public.friendships (friend_user_id)
  WHERE friend_user_id IS NOT NULL AND deleted_at IS NULL;

CREATE TRIGGER trg_friendships_updated_at
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_friendships_bump_version
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.bump_row_version();

-- ---------------------------------------------------------------------------
-- 4. groups
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  description text NOT NULL DEFAULT '',
  type_key text NOT NULL DEFAULT 'trip' CHECK (type_key IN ('trip', 'home', 'dining', 'couple', 'activity', 'other')),
  external_key text,
  version integer NOT NULL DEFAULT 1,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_creator_ext_key
  ON public.groups (created_by, external_key);

CREATE INDEX IF NOT EXISTS idx_groups_created_by
  ON public.groups (created_by)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_groups_updated_at
  BEFORE UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_groups_bump_version
  BEFORE UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.bump_row_version();

-- ---------------------------------------------------------------------------
-- 5. group_members
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  member_name text NOT NULL CHECK (char_length(btrim(member_name)) > 0),
  is_self boolean NOT NULL DEFAULT false,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_group_members_unique_name
  ON public.group_members (group_id, member_name);

CREATE INDEX IF NOT EXISTS idx_group_members_user_id
  ON public.group_members (user_id)
  WHERE user_id IS NOT NULL;

CREATE TRIGGER trg_group_members_updated_at
  BEFORE UPDATE ON public.group_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. expenses
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_tx_id text NOT NULL CHECK (char_length(btrim(client_tx_id)) > 0),
  group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  group_name text NOT NULL DEFAULT 'No Group',
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  paid_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  paid_by_name text NOT NULL DEFAULT 'You',
  title text NOT NULL CHECK (char_length(btrim(title)) > 0),
  category text NOT NULL DEFAULT '📦 Misc',
  notes text NOT NULL DEFAULT '',
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  time_label text NOT NULL DEFAULT '',
  split_mode text NOT NULL CHECK (split_mode IN ('equally', 'unequally', 'shares')),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD', 'EUR', 'GBP', 'AED')),
  total_minor_units bigint NOT NULL CHECK (total_minor_units > 0),
  fx_rate numeric(18, 8) CHECK (fx_rate IS NULL OR fx_rate > 0),
  converted_currency text CHECK (converted_currency IS NULL OR converted_currency IN ('INR', 'USD', 'EUR', 'GBP', 'AED')),
  converted_minor_units bigint CHECK (converted_minor_units IS NULL OR converted_minor_units >= 0),
  my_share_minor bigint NOT NULL DEFAULT 0 CHECK (my_share_minor >= 0),
  others_owed_minor bigint NOT NULL DEFAULT 0 CHECK (others_owed_minor >= 0),
  version integer NOT NULL DEFAULT 1,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_creator_client_tx
  ON public.expenses (created_by, client_tx_id);

CREATE INDEX IF NOT EXISTS idx_expenses_group_date
  ON public.expenses (group_id, expense_date DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_expenses_created_by_date
  ON public.expenses (created_by, expense_date DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_expenses_bump_version
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.bump_row_version();

-- ---------------------------------------------------------------------------
-- 7. expense_splits
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expense_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  participant_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  participant_name text NOT NULL CHECK (char_length(btrim(participant_name)) > 0),
  is_checked boolean NOT NULL DEFAULT true,
  shares integer NOT NULL DEFAULT 1 CHECK (shares >= 0),
  computed_minor_units bigint NOT NULL CHECK (computed_minor_units >= 0),
  converted_minor_units bigint CHECK (converted_minor_units IS NULL OR converted_minor_units >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (expense_id, participant_name)
);

CREATE INDEX IF NOT EXISTS idx_expense_splits_expense_id
  ON public.expense_splits (expense_id);

CREATE INDEX IF NOT EXISTS idx_expense_splits_participant_user
  ON public.expense_splits (participant_user_id)
  WHERE participant_user_id IS NOT NULL;

CREATE TRIGGER trg_expense_splits_updated_at
  BEFORE UPDATE ON public.expense_splits
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 8. settlements
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_tx_id text NOT NULL CHECK (char_length(btrim(client_tx_id)) > 0),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  payee_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  friend_name text NOT NULL CHECK (char_length(btrim(friend_name)) > 0),
  direction text NOT NULL CHECK (direction IN ('i_paid', 'they_paid')),
  method text NOT NULL DEFAULT 'upi',
  method_label text NOT NULL DEFAULT 'UPI',
  currency text NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD', 'EUR', 'GBP', 'AED')),
  amount_minor_units bigint NOT NULL CHECK (amount_minor_units > 0),
  fx_rate numeric(18, 8) CHECK (fx_rate IS NULL OR fx_rate > 0),
  converted_currency text CHECK (converted_currency IS NULL OR converted_currency IN ('INR', 'USD', 'EUR', 'GBP', 'AED')),
  converted_minor_units bigint CHECK (converted_minor_units IS NULL OR converted_minor_units >= 0),
  group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  group_name text,
  settlement_date date NOT NULL DEFAULT CURRENT_DATE,
  time_label text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_settlements_creator_client_tx
  ON public.settlements (created_by, client_tx_id);

CREATE INDEX IF NOT EXISTS idx_settlements_created_by_date
  ON public.settlements (created_by, settlement_date DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_settlements_updated_at
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_settlements_bump_version
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.bump_row_version();

-- ---------------------------------------------------------------------------
-- 9. notifications
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_notif_id text,
  recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  category text NOT NULL DEFAULT 'reminders',
  title text NOT NULL,
  body text NOT NULL,
  action_type text,
  action_target text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_recipient_client_id
  ON public.notifications (recipient_user_id, client_notif_id);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON public.notifications (recipient_user_id, is_read, created_at DESC);

CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
