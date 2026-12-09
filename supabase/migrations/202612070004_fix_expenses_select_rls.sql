-- Equalify Phase 5 Migration 0004: Fix expenses SELECT RLS for INSERT ... RETURNING
-- Replaces self-referential can_access_expense(id) in expenses_select_authorized
-- with direct NEW-row predicates plus a non-recursive SECURITY DEFINER split lookup.

CREATE OR REPLACE FUNCTION public.is_expense_participant(p_expense_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.expense_splits es
    WHERE es.expense_id = p_expense_id
      AND es.participant_user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_expense_participant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_expense_participant(uuid) TO authenticated;

DROP POLICY IF EXISTS "expenses_select_authorized" ON public.expenses;
CREATE POLICY "expenses_select_authorized" ON public.expenses
  FOR SELECT USING (
    auth.uid() = created_by
    OR auth.uid() = paid_by_user_id
    OR (group_id IS NOT NULL AND public.is_group_member(group_id))
    OR public.is_expense_participant(id)
  );
