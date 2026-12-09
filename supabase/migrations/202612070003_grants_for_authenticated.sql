-- Equalify Phase 5 Migration 0003: PostgreSQL Role Privileges (with RLS unchanged)
-- Grants schema usage and table/RPC execution privileges to the authenticated role
-- without weakening or disabling Row Level Security policies.

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.user_preferences,
  public.friendships,
  public.groups,
  public.group_members,
  public.expenses,
  public.expense_splits,
  public.settlements,
  public.notifications
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.can_access_expense(uuid),
  public.can_modify_expense(uuid),
  public.upsert_expense_with_splits(
    text, uuid, text, text, text, text, text, date, text,
    text, text, bigint, bigint, bigint, integer, jsonb
  )
TO authenticated;
