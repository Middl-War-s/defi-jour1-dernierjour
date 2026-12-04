-- M7: explicit privileges. A Supabase project that does not expose new objects automatically
-- gives the API roles no rights on these tables, so signed-in users get "permission denied".
-- Only reading and calling are granted here: row-level security still decides which rows are
-- visible, and writes stay limited to the functions and the column grants of earlier migrations.

grant usage on schema public to anon, authenticated, service_role;

grant select on
  app_settings, profiles, employees, onboardings, offboardings, tasks, task_comments, task_events,
  equipment, equipment_requests, purchase_requests, equipment_request_events,
  offboarding_access_items, notifications, activity_logs
to authenticated;

-- the server key (e-mail route), never available to the browser
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- used by the row-level security policies
grant execute on function current_user_role() to authenticated, service_role;

-- functions the application calls; each one checks the caller's role itself
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'update_policy', 'set_user_role', 'create_onboarding', 'update_employee', 'create_accounts',
      'set_task_status', 'decide_task', 'reassign_task', 'add_task_comment', 'reserve_equipment',
      'assign_equipment', 'mark_unavailable', 'create_purchase_request', 'decide_purchase',
      'receive_purchase', 'retry_request', 'add_equipment', 'set_equipment_status', 'create_departure',
      'set_access_decision', 'complete_access_review', 'save_email_followup', 'send_reminders_now',
      'approve_closure', 'confirm_equipment_returned', 'close_account', 'equipment_availability')
  loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

grant execute on function run_automations() to service_role;
