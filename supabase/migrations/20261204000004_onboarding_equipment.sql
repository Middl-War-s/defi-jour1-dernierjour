-- M4: helpers, onboarding, tasks and equipment workflows (all atomic, all role-checked).

-- ---------------------------------------------------------------- old workflow behaviour replaced
drop trigger trg_employees_after_insert on employees;
drop trigger trg_eqreq_before_insert on equipment_requests;
drop trigger trg_eqreq_after_insert on equipment_requests;
drop trigger trg_eqreq_before_update on equipment_requests;
drop trigger trg_tasks_before_update on tasks;
revoke execute on function transition_onboarding(uuid, onboarding_status, text) from authenticated;

-- Writes go through the functions below only.
drop policy emp_insert on employees;
drop policy emp_update on employees;
drop policy eq_write on equipment;
drop policy eqreq_insert on equipment_requests;
drop policy eqreq_update on equipment_requests;
drop policy settings_admin on app_settings;
revoke insert, update on employees from anon, authenticated;
revoke insert, update, delete on onboardings, offboardings, equipment, equipment_requests from anon, authenticated;
revoke insert, update, delete on app_settings from anon, authenticated;

-- B2: the work mailbox is generated when IT creates the account, with a suffix on collisions.
create or replace function employees_before_insert() returns trigger
language plpgsql as $$
begin
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end $$;

-- ---------------------------------------------------------------- helpers
create function require_role(variadic p_roles user_role[]) returns user_role
language plpgsql stable security definer set search_path = public as $$
declare v user_role := current_user_role();
begin
  if v is null or not (v = any(p_roles)) then
    raise exception 'You are not allowed to perform this action.' using errcode = '42501';
  end if;
  return v;
end $$;

create function require_user() returns user_role
language sql stable security definer set search_path = public as $$
  select require_role('rh', 'it', 'manager', 'admin')
$$;

create function deny() returns void language plpgsql as $$
begin
  raise exception 'You are not allowed to perform this action.' using errcode = '42501';
end $$;

create function can_see_employee(p_employee uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when current_user_role() in ('rh', 'it', 'admin') then true
    when current_user_role() = 'manager' then exists (select 1 from employees where id = p_employee and manager_id = auth.uid())
    else false end
$$;

create function employee_name(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select first_name || ' ' || last_name from employees where id = p_id
$$;

create function profile_name(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(full_name, email) from profiles where id = p_id
$$;

-- English rendering of a "{placeholder}" template; the client translates template and values.
create function render_text(p_template text, p_vars jsonb) returns text
language plpgsql immutable as $$
declare r record; v text := p_template;
begin
  for r in select key, value from jsonb_each_text(coalesce(p_vars, '{}')) loop
    v := replace(v, '{' || r.key || '}', case when r.key like '%\_lc' then lower(coalesce(r.value, '')) else coalesce(r.value, '') end);
  end loop;
  return v;
end $$;

create function audit(p_employee uuid, p_action text, p_target text, p_kind text, p_link text,
                      p_vars jsonb default '{}', p_system boolean default false)
returns void language sql security definer set search_path = public as $$
  insert into activity_logs (employee_id, actor_id, action, details)
  values (p_employee, case when p_system then null else auth.uid() end, 'lifecycle',
          jsonb_build_object('action', p_action, 'target', p_target, 'kind', p_kind, 'link', p_link, 'vars', coalesce(p_vars, '{}')))
$$;

-- Audience: the given roles (the manager role is limited to p_manager when given) plus administrators.
create function push_notification(p_roles user_role[], p_manager uuid, p_category text, p_tone text,
                                  p_title text, p_body text, p_vars jsonb, p_link text, p_key text default null)
returns void language sql security definer set search_path = public as $$
  insert into notifications (recipient_id, type, title, body, link, tone, data, read_at, email_status)
  select p.id, p_category, p_title, render_text(p_body, p_vars), p_link, p_tone,
         jsonb_build_object('title', p_title, 'body', p_body, 'vars', coalesce(p_vars, '{}'), 'key', p_key),
         case when p.id = auth.uid() then now() end,
         case when p.id = auth.uid() or p.notification_prefs->>p_category = 'false' then 'non_requis' else 'a_envoyer' end
  from profiles p
  where (p.role = 'admin' or (p.role = any(p_roles) and (p.role <> 'manager' or p_manager is null or p.id = p_manager)))
    and (p_key is null or not exists (select 1 from notifications n where n.recipient_id = p.id and n.data->>'key' = p_key))
$$;

create function task_event(p_task uuid, p_message text, p_vars jsonb default '{}', p_system boolean default false)
returns void language sql security definer set search_path = public as $$
  insert into task_events (task_id, actor_id, message, vars)
  values (p_task, case when p_system then null else auth.uid() end, p_message, coalesce(p_vars, '{}'))
$$;

create function request_event(p_request uuid, p_message text, p_vars jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into equipment_request_events (request_id, actor_id, message, vars)
  values (p_request, auth.uid(), p_message, coalesce(p_vars, '{}'))
$$;

create function equipment_category(p_category text, p_type text) returns text
language sql immutable as $$
  select coalesce(p_category, case
    when p_type ilike '%portable%' or p_type ilike '%laptop%' then 'Laptop'
    when p_type ilike '%cran%' or p_type ilike '%monitor%' then 'Monitor'
    when p_type ilike '%clavier%' or p_type ilike '%keyboard%' then 'Keyboard'
    when p_type ilike '%casque%' or p_type ilike '%headset%' then 'Headset'
    when p_type ilike '%phone%' then 'Phone'
    when p_type ilike '%dock%' or p_type ilike '%station%' then 'Docking station'
    when p_type ilike '%badge%' then 'Badge'
    else 'Laptop' end)
$$;

create function new_asset_tag(p_category text) returns text
language sql security definer set search_path = public as $$
  select 'FG-' || case p_category when 'Laptop' then 'LAP' when 'Monitor' then 'MON' when 'Keyboard' then 'KBD'
    when 'Headset' then 'HDS' when 'Phone' then 'PHN' when 'Docking station' then 'DCK' else 'BDG' end
    || '-' || nextval('asset_tag_seq')
$$;

-- Keeps system tasks and file completion in step with the workflow state.
create function sync_onboarding(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c onboardings%rowtype; t tasks%rowtype; v_assigned boolean; v_should boolean; v_done boolean; v_manager uuid;
begin
  select * into c from onboardings where id = p_case for update;
  if not found or c.flow_version is null then return; end if;
  select not exists (select 1 from equipment_requests where onboarding_id = p_case and flow_status is distinct from 'assigned') into v_assigned;
  for t in select * from tasks where onboarding_id = p_case and system_kind is not null loop
    v_should := case when t.system_kind = 'equipment' then v_assigned else c.account_status in ('created', 'not_requested') end;
    if v_should and t.status <> 'fait' then
      update tasks set status = 'fait', completed_at = now() where id = t.id;
      perform task_event(t.id, 'Completed automatically by workflow', '{}', true);
    elsif not v_should and t.status = 'fait' then
      update tasks set status = 'en_cours', completed_at = null, completed_by = null where id = t.id;
      perform task_event(t.id, 'Reopened by workflow', '{}', true);
    end if;
  end loop;
  select count(*) > 0 and bool_and(status = 'fait') into v_done from tasks where onboarding_id = p_case;
  select manager_id into v_manager from employees where id = c.employee_id;
  if v_done and c.completed_at is null then
    update onboardings set completed_at = now(), status = 'termine' where id = p_case;
    perform audit(c.employee_id, 'completed onboarding of', '{name}', 'onboarding', '/onboarding/' || p_case,
                  jsonb_build_object('name', employee_name(c.employee_id)));
    perform push_notification('{rh,manager}', v_manager, 'onboarding', 'success', 'Onboarding completed',
      '{name} completed the onboarding journey.', jsonb_build_object('name', employee_name(c.employee_id)), '/onboarding/' || p_case);
  elsif not v_done and c.completed_at is not null then
    update onboardings set completed_at = null, status = 'demande_rh' where id = p_case;
  end if;
end $$;

-- ---------------------------------------------------------------- employees & onboarding
create function create_onboarding(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_it jsonb := coalesce(p->'it', '{}');
  v_email text := lower(trim(coalesce(p->>'email', '')));
  v_first text := trim(coalesce(p->>'firstName', ''));
  v_last text := trim(coalesce(p->>'lastName', ''));
  v_title text := trim(coalesce(p->>'title', ''));
  v_phone text := trim(coalesce(p->>'phone', ''));
  v_start date := (nullif(p->>'startDate', ''))::date;
  v_manager uuid := (nullif(p->>'managerId', ''))::uuid;
  v_emp uuid; v_case uuid; v_itp uuid; v_task uuid; v_req uuid; v_name text; v_cats text[] := '{}'; v_cat text; v_spec text;
  tpl lifecycle_task_templates%rowtype;
begin
  perform require_role('rh', 'admin');
  if length(v_first) < 2 then raise exception 'Enter the first name (at least 2 characters).'; end if;
  if length(v_last) < 2 then raise exception 'Enter the last name (at least 2 characters).'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Enter a valid email address, e.g. name@example.com.'; end if;
  perform pg_advisory_xact_lock(hashtext(v_email));
  if exists (select 1 from employees where lower(personal_email) = v_email or lower(work_email) = v_email) then
    raise exception 'An employee with this email already exists.';
  end if;
  if v_phone <> '' and v_phone !~ '^\+?[0-9\s().-]{8,20}$' then raise exception 'Use digits and an optional leading +, e.g. +33 6 12 34 56 78.'; end if;
  if length(v_title) < 2 then raise exception 'Enter the job title.'; end if;
  if coalesce(p->>'department', '') not in ('Engineering', 'R&D', 'Sales', 'Marketing', 'Service', 'Human Resources', 'IT', 'Finance', 'Operations', 'Supply Chain') then
    raise exception 'Select a department.';
  end if;
  if coalesce(p->>'employmentType', '') not in ('Permanent (CDI)', 'Fixed-term (CDD)', 'Apprenticeship', 'Internship', 'Contractor') then
    raise exception 'Select an employment type.';
  end if;
  if v_start is null then raise exception 'Choose a start date.'; end if;
  if v_start < app_today() then raise exception 'The start date cannot be in the past.'; end if;
  if not exists (select 1 from profiles where id = v_manager and role in ('manager', 'admin')) then raise exception 'Select the manager.'; end if;
  if trim(coalesce(p->>'location', '')) = '' then raise exception 'Select a work location.'; end if;
  if coalesce(v_it->>'laptopProfile', 'Standard') not in ('Standard', 'Developer', 'Engineering workstation') then raise exception 'Unknown laptop profile.'; end if;

  insert into employees (first_name, last_name, personal_email, phone, job_title, department, employment_type, start_date, manager_id, location, photo_path)
  values (v_first, v_last, v_email, nullif(v_phone, ''), v_title, p->>'department', p->>'employmentType', v_start, v_manager, p->>'location', nullif(p->>'photoPath', ''))
  returning id into v_emp;

  select id into v_itp from profiles where role = 'it' order by created_at, id limit 1;
  insert into onboardings (employee_id, flow_version, hr_id, it_id, it_requirements, account_status, status_since)
  values (v_emp, 2, auth.uid(), v_itp, v_it,
          case when coalesce((v_it->>'emailAccount')::boolean, false) then 'pending' else 'not_requested' end, app_today())
  returning id into v_case;

  for tpl in select * from lifecycle_task_templates order by position loop
    insert into tasks (workflow, onboarding_id, employee_id, template_key, title, description, assigned_role, assignee_id, due_date,
                       stage, priority, requires_approval, approver_id, system_kind)
    values ('onboarding', v_case, v_emp, 'onb_' || tpl.position, tpl.title, tpl.description, tpl.team,
            case tpl.team when 'rh' then auth.uid() when 'it' then v_itp else v_manager end,
            v_start + tpl.offset_days, tpl.stage, tpl.priority, tpl.requires_approval,
            case when tpl.requires_approval then v_manager end, tpl.system_kind)
    returning id into v_task;
    perform task_event(v_task, 'Task created from onboarding template', '{}', true);
  end loop;

  if coalesce((v_it->>'laptop')::boolean, false) then v_cats := array_append(v_cats, 'Laptop'); end if;
  v_cats := v_cats || array(select jsonb_array_elements_text(coalesce(v_it->'equipment', '[]')));
  foreach v_cat in array v_cats loop
    if v_cat not in ('Laptop', 'Monitor', 'Keyboard', 'Headset', 'Phone', 'Docking station', 'Badge') then raise exception 'Unknown equipment category.'; end if;
    v_spec := case when v_cat = 'Laptop' then coalesce(v_it->>'laptopProfile', 'Standard') || ' laptop' else v_cat end;
    insert into equipment_requests (onboarding_id, employee_id, item, category, needed_by, flow_status)
    values (v_case, v_emp, v_spec, v_cat, v_start, 'requested') returning id into v_req;
    perform request_event(v_req, 'Requested in onboarding form');
  end loop;

  perform sync_onboarding(v_case);
  v_name := v_first || ' ' || v_last;
  perform audit(v_emp, 'created onboarding request for', '{name}', 'onboarding', '/onboarding/' || v_case, jsonb_build_object('name', v_name));
  if cardinality(v_cats) > 0 then
    perform push_notification('{rh,it,manager}', v_manager, 'onboarding', 'info', 'New onboarding request',
      '{name} — {title} starts on {date}. Equipment requested: {categories_lc}.',
      jsonb_build_object('name', v_name, 'title', v_title, 'date', v_start, 'categories_lc', array_to_string(v_cats, ', ')), '/onboarding/' || v_case);
  else
    perform push_notification('{rh,it,manager}', v_manager, 'onboarding', 'info', 'New onboarding request',
      '{name} — {title} starts on {date}.', jsonb_build_object('name', v_name, 'title', v_title, 'date', v_start), '/onboarding/' || v_case);
  end if;
  return v_case;
end $$;

create function update_employee(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e employees%rowtype; v_email text;
begin
  perform require_role('rh', 'admin');
  select * into e from employees where id = p_id for update;
  if not found then raise exception 'Employee not found.'; end if;
  if p ? 'email' then
    v_email := lower(trim(p->>'email'));
    if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Enter a valid email address, e.g. name@example.com.'; end if;
    if v_email is distinct from lower(coalesce(e.work_email, e.personal_email, '')) then
      if exists (select 1 from employees where id <> p_id and (lower(personal_email) = v_email or lower(work_email) = v_email)) then
        raise exception 'An employee with this email already exists.';
      end if;
      if e.work_email is not null then e.work_email := v_email; else e.personal_email := v_email; end if;
    end if;
  end if;
  if p ? 'title' and length(trim(p->>'title')) < 2 then raise exception 'Enter the job title.'; end if;
  if p ? 'firstName' and length(trim(p->>'firstName')) < 2 then raise exception 'Enter the first name (at least 2 characters).'; end if;
  if p ? 'lastName' and length(trim(p->>'lastName')) < 2 then raise exception 'Enter the last name (at least 2 characters).'; end if;
  if p ? 'managerId' and nullif(p->>'managerId', '') is not null
     and not exists (select 1 from profiles where id = (p->>'managerId')::uuid and role in ('manager', 'admin')) then
    raise exception 'Select the manager.';
  end if;
  update employees set
    first_name = coalesce(trim(p->>'firstName'), first_name),
    last_name = coalesce(trim(p->>'lastName'), last_name),
    personal_email = e.personal_email,
    work_email = e.work_email,
    phone = case when p ? 'phone' then nullif(trim(p->>'phone'), '') else phone end,
    job_title = coalesce(trim(p->>'title'), job_title),
    department = coalesce(nullif(p->>'department', ''), department),
    location = case when p ? 'location' then nullif(p->>'location', '') else location end,
    employment_type = coalesce(nullif(p->>'employmentType', ''), employment_type),
    manager_id = case when p ? 'managerId' then (nullif(p->>'managerId', ''))::uuid else manager_id end,
    photo_path = case when p ? 'photoPath' then nullif(p->>'photoPath', '') else photo_path end
  where id = p_id;
  perform audit(p_id, 'updated the profile of', '{name}', 'employee', '/employees/' || p_id, jsonb_build_object('name', employee_name(p_id)));
end $$;

create function create_accounts(p_case uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c onboardings%rowtype; e employees%rowtype; v_base text; v_mail text; v_n int := 1; v_domain text;
begin
  perform require_role('it', 'admin');
  select * into c from onboardings where id = p_case for update;
  if not found or c.flow_version is null then raise exception 'Onboarding file not found.'; end if;
  if c.account_status is distinct from 'pending' then raise exception 'No account creation is pending for this file.'; end if;
  select * into e from employees where id = c.employee_id;
  if e.work_email is null then
    select company_domain into v_domain from app_settings where id = 1;
    v_base := translate(lower(e.first_name || '.' || e.last_name), 'àâäéèêëîïôöùûüçñ ', 'aaaeeeeiioouuucn-');
    v_base := regexp_replace(v_base, '[^a-z0-9.-]', '', 'g');
    perform pg_advisory_xact_lock(hashtext(v_base));
    v_mail := v_base || '@' || v_domain;
    while exists (select 1 from employees where lower(work_email) = v_mail or lower(personal_email) = v_mail) loop
      v_n := v_n + 1;
      v_mail := v_base || v_n || '@' || v_domain;
    end loop;
    update employees set work_email = v_mail where id = e.id;
  end if;
  update onboardings set account_status = 'created' where id = p_case;
  perform sync_onboarding(p_case);
  perform audit(e.id, 'created accounts for', '{name}', 'account', '/onboarding/' || p_case, jsonb_build_object('name', employee_name(e.id)));
  perform push_notification('{rh,it,manager}', e.manager_id, 'account', 'success', 'Account creation completed',
    'Directory identity and mailbox recorded as created for {name}.', jsonb_build_object('name', employee_name(e.id)), '/onboarding/' || p_case);
end $$;

-- ---------------------------------------------------------------- tasks
create function locked_task(p_id uuid) returns tasks
language plpgsql security definer set search_path = public as $$
declare t tasks%rowtype;
begin
  perform require_user();
  select * into t from tasks where id = p_id for update;
  if not found or not can_see_employee(t.employee_id) then raise exception 'Task not found.'; end if;
  return t;
end $$;

create function can_work_on(t tasks) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_user_role() = 'admin' or t.assignee_id = auth.uid() or t.assigned_role = current_user_role(), false)
$$;

create function task_link(t tasks) returns text language sql immutable as $$
  select case when t.onboarding_id is not null then '/onboarding/' || t.onboarding_id
              when t.offboarding_id is not null then '/offboarding/' || t.offboarding_id else '/tasks' end
$$;

create function set_task_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare t tasks%rowtype; v_vars jsonb; v_manager uuid;
begin
  t := locked_task(p_id);
  if t.system_kind is not null then raise exception 'This step is completed automatically by the workflow.'; end if;
  if t.status = 'pending_approval' then raise exception 'This task is waiting for approval.'; end if;
  if not can_work_on(t) then perform deny(); end if;
  if p_status not in ('todo', 'in_progress', 'done') then raise exception 'Unknown task status.'; end if;
  if p_status = 'done' and t.status = 'fait' then return; end if;
  v_vars := jsonb_build_object('task', t.title, 'name', employee_name(t.employee_id));
  select manager_id into v_manager from employees where id = t.employee_id;
  if p_status = 'done' and t.requires_approval then
    update tasks set status = 'pending_approval' where id = p_id;
    perform task_event(p_id, 'Submitted for approval');
    perform audit(t.employee_id, 'submitted for approval', '{task} · {name}', 'task', task_link(t), v_vars);
    perform push_notification('{manager}', coalesce(t.approver_id, v_manager), 'approval', 'warning', 'Task awaiting approval',
      '{task} for {name} needs your approval.', v_vars, '/tasks?view=approval');
  else
    update tasks set status = (case p_status when 'done' then 'fait' when 'in_progress' then 'en_cours' else 'a_faire' end)::task_status,
      completed_at = case when p_status = 'done' then now() end,
      completed_by = case when p_status = 'done' then auth.uid() end
    where id = p_id;
    perform task_event(p_id, case when p_status = 'done' then 'Marked as completed'
                                  when p_status = 'in_progress' and t.status <> 'fait' then 'Started' else 'Reopened' end);
    if p_status = 'done' then
      perform audit(t.employee_id, 'completed task', '{task} · {name}', 'task', task_link(t), v_vars);
    end if;
  end if;
  if t.offboarding_id is not null and t.template_key = 'off_recover' then
    update offboardings set equipment_returned = (p_status = 'done') where id = t.offboarding_id and completed_at is null;
  end if;
  if t.onboarding_id is not null then perform sync_onboarding(t.onboarding_id); end if;
end $$;

create function decide_task(p_id uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare t tasks%rowtype; v_note text := trim(coalesce(p_note, '')); v_vars jsonb; v_manager uuid;
begin
  t := locked_task(p_id);
  select manager_id into v_manager from employees where id = t.employee_id;
  if not coalesce(current_user_role() = 'admin' or (current_user_role() = 'manager' and coalesce(t.approver_id, v_manager) = auth.uid()), false) then
    perform deny();
  end if;
  if t.status <> 'pending_approval' then raise exception 'This task is not waiting for approval.'; end if;
  if not p_approve and v_note = '' then raise exception 'Please give a reason for the rejection.'; end if;
  update tasks set status = (case when p_approve then 'fait' else 'rejected' end)::task_status,
    completed_at = case when p_approve then now() end, completed_by = case when p_approve then auth.uid() end
  where id = p_id;
  perform task_event(p_id, case when not p_approve then 'Rejected — {note}' when v_note <> '' then 'Approved — {note}' else 'Approved' end,
                     jsonb_build_object('note', v_note));
  if v_note <> '' then insert into task_comments (task_id, author_id, body) values (p_id, auth.uid(), v_note); end if;
  v_vars := jsonb_build_object('task', t.title, 'name', employee_name(t.employee_id), 'note', v_note);
  perform audit(t.employee_id, case when p_approve then 'approved' else 'rejected' end, '{task} · {name}', 'task', task_link(t), v_vars);
  perform push_notification(array[t.assigned_role], v_manager, 'approval', case when p_approve then 'success' else 'danger' end,
    case when p_approve then 'Request approved' else 'Request rejected' end,
    case when v_note <> '' then '{task} · {name} — “{note}”' else '{task} · {name}' end, v_vars, task_link(t));
  if t.onboarding_id is not null then perform sync_onboarding(t.onboarding_id); end if;
end $$;

create function reassign_task(p_id uuid, p_assignee uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t tasks%rowtype; v_vars jsonb;
begin
  t := locked_task(p_id);
  if not coalesce(can_work_on(t) or (t.status = 'pending_approval' and current_user_role() = 'manager' and t.approver_id = auth.uid()), false) then
    perform deny();
  end if;
  if not exists (select 1 from profiles where id = p_assignee and role in (t.assigned_role, 'admin')) then
    raise exception 'This person cannot take this task.';
  end if;
  update tasks set assignee_id = p_assignee where id = p_id;
  v_vars := jsonb_build_object('from', coalesce(profile_name(t.assignee_id), '—'), 'to', profile_name(p_assignee), 'task', t.title);
  perform task_event(p_id, 'Reassigned from {from} to {to}', v_vars);
  perform audit(t.employee_id, 'reassigned to {to}', '{task}', 'task', '/tasks', v_vars);
end $$;

create function add_task_comment(p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare t tasks%rowtype;
begin
  t := locked_task(p_id);
  if trim(coalesce(p_text, '')) = '' or length(p_text) > 4000 then raise exception 'Enter a comment.'; end if;
  insert into task_comments (task_id, author_id, body) values (p_id, auth.uid(), trim(p_text));
  perform task_event(p_id, 'Added a comment');
end $$;

-- ---------------------------------------------------------------- equipment
create function locked_request(p_id uuid) returns equipment_requests
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype;
begin
  perform require_user();
  select * into r from equipment_requests where id = p_id for update;
  if not found or r.flow_status is null or not can_see_employee(r.employee_id) then raise exception 'Equipment request not found.'; end if;
  return r;
end $$;

create function reserve_equipment(p_request uuid, p_equipment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype; e equipment%rowtype; v_tag text;
begin
  perform require_role('it', 'admin');
  r := locked_request(p_request);
  if r.flow_status <> 'requested' then raise exception 'This request is not waiting for an inventory check.'; end if;
  select * into e from equipment where id = p_equipment for update;
  if not found or e.status <> 'en_stock' or equipment_category(e.category, e.type) <> r.category then
    raise exception 'This asset is no longer available.';
  end if;
  update equipment set status = 'reserved', reserved_for = r.id where id = e.id;
  update equipment_requests set flow_status = 'reserved', equipment_id = e.id where id = r.id;
  v_tag := coalesce(e.asset_tag, e.serial_number, e.label);
  perform request_event(r.id, 'Inventory checked — reserved {asset}', jsonb_build_object('asset', v_tag));
  perform audit(r.employee_id, 'reserved {asset} for', '{name}', 'equipment', '/equipment', jsonb_build_object('asset', v_tag, 'name', employee_name(r.employee_id)));
  perform sync_onboarding(r.onboarding_id);
end $$;

create function assign_equipment(p_request uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype; e equipment%rowtype; v_tag text; v_vars jsonb; v_manager uuid;
begin
  perform require_role('it', 'admin');
  r := locked_request(p_request);
  if r.flow_status <> 'reserved' then raise exception 'No asset is reserved for this request.'; end if;
  select * into e from equipment where id = r.equipment_id for update;
  if not found or e.status <> 'reserved' or e.reserved_for is distinct from r.id then raise exception 'This asset is no longer available.'; end if;
  update equipment set status = 'attribue', employee_id = r.employee_id, reserved_for = null where id = e.id;
  update equipment_requests set flow_status = 'assigned' where id = r.id;
  v_tag := coalesce(e.asset_tag, e.serial_number, e.label);
  v_vars := jsonb_build_object('asset', v_tag, 'name', employee_name(r.employee_id));
  perform request_event(r.id, 'Assigned {asset} to employee', v_vars);
  perform audit(r.employee_id, 'assigned {asset} to', '{name}', 'equipment', '/equipment', v_vars);
  select manager_id into v_manager from employees where id = r.employee_id;
  if not exists (select 1 from equipment_requests where onboarding_id = r.onboarding_id and flow_status is distinct from 'assigned') then
    perform push_notification('{rh,manager,it}', v_manager, 'equipment', 'success', 'Equipment ready',
      'All equipment for {name} is assigned. Onboarding continues.', v_vars, '/onboarding/' || r.onboarding_id);
  end if;
  perform sync_onboarding(r.onboarding_id);
end $$;

create function mark_unavailable(p_request uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype; v_vars jsonb; v_manager uuid;
begin
  perform require_role('it', 'admin');
  r := locked_request(p_request);
  if r.flow_status <> 'requested' then raise exception 'This request is not waiting for an inventory check.'; end if;
  update equipment_requests set flow_status = 'unavailable' where id = r.id;
  v_vars := jsonb_build_object('category_lc', r.category, 'name', employee_name(r.employee_id));
  perform request_event(r.id, 'Inventory checked — no {category_lc} available', v_vars);
  perform audit(r.employee_id, 'marked {category_lc} unavailable for', '{name}', 'equipment', '/equipment', v_vars);
  select manager_id into v_manager from employees where id = r.employee_id;
  perform push_notification('{it,rh,manager}', v_manager, 'equipment', 'danger', 'Equipment unavailable',
    'No {category_lc} in stock for {name}. Onboarding placed on hold until it is available.', v_vars, '/onboarding/' || r.onboarding_id);
end $$;

create function create_purchase_request(p_request uuid, p_cost numeric, p_supplier text, p_justification text) returns void
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype; v_ref text; v_manager uuid; v_vars jsonb;
begin
  perform require_role('it', 'admin');
  r := locked_request(p_request);
  if r.flow_status not in ('unavailable', 'purchase_rejected') then raise exception 'Mark the item unavailable before requesting a purchase.'; end if;
  if p_cost is null or p_cost <= 0 or p_cost > 99999999 then raise exception 'Enter an estimated cost greater than 0.'; end if;
  if trim(coalesce(p_supplier, '')) = '' then raise exception 'Enter a supplier.'; end if;
  if length(trim(coalesce(p_justification, ''))) < 10 then raise exception 'Give a short justification (10+ characters).'; end if;
  select manager_id into v_manager from employees where id = r.employee_id;
  v_ref := 'PR-' || extract(year from app_today()) || '-' || lpad(nextval('purchase_ref_seq')::text, 4, '0');
  insert into purchase_requests (request_id, reference, estimated_cost, supplier, justification, approver_id)
  values (r.id, v_ref, p_cost, trim(p_supplier), trim(p_justification), v_manager)
  on conflict (request_id) do update set reference = excluded.reference, estimated_cost = excluded.estimated_cost,
    supplier = excluded.supplier, justification = excluded.justification, approver_id = excluded.approver_id,
    status = 'pending', created_at = now(), decided_at = null, decision_note = null, expected_delivery = null;
  update equipment_requests set flow_status = 'waiting_approval', estimated_cost = p_cost, justification = trim(p_justification) where id = r.id;
  v_vars := jsonb_build_object('reference', v_ref, 'spec', r.item, 'cost', p_cost, 'name', employee_name(r.employee_id));
  perform request_event(r.id, 'Purchase request {reference} created', v_vars);
  perform audit(r.employee_id, 'created purchase request {reference} for', '{name}', 'equipment', '/equipment', v_vars);
  perform push_notification('{manager,rh}', v_manager, 'approval', 'warning', 'Purchase request awaiting approval',
    '{reference} · {spec} · €{cost} for {name}.', v_vars, '/tasks?view=approval');
end $$;

create function decide_purchase(p_request uuid, p_approve boolean, p_note text default '', p_expected date default null) returns void
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype; pr purchase_requests%rowtype; v_note text := trim(coalesce(p_note, '')); v_vars jsonb; v_date date; v_manager uuid;
begin
  r := locked_request(p_request);
  select * into pr from purchase_requests where request_id = r.id for update;
  if not coalesce(current_user_role() = 'admin' or (current_user_role() = 'manager' and pr.approver_id = auth.uid()), false) then perform deny(); end if;
  if r.flow_status <> 'waiting_approval' or pr.id is null then raise exception 'This purchase request is not waiting for approval.'; end if;
  if not p_approve and length(v_note) < 3 then raise exception 'A reason is required to reject.'; end if;
  v_date := case when p_approve then coalesce(p_expected, app_today() + 5) end;
  if p_approve and v_date < app_today() then raise exception 'Expected delivery cannot be in the past.'; end if;
  update purchase_requests set status = case when p_approve then 'approved' else 'rejected' end,
    decided_at = now(), decision_note = nullif(v_note, ''), expected_delivery = v_date where id = pr.id;
  update equipment_requests set flow_status = case when p_approve then 'purchase_approved' else 'purchase_rejected' end where id = r.id;
  v_vars := jsonb_build_object('reference', pr.reference, 'name', employee_name(r.employee_id), 'note', v_note, 'date', v_date);
  perform request_event(r.id, case when not p_approve then 'Purchase rejected — {note}' when v_note <> '' then 'Purchase approved — {note}' else 'Purchase approved' end, v_vars);
  perform audit(r.employee_id, case when p_approve then 'approved purchase request {reference} for' else 'rejected purchase request {reference} for' end,
    '{name}', 'equipment', '/equipment', v_vars);
  select manager_id into v_manager from employees where id = r.employee_id;
  perform push_notification('{it,rh}', v_manager, 'equipment', case when p_approve then 'success' else 'danger' end,
    case when p_approve then 'Purchase approved' else 'Purchase rejected' end,
    case when p_approve then '{reference} for {name} — expected delivery {date}.' else '{reference} for {name} — {note}' end, v_vars, '/equipment');
end $$;

create function receive_purchase(p_request uuid, p_name text, p_location text) returns void
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype; v_tag text; v_id uuid; v_vars jsonb;
begin
  perform require_role('it', 'admin');
  r := locked_request(p_request);
  if r.flow_status <> 'purchase_approved' then raise exception 'No delivery is expected for this request.'; end if;
  if length(trim(coalesce(p_name, ''))) < 3 then raise exception 'Enter the model received.'; end if;
  v_tag := new_asset_tag(r.category);
  insert into equipment (type, label, status, asset_tag, category, reserved_for, condition, location, purchased_at)
  values (r.category, trim(p_name), 'reserved', v_tag, r.category, r.id, 'New', p_location, app_today())
  returning id into v_id;
  update equipment_requests set flow_status = 'reserved', equipment_id = v_id, received_at = now() where id = r.id;
  v_vars := jsonb_build_object('asset', v_tag, 'name', employee_name(r.employee_id));
  perform request_event(r.id, 'Delivery received — {asset} added to inventory and reserved', v_vars);
  perform audit(r.employee_id, 'received {asset} for', '{name}', 'equipment', '/equipment', v_vars);
end $$;

create function retry_request(p_request uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r equipment_requests%rowtype;
begin
  perform require_role('it', 'admin');
  r := locked_request(p_request);
  if r.flow_status not in ('unavailable', 'purchase_rejected') then raise exception 'This request cannot be reopened.'; end if;
  update equipment_requests set flow_status = 'requested', equipment_id = null where id = r.id;
  perform request_event(r.id, 'Request reopened for a new inventory check');
end $$;

create function add_equipment(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_cat text := p->>'category'; v_name text := trim(coalesce(p->>'name', '')); v_tag text; v_id uuid;
begin
  perform require_role('it', 'admin');
  if coalesce(v_cat, '') not in ('Laptop', 'Monitor', 'Keyboard', 'Headset', 'Phone', 'Docking station', 'Badge') then raise exception 'Unknown equipment category.'; end if;
  if length(v_name) < 2 then raise exception 'Enter the model name.'; end if;
  if coalesce(p->>'condition', 'New') not in ('New', 'Excellent', 'Good', 'Fair', 'Needs repair') then raise exception 'Unknown condition.'; end if;
  v_tag := new_asset_tag(v_cat);
  insert into equipment (type, label, status, asset_tag, category, condition, location, purchased_at)
  values (v_cat, v_name, 'en_stock', v_tag, v_cat, coalesce(p->>'condition', 'New'), p->>'location', app_today()) returning id into v_id;
  perform audit(null, 'added to inventory', '{asset} · {item}', 'equipment', '/equipment', jsonb_build_object('asset', v_tag, 'item', v_name));
  return v_id;
end $$;

create function set_equipment_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare e equipment%rowtype; v_vars jsonb; v_action text;
begin
  perform require_role('it', 'admin');
  if p_status not in ('available', 'maintenance', 'unavailable') then raise exception 'Unknown equipment status.'; end if;
  select * into e from equipment where id = p_id for update;
  if not found then raise exception 'Asset not found.'; end if;
  if e.reserved_for is not null then
    update equipment_requests set flow_status = 'requested', equipment_id = null where id = e.reserved_for;
    perform request_event(e.reserved_for, 'Request reopened for a new inventory check');
  end if;
  update equipment set status = (case p_status when 'available' then 'en_stock' when 'maintenance' then 'maintenance' else 'hors_service' end)::equipment_status,
    employee_id = null, reserved_for = null where id = p_id;
  v_vars := jsonb_build_object('asset', coalesce(e.asset_tag, e.serial_number, ''), 'item', e.label, 'name', employee_name(e.employee_id));
  v_action := case when p_status = 'available' and e.employee_id is not null then 'returned to stock from {name}'
                   when p_status = 'available' then 'marked available'
                   when p_status = 'maintenance' then 'set to maintenance' else 'set to unavailable' end;
  perform audit(e.employee_id, v_action, '{asset} · {item}', 'equipment', '/equipment', v_vars);
end $$;
