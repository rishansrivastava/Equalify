-- Equalify Phase 5 Migration 0005: Groups & Helper RLS Hardening
-- Ensures groups UPDATE/DELETE evaluate created_by directly on the row without
-- self-table subquery ambiguity, and locks down helper function EXECUTE grants
-- strictly to authenticated callers.

DROP POLICY IF EXISTS "groups_update_owner" ON public.groups;
CREATE POLICY "groups_update_owner" ON public.groups
  FOR UPDATE
  USING (auth.uid() = created_by OR public.is_group_owner(id))
  WITH CHECK (auth.uid() = created_by OR public.is_group_owner(id));

DROP POLICY IF EXISTS "groups_delete_owner" ON public.groups;
CREATE POLICY "groups_delete_owner" ON public.groups
  FOR DELETE
  USING (auth.uid() = created_by OR public.is_group_owner(id));

REVOKE ALL ON FUNCTION public.is_group_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_group_owner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_access_expense(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_modify_expense(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_expense_participant(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.can_access_expense(uuid),
  public.can_modify_expense(uuid),
  public.is_expense_participant(uuid)
TO authenticated;
