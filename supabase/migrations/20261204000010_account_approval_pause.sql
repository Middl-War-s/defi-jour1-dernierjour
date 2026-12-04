-- M10: account creation approved by an administrator, manual pause of an onboarding,
-- no self-approval, live updates. Additive; existing rows are not modified.

-- ---------------------------------------------------------------- account requests
create table account_requests (
  id            uuid primary key default gen_random_uuid(),
  onboarding_id uuid not null references onboardings(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'refused')),
  requested_by  uuid references profiles(id) on delete set null,
  requested_at  timestamptz not null default now(),
  decided_by    uuid references profiles(id) on delete set null,
  decided_at    timestamptz,
  note          text
);
create index on account_requests (onboarding_id);
create unique index account_requests_one_pending on account_requests (onboarding_id) where status = 'pending';

alter table account_requests enable row level security;
create policy acr_read on account_requests for select to authenticated
  using (exists (select 1 from onboardings o where o.id = onboarding_id));
revoke insert, update, delete on account_requests from anon, authenticated;
grant select on account_requests to authenticated;
grant all on account_requests to service_role;

-- ---------------------------------------------------------------- pause
alter table onboardings add column paused_at timestamptz;
alter table onboardings add column paused_by uuid references profiles(id) on delete set null;
alter table onboardings add column pause_reason text;

create function locked_onboarding(p_case uuid) returns onboardings
language plpgsql security definer set search_path = public as $$
declare c onboardings%rowtype;
begin
  perform require_user();
  select * into c from onboardings where id = p_case for update;
  if not found or c.flow_version is null or not can_see_employee(c.employee_id) then raise exception 'Onboarding file not found.'; end if;
  if c.completed_at is not null then raise exception 'This onboarding file is already completed.'; end if;
  return c;
end $$;

create function pause_onboarding(p_case uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare c onboardings%rowtype; v_reason text := trim(coalesce(p_reason, '')); v_vars jsonb; v_manager uuid;
begin
  perform require_role('rh', 'admin');
  c := locked_onboarding(p_case);
  if c.paused_at is not null then raise exception 'This onboarding is already paused.'; end if;
  if v_reason = '' or length(v_reason) > 500 then raise exception 'Give a reason for the pause.'; end if;
  update onboardings set paused_at = now(), paused_by = auth.uid(), pause_reason = v_reason where id = p_case;
  select manager_id into v_manager from employees where id = c.employee_id;
  v_vars := jsonb_build_object('name', employee_name(c.employee_id), 'note', v_reason);
  perform audit(c.employee_id, 'paused the onboarding of', '{name}', 'onboarding', '/onboarding/' || p_case, v_vars);
  perform push_notification('{rh,it,manager}', v_manager, 'onboarding', 'warning', 'Onboarding paused',
    '{name} — “{note}”', v_vars, '/onboarding/' || p_case);
end $$;

create function resume_onboarding(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c onboardings%rowtype; v_vars jsonb; v_manager uuid;
begin
  perform require_role('rh', 'admin');
  c := locked_onboarding(p_case);
  if c.paused_at is null then raise exception 'This onboarding is not paused.'; end if;
  update onboardings set paused_at = null, paused_by = null, pause_reason = null where id = p_case;
  select manager_id into v_manager from employees where id = c.employee_id;
  v_vars := jsonb_build_object('name', employee_name(c.employee_id));
  perform audit(c.employee_id, 'resumed the onboarding of', '{name}', 'onboarding', '/onboarding/' || p_case, v_vars);
  perform push_notification('{rh,it,manager}', v_manager, 'onboarding', 'info', 'Onboarding resumed',
    'The onboarding of {name} continues.', v_vars, '/onboarding/' || p_case);
end $$;

-- A file completed by the workflow cannot stay paused.
create function onboardings_clear_pause() returns trigger
language plpgsql as $$
begin
  if new.completed_at is not null then
    new.paused_at := null; new.paused_by := null; new.pause_reason := null;
  end if;
  return new;
end $$;
create trigger trg_onboardings_clear_pause before update on onboardings
for each row execute function onboardings_clear_pause();

-- ---------------------------------------------------------------- tasks: pause and self-approval
alter table tasks add column submitted_by uuid references profiles(id) on delete set null;

-- A trigger covers every server function that changes a task. Workflow-driven tasks stay automatic.
create function tasks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is not distinct from old.status then return new; end if;
  if old.system_kind is null and old.onboarding_id is not null
     and exists (select 1 from onboardings where id = old.onboarding_id and paused_at is not null) then
    raise exception 'This onboarding is paused.';
  end if;
  if new.status = 'pending_approval' then new.submitted_by := auth.uid(); end if;
  if old.status = 'pending_approval' and new.status in ('fait', 'rejected') and old.submitted_by = auth.uid() then
    raise exception 'You cannot approve your own request.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_tasks_guard before update on tasks
for each row execute function tasks_guard();

-- ---------------------------------------------------------------- request and decision
create function request_account(p_case uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare c onboardings%rowtype; v_id uuid; v_vars jsonb;
begin
  perform require_role('it', 'admin');
  c := locked_onboarding(p_case);
  if c.paused_at is not null then raise exception 'This onboarding is paused.'; end if;
  if c.account_status is distinct from 'pending' then raise exception 'No account creation is pending for this file.'; end if;
  if exists (select 1 from account_requests where onboarding_id = p_case and status = 'pending') then
    raise exception 'A request is already waiting for approval.';
  end if;
  insert into account_requests (onboarding_id, requested_by) values (p_case, auth.uid()) returning id into v_id;
  v_vars := jsonb_build_object('name', employee_name(c.employee_id));
  perform audit(c.employee_id, 'requested account creation for', '{name}', 'account', '/onboarding/' || p_case, v_vars);
  -- no role listed: administrators only
  perform push_notification('{}', null, 'approval', 'warning', 'Account request awaiting approval',
    'The account of {name} needs an administrator’s approval.', v_vars, '/onboarding/' || p_case);
  return v_id;
end $$;

create function decide_account_request(p_request uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare r account_requests%rowtype; c onboardings%rowtype; v_note text := trim(coalesce(p_note, '')); v_vars jsonb; v_manager uuid;
begin
  perform require_role('admin');
  select * into r from account_requests where id = p_request for update;
  if not found then raise exception 'Account request not found.'; end if;
  if r.status <> 'pending' then raise exception 'This request has already been decided.'; end if;
  if p_approve is null then raise exception 'Choose approve or refuse.'; end if;
  -- refusing one's own request is allowed: it withdraws it, so a lone administrator is never stuck
  if p_approve and r.requested_by = auth.uid() then raise exception 'You cannot approve your own request.' using errcode = '42501'; end if;
  if not p_approve and v_note = '' then raise exception 'Please give a reason for the rejection.'; end if;
  if length(v_note) > 500 then raise exception 'The reason is too long.'; end if;
  c := locked_onboarding(r.onboarding_id);
  if c.paused_at is not null then raise exception 'This onboarding is paused.'; end if;
  update account_requests set status = case when p_approve then 'approved' else 'refused' end,
    decided_by = auth.uid(), decided_at = now(), note = nullif(v_note, '')
  where id = p_request;
  select manager_id into v_manager from employees where id = c.employee_id;
  v_vars := jsonb_build_object('name', employee_name(c.employee_id), 'note', v_note);
  if p_approve then
    perform create_accounts(r.onboarding_id); -- records the account, audits and notifies
  else
    perform audit(c.employee_id, 'refused the account request for', '{name}', 'account', '/onboarding/' || r.onboarding_id, v_vars);
    perform push_notification('{it,rh}', v_manager, 'approval', 'danger', 'Account request refused',
      '{name} — “{note}”', v_vars, '/onboarding/' || r.onboarding_id);
  end if;
end $$;

-- Accounts are now only recorded through an approved request.
revoke execute on function create_accounts(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- function privileges
do $$
declare f text;
begin
  foreach f in array array['locked_onboarding(uuid)', 'tasks_guard()', 'onboardings_clear_pause()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['pause_onboarding(uuid, text)', 'resume_onboarding(uuid)', 'request_account(uuid)',
                           'decide_account_request(uuid, boolean, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- live updates
do $$
declare t text;
begin
  foreach t in array array['onboardings', 'offboardings', 'tasks', 'account_requests', 'notifications'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then
      raise notice 'Realtime publication not updated for %: %', t, sqlerrm;
    end;
  end loop;
end $$;
