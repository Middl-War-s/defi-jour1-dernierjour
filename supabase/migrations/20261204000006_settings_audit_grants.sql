-- M6: settings, roles, activity visibility, inventory totals and function privileges.

create function update_policy(p_retention int, p_lead int, p_require_manager boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s app_settings%rowtype; v_ret int; v_lead int; v_req boolean;
begin
  perform require_role('admin');
  select * into s from app_settings where id = 1 for update;
  v_ret := coalesce(p_retention, s.mail_follow_days);
  v_lead := coalesce(p_lead, s.reminder_lead_days);
  v_req := coalesce(p_require_manager, s.require_manager_approval);
  if v_ret < 1 or v_ret > 365 then raise exception 'Enter a whole number of days between 1 and 365.'; end if;
  if v_lead < 1 or v_lead > 60 then raise exception 'Enter a whole number of days between 1 and 60.'; end if;
  if v_lead >= v_ret then raise exception 'Reminders must be sent before the end of the follow-up period.'; end if;
  update app_settings set mail_follow_days = v_ret, reminder_lead_days = v_lead, require_manager_approval = v_req where id = 1;
  if v_ret <> s.mail_follow_days or v_lead <> s.reminder_lead_days then
    perform audit(null, 'updated setting', 'email follow-up {retention} days · reminders {lead} days before closure', 'settings', '/settings',
      jsonb_build_object('retention', v_ret, 'lead', v_lead));
  end if;
  if v_req <> s.require_manager_approval then
    perform audit(null, 'updated setting', case when v_req then 'manager approval for closure required' else 'manager approval for closure not required' end,
      'settings', '/settings');
  end if;
end $$;

create function set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare v_old user_role;
begin
  perform require_role('admin');
  if p_role is not null and p_role not in ('rh', 'it', 'manager', 'admin') then raise exception 'Unknown role.'; end if;
  perform pg_advisory_xact_lock(hashtext('set_user_role'));
  select role into v_old from profiles where id = p_user;
  if not found then raise exception 'User not found.'; end if;
  if v_old = 'admin' and p_role is distinct from 'admin' and (select count(*) from profiles where role = 'admin') <= 1 then
    raise exception 'The last administrator cannot be removed.';
  end if;
  update profiles set role = p_role::user_role where id = p_user;
  perform audit(null, 'changed the role of', '{name}', 'settings', '/settings', jsonb_build_object('name', profile_name(p_user), 'role', p_role));
end $$;

drop policy logs_read on activity_logs;
create policy logs_read on activity_logs for select to authenticated
  using (current_user_role() = 'admin'
         or (employee_id is null and current_user_role() in ('rh', 'it'))
         or exists (select 1 from employees e where e.id = employee_id));

-- Inventory totals without exposing assets (managers see availability only).
create function equipment_availability() returns table (category text, status text, total bigint)
language sql stable security definer set search_path = public as $$
  select equipment_category(category, type), status::text, count(*)
  from equipment where current_user_role() is not null
  group by 1, 2
$$;

-- ---------------------------------------------------------------- function privileges
do $$
declare f text;
begin
  foreach f in array array[
    'require_role(user_role[])', 'require_user()', 'deny()', 'employee_name(uuid)', 'profile_name(uuid)',
    'audit(uuid, text, text, text, text, jsonb, boolean)',
    'push_notification(user_role[], uuid, text, text, text, text, jsonb, text, text)',
    'task_event(uuid, text, jsonb, boolean)', 'request_event(uuid, text, jsonb)', 'new_asset_tag(text)',
    'sync_onboarding(uuid)', 'locked_task(uuid)', 'can_work_on(tasks)', 'locked_request(uuid)', 'locked_departure(uuid)',
    'send_closure_reminder(uuid, boolean)', 'run_automations()', 'can_see_employee(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'create_onboarding(jsonb)', 'update_employee(uuid, jsonb)', 'create_accounts(uuid)', 'set_task_status(uuid, text)',
    'decide_task(uuid, boolean, text)', 'reassign_task(uuid, uuid)', 'add_task_comment(uuid, text)',
    'reserve_equipment(uuid, uuid)', 'assign_equipment(uuid)', 'mark_unavailable(uuid)',
    'create_purchase_request(uuid, numeric, text, text)', 'decide_purchase(uuid, boolean, text, date)',
    'receive_purchase(uuid, text, text)', 'retry_request(uuid)', 'add_equipment(jsonb)', 'set_equipment_status(uuid, text)',
    'create_departure(jsonb)', 'set_access_decision(uuid, uuid, text)', 'complete_access_review(uuid)',
    'save_email_followup(uuid, uuid, boolean)', 'send_reminders_now(uuid)', 'approve_closure(uuid)',
    'confirm_equipment_returned(uuid)', 'close_account(uuid)', 'update_policy(int, int, boolean)',
    'set_user_role(uuid, text)', 'equipment_availability()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant execute on function run_automations() to service_role;
