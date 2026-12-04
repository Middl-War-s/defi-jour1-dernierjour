-- M8: data retention chosen per departure, reminders before final closure, manual
-- anonymisation by an administrator. Additive: applying this file changes no existing row.
-- Nothing is ever erased automatically.

alter table app_settings add column retention_standard_months int not null default 12 check (retention_standard_months between 1 and 120);
alter table app_settings add column retention_long_months int not null default 60 check (retention_long_months between 1 and 600);
alter table offboardings add column retention_class text check (retention_class in ('standard', 'long')); -- null means standard
alter table offboardings add column retention_reason text;
alter table offboardings add column retention_until date;
alter table offboardings add column late_warned_at timestamptz;
alter table offboardings add column anonymized_at timestamptz;
alter table employees add column anonymized_at timestamptz;

-- Last day the personal data of a closed file may be kept.
create function retention_deadline(c offboardings) returns date
language sql stable security definer set search_path = public as $$
  select case when c.account_closed_at is not null then
    (c.account_closed_at::date + make_interval(months => case when c.retention_class = 'long' then s.retention_long_months else s.retention_standard_months end))::date
  end
  from app_settings s where s.id = 1
$$;

create function offboardings_retention() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.account_closed_at is not null
     and (old.account_closed_at is null or new.retention_class is distinct from old.retention_class) then
    new.retention_until := retention_deadline(new);
  end if;
  return new;
end $$;
create trigger trg_offboardings_retention before update on offboardings
for each row execute function offboardings_retention();

create function check_retention(p_class text, p_reason text) returns void
language plpgsql immutable as $$
begin
  if coalesce(p_class, '') not in ('standard', 'long') then raise exception 'Choose the data retention period.'; end if;
  if p_class = 'long' and trim(coalesce(p_reason, '')) = '' then raise exception 'Give a reason for the long retention period.'; end if;
  if length(coalesce(p_reason, '')) > 500 then raise exception 'The reason is too long.'; end if;
end $$;

create function apply_retention(p_case uuid, p_class text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_emp uuid; v_vars jsonb;
begin
  update offboardings set retention_class = p_class,
    retention_reason = case when p_class = 'long' then trim(p_reason) end
  where id = p_case returning employee_id into v_emp;
  v_vars := jsonb_build_object('name', employee_name(v_emp), 'period_lc', case p_class when 'long' then 'Long retention' else 'Standard retention' end);
  perform audit(v_emp, 'set {period_lc} for', '{name}', 'offboarding', '/offboarding/' || p_case, v_vars);
end $$;

-- Declaration and retention choice in one transaction.
create function declare_departure(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_case uuid; v_class text := coalesce(p->>'retentionClass', 'standard'); v_reason text := p->>'retentionReason';
begin
  perform require_role('rh', 'admin');
  perform check_retention(v_class, v_reason);
  v_case := create_departure(p);
  perform apply_retention(v_case, v_class, v_reason);
  return v_case;
end $$;
revoke execute on function create_departure(jsonb) from public, anon, authenticated;

create function set_retention(p_case uuid, p_class text, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype;
begin
  perform require_role('rh', 'admin');
  perform check_retention(p_class, p_reason);
  select * into c from offboardings where id = p_case for update;
  if not found or c.flow_version is null then raise exception 'Offboarding file not found.'; end if;
  if c.anonymized_at is not null then raise exception 'This file has already been anonymised.'; end if;
  perform apply_retention(p_case, p_class, p_reason);
end $$;

-- ---------------------------------------------------------------- reminders
create or replace function send_closure_reminder(p_case uuid, p_system boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype; v_vars jsonb;
begin
  select * into c from offboardings where id = p_case;
  update offboardings set reminders_sent_at = now(), step = greatest(step, 4), status = 'fermeture_en_attente' where id = p_case;
  v_vars := jsonb_build_object('name', employee_name(c.employee_id), 'date', c.mail_closure_date);
  perform push_notification('{rh,it,manager}', c.manager_id, 'account', 'warning', 'Email account closure reminder',
    '{name}’s mailbox is planned for closure on {date}.', v_vars, '/offboarding/' || p_case);
  perform audit(c.employee_id, 'sent closure reminders for', '{name}', 'offboarding', '/offboarding/' || p_case, v_vars, p_system);
end $$;

-- Reminders, late files, overdue tasks and retention deadlines. Never closes or erases anything.
create or replace function run_automations() returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record; t record; v_today date := app_today(); v_lead int; n_rem int := 0; n_late int := 0; n_over int := 0; n_ret int := 0;
begin
  select reminder_lead_days into v_lead from app_settings where id = 1;
  for c in select id from offboardings
           where flow_version = 2 and completed_at is null and step = 3 and reminders_sent_at is null
             and mail_closure_date - v_lead <= v_today
           for update skip locked loop
    perform send_closure_reminder(c.id, true);
    n_rem := n_rem + 1;
  end loop;
  -- the closure date approaches but earlier steps are not done
  for c in select id, employee_id, manager_id, mail_closure_date from offboardings
           where flow_version = 2 and completed_at is null and step < 3 and late_warned_at is null
             and mail_closure_date - v_lead <= v_today
           for update skip locked loop
    update offboardings set late_warned_at = now() where id = c.id;
    perform push_notification('{rh,it,manager}', c.manager_id, 'offboarding', 'danger', 'Departure behind schedule',
      'The closure of {name} is planned on {date} and earlier steps are still open.',
      jsonb_build_object('name', employee_name(c.employee_id), 'date', c.mail_closure_date), '/offboarding/' || c.id);
    n_late := n_late + 1;
  end loop;
  for t in select k.*, e.manager_id from tasks k join employees e on e.id = k.employee_id
           where k.priority is not null and k.status not in ('fait', 'rejected', 'pending_approval') and k.due_date < v_today
             and not exists (select 1 from onboardings o where o.id = k.onboarding_id and o.paused_at is not null)
             and not exists (select 1 from notifications n where n.data->>'key' = 'ovd_' || k.id) loop
    perform push_notification(array[t.assigned_role], t.manager_id, 'task', 'danger', 'Overdue task', '{task} — {name} is overdue.',
      jsonb_build_object('task', t.title, 'name', employee_name(t.employee_id)),
      case when t.onboarding_id is not null then '/onboarding/' || t.onboarding_id
           when t.offboarding_id is not null then '/offboarding/' || t.offboarding_id else '/tasks?view=overdue' end,
      'ovd_' || t.id);
    n_over := n_over + 1;
  end loop;
  for c in select o.id, o.employee_id, coalesce(o.retention_until, retention_deadline(o)) as until from offboardings o
           where o.flow_version = 2 and o.anonymized_at is null and o.account_closed_at is not null
             and coalesce(o.retention_until, retention_deadline(o)) <= v_today
             and not exists (select 1 from notifications n where n.data->>'key' = 'ret_' || o.id) loop
    -- no role listed: administrators only
    perform push_notification('{}', null, 'offboarding', 'warning', 'Retention period ended',
      'The data of {name} should be anonymised since {date}.',
      jsonb_build_object('name', employee_name(c.employee_id), 'date', c.until), '/offboarding/' || c.id, 'ret_' || c.id);
    n_ret := n_ret + 1;
  end loop;
  return jsonb_build_object('reminders', n_rem, 'late', n_late, 'overdue', n_over, 'retention', n_ret);
end $$;

-- ---------------------------------------------------------------- anonymisation
create function scrub_vars(p jsonb, p_old text, p_new text) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(key, case
    when key = 'note' then to_jsonb(''::text)
    when jsonb_typeof(value) = 'string' then to_jsonb(replace(value #>> '{}', p_old, p_new))
    else value end), '{}')
  from jsonb_each(coalesce(p, '{}'))
$$;

-- Irreversible. The confirmation is the full name of the person, to protect against a wrong file.
-- Returns the storage path of the photo so the caller can delete the file itself.
create function anonymize_employee(p_case uuid, p_confirm text) returns text
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype; e employees%rowtype; v_old text; v_new text; v_links text[]; v_tasks uuid[]; v_requests uuid[];
begin
  perform require_role('admin');
  select * into c from offboardings where id = p_case for update;
  if not found or c.flow_version is null then raise exception 'Offboarding file not found.'; end if;
  if c.anonymized_at is not null then raise exception 'This file has already been anonymised.'; end if;
  if c.account_closed_at is null then raise exception 'Close the accounts first.'; end if;
  if coalesce(c.retention_until, retention_deadline(c)) > app_today() then raise exception 'The retention period has not ended yet.'; end if;
  select * into e from employees where id = c.employee_id for update;
  v_old := e.first_name || ' ' || e.last_name;
  if trim(coalesce(p_confirm, '')) <> v_old then raise exception 'Type the full name exactly to confirm.'; end if;
  v_new := 'Anonymisé #' || left(e.id::text, 8);

  v_tasks := array(select id from tasks where employee_id = e.id);
  v_requests := array(select id from equipment_requests where employee_id = e.id);
  v_links := array(select '/offboarding/' || id from offboardings where employee_id = e.id)
          || array(select '/onboarding/' || id from onboardings where employee_id = e.id)
          || array['/employees/' || e.id];

  update employees set first_name = 'Anonymisé', last_name = '#' || left(e.id::text, 8), personal_email = null, work_email = null,
    phone = null, location = null, job_title = null, photo_path = null, anonymized_at = now()
  where id = e.id;
  update offboardings set notes = '', retention_reason = null, anonymized_at = now() where employee_id = e.id;
  update onboardings set pause_reason = null, it_requirements = it_requirements - 'notes' where employee_id = e.id;
  update account_requests set note = null where onboarding_id in (select id from onboardings where employee_id = e.id);
  update task_comments set body = '—' where task_id = any(v_tasks);
  update task_events set vars = scrub_vars(vars, v_old, v_new) where task_id = any(v_tasks);
  update equipment_requests set justification = null where employee_id = e.id;
  update purchase_requests set justification = '—', decision_note = null where request_id = any(v_requests);
  update equipment_request_events set vars = scrub_vars(vars, v_old, v_new) where request_id = any(v_requests);
  update activity_logs set details = case when action = 'lifecycle'
      then jsonb_set(jsonb_set(details, '{vars}', scrub_vars(details->'vars', v_old, v_new)), '{target}', to_jsonb(replace(coalesce(details->>'target', ''), v_old, v_new)))
      else jsonb_strip_nulls(jsonb_build_object('task', details->'task', 'item', details->'item')) end
  where employee_id = e.id
     or employee_id in (select employee_id from offboardings where forwarding_to = e.id);
  update notifications set
      title = replace(title, v_old, v_new),
      body = case when data is null then replace(body, v_old, v_new)
                  else render_text(coalesce(data->>'body', ''), scrub_vars(data->'vars', v_old, v_new)) end,
      data = case when data is null then null else jsonb_set(data, '{vars}', scrub_vars(data->'vars', v_old, v_new)) end,
      email_status = case when email_status = 'a_envoyer' then 'non_requis' else email_status end,
      email_preview_url = null
  where link = any(v_links) or data->'vars'->>'name' = v_old;

  perform audit(e.id, 'anonymised the data of', '{name}', 'offboarding', '/offboarding/' || p_case, jsonb_build_object('name', v_new));
  return e.photo_path;
end $$;

-- ---------------------------------------------------------------- function privileges
do $$
declare f text;
begin
  foreach f in array array['retention_deadline(offboardings)', 'offboardings_retention()', 'check_retention(text, text)',
                           'apply_retention(uuid, text, text)', 'scrub_vars(jsonb, text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['declare_departure(jsonb)', 'set_retention(uuid, text, text)', 'anonymize_employee(uuid, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- An administrator may delete an employee photo (needed to anonymise).
do $$ begin
  if to_regclass('storage.objects') is null then return; end if;
  execute $p$ create policy employee_photos_delete on storage.objects for delete to authenticated
    using (bucket_id = 'employee-photos' and public.current_user_role() = 'admin') $p$;
end $$;
