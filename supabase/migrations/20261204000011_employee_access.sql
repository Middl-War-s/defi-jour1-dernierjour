-- M11: a new employee gets their own access. Their account has NO internal role: row-level
-- security shows them nothing, and the functions below return only their own arrival.

alter table employees add column user_id uuid unique references profiles(id) on delete set null;
alter table employees add column invited_at timestamptz;

create table employee_steps (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  position    int not null,
  title       text not null,
  description text not null,
  done_at     timestamptz,
  unique (employee_id, position)
);
alter table employee_steps enable row level security;
create policy steps_staff_read on employee_steps for select to authenticated
  using (current_user_role() is not null and exists (select 1 from employees e where e.id = employee_id));
revoke insert, update, delete on employee_steps from anon, authenticated;
grant select on employee_steps to authenticated;
grant all on employee_steps to service_role;

-- Reference tables are for application users only.
drop policy trans_read on workflow_transitions;
create policy trans_read on workflow_transitions for select to authenticated using (current_user_role() is not null);
drop policy tpl_read on task_templates;
create policy tpl_read on task_templates for select to authenticated using (current_user_role() is not null);

-- Called by the server only, after the administrator's request has been checked there.
create function link_employee_account(p_employee uuid, p_user uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e employees%rowtype; v_case uuid; v_vars jsonb;
begin
  select * into e from employees where id = p_employee for update;
  if not found or e.anonymized_at is not null then raise exception 'Employee not found.'; end if;
  if e.user_id is not null and e.user_id <> p_user then raise exception 'This employee already has another account.'; end if;
  if not exists (select 1 from profiles where id = p_user and role is null) then
    raise exception 'This account cannot be used as an employee access.';
  end if;
  select id into v_case from onboardings where employee_id = p_employee and account_status = 'created';
  if v_case is null then raise exception 'The account has not been approved yet.'; end if;
  update employees set user_id = p_user, invited_at = now() where id = p_employee;
  insert into employee_steps (employee_id, position, title, description) values
    (p_employee, 1, 'Choose your password and sign in', 'Use the link received by e-mail.'),
    (p_employee, 2, 'Check your information', 'Tell HR if your position, department or start date is wrong.'),
    (p_employee, 3, 'Read the Code of Conduct', 'Ask HR if you have not received it.'),
    (p_employee, 4, 'Collect your equipment', 'IT gives you the equipment listed on this page.'),
    (p_employee, 5, 'Meet your manager', 'Agree on your objectives for the first weeks.')
  on conflict (employee_id, position) do nothing;
  v_vars := jsonb_build_object('name', employee_name(p_employee));
  insert into activity_logs (employee_id, actor_id, action, details)
  values (p_employee, p_actor, 'lifecycle',
          jsonb_build_object('action', 'sent the access of', 'target', '{name}', 'kind', 'account', 'link', '/onboarding/' || v_case, 'vars', v_vars));
end $$;

-- The employee record of the signed-in person, while their access is open.
create function my_employee() returns uuid
language sql stable security definer set search_path = public as $$
  select e.id from employees e
  where e.user_id = auth.uid() and e.anonymized_at is null
    and not exists (select 1 from offboardings o where o.employee_id = e.id and o.account_closed_at is not null)
$$;

-- Everything the new employee sees. No other data is reachable with their account.
create function my_onboarding() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'firstName', e.first_name, 'lastName', e.last_name, 'title', e.job_title, 'department', e.department,
    'location', e.location, 'startDate', e.start_date,
    'identifier', p.email, 'workEmail', e.work_email,
    'software', coalesce(o.it_requirements->'software', '[]'),
    'equipment', coalesce((select jsonb_agg(jsonb_build_object('item', r.item, 'ready', r.flow_status = 'assigned') order by r.item)
                           from equipment_requests r where r.onboarding_id = o.id), '[]'),
    'permissions', coalesce(o.it_requirements->'permissions', '[]'),
    'contacts', coalesce((select jsonb_agg(jsonb_build_object('role', c.role, 'name', coalesce(x.full_name, x.email), 'email', x.email) order by c.ord)
                          from (values (1, 'Manager', e.manager_id), (2, 'HR responsible', o.hr_id), (3, 'IT responsible', o.it_id)) as c(ord, role, id)
                          join profiles x on x.id = c.id), '[]'),
    'status', case when o.completed_at is not null then 'completed' when o.paused_at is not null then 'paused' else 'in_progress' end,
    'done', (select count(*) from tasks t where t.onboarding_id = o.id and t.status = 'fait'),
    'total', (select count(*) from tasks t where t.onboarding_id = o.id),
    'steps', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'description', s.description, 'done', s.done_at is not null) order by s.position)
                       from employee_steps s where s.employee_id = e.id), '[]'))
  from employees e
  join profiles p on p.id = e.user_id
  join onboardings o on o.employee_id = e.id
  where e.id = my_employee()
$$;

create function set_my_step(p_step uuid, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update employee_steps set done_at = case when p_done then now() end
  where id = p_step and employee_id = my_employee();
  if not found then raise exception 'Step not found.'; end if;
end $$;

-- Anonymising a person also removes their login and personal steps.
create function employees_forget_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from employee_steps where employee_id = new.id;
  if old.user_id is not null then
    delete from auth.users u where u.id = old.user_id
      and exists (select 1 from profiles p where p.id = u.id and p.role is null);
    update employees set user_id = null, invited_at = null where id = new.id;
  end if;
  return null;
end $$;
create trigger trg_employees_forget_access after update on employees
for each row when (old.anonymized_at is null and new.anonymized_at is not null)
execute function employees_forget_access();

-- ---------------------------------------------------------------- function privileges
revoke execute on function link_employee_account(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function link_employee_account(uuid, uuid, uuid) to service_role;
revoke execute on function my_employee() from public, anon, authenticated;
revoke execute on function employees_forget_access() from public, anon, authenticated;
revoke execute on function my_onboarding() from public, anon;
revoke execute on function set_my_step(uuid, boolean) from public, anon;
grant execute on function my_onboarding() to authenticated;
grant execute on function set_my_step(uuid, boolean) to authenticated;
