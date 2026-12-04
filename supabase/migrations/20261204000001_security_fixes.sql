-- M1: security fixes. Additive; no data is modified.

-- S1: the role must never come from user-editable metadata.
alter table profiles alter column role drop default;
alter table profiles alter column role drop not null;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
          case when new.raw_app_meta_data->>'role' in ('rh', 'it', 'manager', 'admin')
               then (new.raw_app_meta_data->>'role')::user_role end)
  on conflict (id) do nothing;
  return new;
end $$;

-- An account without a role reads nothing but its own profile.
drop policy profiles_read on profiles;
create policy profiles_read on profiles for select to authenticated
  using (id = auth.uid() or current_user_role() is not null);
drop policy settings_read on app_settings;
create policy settings_read on app_settings for select to authenticated
  using (current_user_role() is not null);

-- S2: the demo clock is not callable by application users.
revoke execute on function advance_clock(int) from public, anon, authenticated;

-- S3: tasks are only changed through server functions.
drop policy tasks_update on tasks;
revoke insert, update, delete on tasks from anon, authenticated;
