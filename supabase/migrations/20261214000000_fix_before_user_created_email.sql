-- Supabase Auth hook payloads provide the identity under user.email.
-- Keep the top-level fallback for older/manual invocations.
create or replace function public.before_user_created(input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare applicant_email text := lower(coalesce(input->'user'->>'email', input->>'email', ''));
begin
  if not exists (
    select 1
    from public.access_requests
    where lower(email) = applicant_email
      and status = 'approved'
  ) then
    raise exception 'Access request is still under review';
  end if;
  return input;
end;
$$;
