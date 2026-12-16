create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  organisation text not null default '',
  email text not null,
  reason text not null check (char_length(reason) between 10 and 3000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by text
);

create unique index if not exists access_requests_email_key on public.access_requests (lower(email));

alter table public.access_requests enable row level security;

create policy "public can submit access requests"
  on public.access_requests for insert to anon, authenticated
  with check (status = 'pending');

create policy "service role manages access requests"
  on public.access_requests for all to service_role
  using (true) with check (true);

-- Configure this function as Supabase Auth's Before User Created Hook.
create or replace function public.before_user_created(input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare applicant_email text := lower(coalesce(input->'user'->>'email', input->>'email', ''));
begin
  if not exists (select 1 from public.access_requests where lower(email) = applicant_email and status = 'approved') then
    raise exception 'Access request is still under review';
  end if;
  return input;
end;
$$;

