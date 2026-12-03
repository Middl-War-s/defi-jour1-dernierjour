-- M5: offboarding workflow and scheduled automations.

drop trigger trg_offboardings_before_insert on offboardings;
drop trigger trg_offboardings_after_insert on offboardings;
drop policy off_insert on offboardings;
revoke execute on function transition_offboarding(uuid, offboarding_status, text) from authenticated;

create function locked_departure(p_id uuid) returns offboardings
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype;
begin
  perform require_user();
  select * into c from offboardings where id = p_id for update;
  if not found or c.flow_version is null or not can_see_employee(c.employee_id) then raise exception 'Offboarding file not found.'; end if;
  if c.completed_at is not null then raise exception 'This offboarding file is already completed.'; end if;
  return c;
end $$;

create function send_closure_reminder(p_case uuid, p_system boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype; v_vars jsonb;
begin
  select * into c from offboardings where id = p_case;
  update offboardings set reminders_sent_at = now(), step = greatest(step, 4), status = 'fermeture_en_attente' where id = p_case;
  v_vars := jsonb_build_object('name', employee_name(c.employee_id), 'date', c.mail_closure_date);
  perform push_notification('{it,manager}', c.manager_id, 'account', 'warning', 'Email account closure reminder',
    '{name}’s mailbox is planned for closure on {date}.', v_vars, '/offboarding/' || p_case);
  perform audit(c.employee_id, 'sent closure reminders for', '{name}', 'offboarding', '/offboarding/' || p_case, v_vars, p_system);
end $$;

-- Reminders and overdue tasks. Never closes an account.
create function run_automations() returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record; t record; v_today date := app_today(); v_lead int; n_rem int := 0; n_over int := 0;
begin
  select reminder_lead_days into v_lead from app_settings where id = 1;
  for c in select id from offboardings
           where flow_version = 2 and completed_at is null and step = 3 and reminders_sent_at is null
             and mail_closure_date - v_lead <= v_today
           for update skip locked loop
    perform send_closure_reminder(c.id, true);
    n_rem := n_rem + 1;
  end loop;
  for t in select k.*, e.manager_id from tasks k join employees e on e.id = k.employee_id
           where k.priority is not null and k.status not in ('fait', 'rejected', 'pending_approval') and k.due_date < v_today
             and not exists (select 1 from notifications n where n.data->>'key' = 'ovd_' || k.id) loop
    perform push_notification(array[t.assigned_role], t.manager_id, 'task', 'danger', 'Overdue task', '{task} — {name} is overdue.',
      jsonb_build_object('task', t.title, 'name', employee_name(t.employee_id)),
      case when t.onboarding_id is not null then '/onboarding/' || t.onboarding_id
           when t.offboarding_id is not null then '/offboarding/' || t.offboarding_id else '/tasks?view=overdue' end,
      'ovd_' || t.id);
    n_over := n_over + 1;
  end loop;
  return jsonb_build_object('reminders', n_rem, 'overdue', n_over);
end $$;

create function create_departure(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e employees%rowtype; v_case uuid; v_date date := (nullif(p->>'departureDate', ''))::date;
  v_hr uuid := (nullif(p->>'hrId', ''))::uuid; v_itp uuid := (nullif(p->>'itId', ''))::uuid; v_manager uuid := (nullif(p->>'managerId', ''))::uuid;
  v_ret int; v_returned boolean; v_task uuid; v_vars jsonb; r record;
begin
  perform require_role('rh', 'admin');
  select * into e from employees where id = (nullif(p->>'employeeId', ''))::uuid for update;
  if not found then raise exception 'Select the departing employee.'; end if;
  if exists (select 1 from offboardings where employee_id = e.id) then raise exception 'A departure file already exists for this employee.'; end if;
  if exists (select 1 from onboardings where employee_id = e.id and flow_version = 2 and completed_at is null and e.start_date > app_today()) then
    raise exception 'This employee has not started yet.';
  end if;
  if v_date is null then raise exception 'Choose the last working day.'; end if;
  if v_date < e.start_date then raise exception 'The departure date is before the start date.'; end if;
  if coalesce(p->>'reason', '') not in ('Resignation', 'End of fixed-term contract', 'Retirement', 'Mutual agreement', 'Internal transfer', 'Dismissal') then
    raise exception 'Select the departure reason.';
  end if;
  if not exists (select 1 from profiles where id = v_manager and role in ('manager', 'admin')) then raise exception 'Select the manager.'; end if;
  if not exists (select 1 from profiles where id = v_hr and role in ('rh', 'admin')) then raise exception 'Select the HR responsible.'; end if;
  if not exists (select 1 from profiles where id = v_itp and role in ('it', 'admin')) then raise exception 'Select the IT responsible.'; end if;

  select mail_follow_days into v_ret from app_settings where id = 1;
  v_returned := not exists (select 1 from equipment where employee_id = e.id);
  insert into offboardings (employee_id, departure_date, mail_closure_date, reason, status_since, flow_version, hr_id, it_id, manager_id,
                            step, auto_reply, retention_days, equipment_returned, notes)
  values (e.id, v_date, v_date + v_ret, p->>'reason', app_today(), 2, v_hr, v_itp, v_manager, 1, true, v_ret, v_returned, coalesce(p->>'notes', ''))
  returning id into v_case;
  update employees set end_date = v_date where id = e.id;

  insert into offboarding_access_items (offboarding_id, position, system, detail) values
    (v_case, 1, 'Microsoft 365 mailbox', 'Mailbox and OneDrive'),
    (v_case, 2, 'Active Directory account', 'Network sign-in and SSO'),
    (v_case, 3, 'VPN access', 'Remote connection profile'),
    (v_case, 4, 'SAP ERP', 'Business role assignments'),
    (v_case, 5, 'Building badge', 'Site access control'),
    (v_case, 6, 'Shared drives', 'Department file shares');

  for r in select * from (values
      ('off_documents', 'Prepare final documents', 'Work certificate, final pay statement and leaver checklist.', 'rh'::user_role, v_hr, v_date - 3, 'medium', false),
      ('off_knowledge', 'Knowledge transfer plan', 'Hand over ongoing projects, files and contacts.', 'manager'::user_role, v_manager, v_date - 5, 'high', false),
      ('off_recover', 'Recover company equipment', 'Collect laptop, phone, badge and accessories.', 'it'::user_role, v_itp, v_date, 'high', v_returned)
    ) as x(key, title, description, team, assignee, due, priority, done) loop
    insert into tasks (workflow, offboarding_id, employee_id, template_key, title, description, assigned_role, assignee_id, due_date, priority, status)
    values ('offboarding', v_case, e.id, r.key, r.title, r.description, r.team, r.assignee, r.due, r.priority,
            (case when r.done then 'fait' else 'a_faire' end)::task_status)
    returning id into v_task;
    perform task_event(v_task, 'Task created from offboarding template', '{}', true);
  end loop;

  v_vars := jsonb_build_object('name', employee_name(e.id), 'reason_lc', p->>'reason', 'date', v_date);
  perform audit(e.id, 'declared departure of', '{name}', 'offboarding', '/offboarding/' || v_case, v_vars);
  perform push_notification('{rh,it,manager}', v_manager, 'offboarding', 'info', 'Departure declared',
    '{name} — {reason_lc}. Last day {date}. Access review required.', v_vars, '/offboarding/' || v_case);
  return v_case;
end $$;

create function set_access_decision(p_case uuid, p_item uuid, p_decision text) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype;
begin
  perform require_role('it', 'admin');
  c := locked_departure(p_case);
  if c.step <> 1 then raise exception 'The access review is already completed.'; end if;
  if p_decision not in ('pending', 'revoke', 'retain') then raise exception 'Unknown decision.'; end if;
  update offboarding_access_items set decision = p_decision where id = p_item and offboarding_id = p_case;
  if not found then raise exception 'Access item not found.'; end if;
end $$;

create function complete_access_review(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype;
begin
  perform require_role('it', 'admin');
  c := locked_departure(p_case);
  if c.step <> 1 then raise exception 'The access review is already completed.'; end if;
  if exists (select 1 from offboarding_access_items where offboarding_id = p_case and decision = 'pending') then raise exception 'Access review incomplete'; end if;
  update offboardings set step = 2 where id = p_case;
  perform audit(c.employee_id, 'completed access review for', '{name}', 'offboarding', '/offboarding/' || p_case, jsonb_build_object('name', employee_name(c.employee_id)));
end $$;

create function save_email_followup(p_case uuid, p_forwarding uuid, p_auto_reply boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype; v_to text;
begin
  c := locked_departure(p_case);
  if not (current_user_role() in ('it', 'admin') or (current_user_role() = 'manager' and c.manager_id = auth.uid())) then perform deny(); end if;
  if c.step < 2 then raise exception 'Complete the access review first.'; end if;
  v_to := coalesce(
    (select first_name || ' ' || last_name from employees where id = p_forwarding and id <> c.employee_id),
    (select coalesce(full_name, email) from profiles where id = p_forwarding and role is not null));
  if v_to is null then raise exception 'Select who receives the incoming email.'; end if;
  update offboardings set forwarding_to = p_forwarding, auto_reply = coalesce(p_auto_reply, false), step = greatest(step, 3),
    status = case when status = 'depart_declare' then 'suivi_mail'::offboarding_status else status end where id = p_case;
  perform audit(c.employee_id, 'set email follow-up (forward to {to}) for', '{name}', 'offboarding', '/offboarding/' || p_case,
    jsonb_build_object('to', v_to, 'name', employee_name(c.employee_id)));
  perform run_automations();
end $$;

create function send_reminders_now(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype;
begin
  perform require_role('it', 'admin');
  c := locked_departure(p_case);
  if c.step < 3 then raise exception 'Configure the email follow-up first.'; end if;
  if c.reminders_sent_at is not null then raise exception 'Reminders were already sent.'; end if;
  perform send_closure_reminder(p_case, false);
end $$;

create function approve_closure(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype;
begin
  c := locked_departure(p_case);
  if not (current_user_role() = 'admin' or (current_user_role() = 'manager' and c.manager_id = auth.uid())) then perform deny(); end if;
  if c.step < 3 then raise exception 'Configure the email follow-up first.'; end if;
  if c.manager_approved_at is not null then return; end if;
  update offboardings set manager_approved_at = now() where id = p_case;
  perform audit(c.employee_id, 'approved mailbox closure for', '{name}', 'offboarding', '/offboarding/' || p_case, jsonb_build_object('name', employee_name(c.employee_id)));
end $$;

create function confirm_equipment_returned(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype; v_task uuid;
begin
  perform require_role('it', 'admin');
  c := locked_departure(p_case);
  update equipment set status = 'en_stock', employee_id = null,
    condition = case when condition = 'New' then 'Excellent' else condition end
  where employee_id = c.employee_id;
  update offboardings set equipment_returned = true where id = p_case;
  select id into v_task from tasks where offboarding_id = p_case and template_key = 'off_recover' and status <> 'fait';
  if v_task is not null then
    update tasks set status = 'fait', completed_at = now(), completed_by = auth.uid() where id = v_task;
    perform task_event(v_task, 'Equipment return confirmed');
  end if;
  perform audit(c.employee_id, 'confirmed equipment return for', '{name}', 'equipment', '/offboarding/' || p_case, jsonb_build_object('name', employee_name(c.employee_id)));
end $$;

create function close_account(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c offboardings%rowtype; v_require boolean; t record; v_vars jsonb;
begin
  perform require_role('it', 'admin');
  c := locked_departure(p_case);
  select require_manager_approval into v_require from app_settings where id = 1;
  if c.step < 4 then raise exception 'Available after the reminders step.'; end if;
  if c.mail_closure_date > app_today() then raise exception 'The follow-up period has not ended yet.'; end if;
  if v_require and c.manager_approved_at is null then raise exception 'Manager approval required'; end if;
  if not coalesce(c.equipment_returned, false) or exists (select 1 from equipment where employee_id = c.employee_id) then
    raise exception 'Equipment return not confirmed';
  end if;
  if exists (select 1 from offboarding_access_items where offboarding_id = p_case and decision = 'pending') then raise exception 'Access review incomplete'; end if;
  update offboardings set account_closed_at = now(), completed_at = now(), step = 5, status = 'ferme' where id = p_case;
  for t in select id from tasks where offboarding_id = p_case and status <> 'fait' loop
    update tasks set status = 'fait', completed_at = now() where id = t.id;
    perform task_event(t.id, 'Closed with the offboarding process', '{}', true);
  end loop;
  v_vars := jsonb_build_object('name', employee_name(c.employee_id));
  perform audit(c.employee_id, 'confirmed account closure and completed offboarding of', '{name}', 'account', '/offboarding/' || p_case, v_vars);
  perform push_notification('{rh,it,manager}', c.manager_id, 'offboarding', 'success', 'Offboarding completed',
    'Accounts of {name} recorded as closed. Process completed.', v_vars, '/offboarding/' || p_case);
end $$;

-- The old demo clock job is superseded.
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('lifecycle-automations', '0 * * * *', 'select public.run_automations()');
exception when others then
  raise notice 'pg_cron unavailable: schedule public.run_automations() externally (POST /api/emails does it).';
end $$;
