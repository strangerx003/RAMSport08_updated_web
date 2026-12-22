-- Query-supporting indexes for the columns used by the access-request hook,
-- admin request filtering and activity-log views.
create index if not exists access_requests_email_status_idx
  on public.access_requests (lower(email), status);

create index if not exists access_requests_status_created_at_idx
  on public.access_requests (status, created_at desc);

create index if not exists user_activity_logs_category_created_at_idx
  on public.user_activity_logs (category, created_at desc);

create index if not exists user_activity_logs_actor_account_id_idx
  on public.user_activity_logs (actor_account_id);
