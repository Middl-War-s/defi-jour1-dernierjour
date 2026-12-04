-- M12: employee requests and departures are created by HR only. The administrator
-- keeps every other right. Changes functions and privileges only, no existing row.

-- The existing creation logic becomes internal, behind an HR-only entry point.
alter function create_onboarding(jsonb) rename to create_onboarding_record;
revoke execute on function create_onboarding_record(jsonb) from public, anon, authenticated;

create function create_onboarding(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  perform require_role('rh');
  return create_onboarding_record(p);
end $$;
revoke execute on function create_onboarding(jsonb) from public, anon;
grant execute on function create_onboarding(jsonb) to authenticated, service_role;

create or replace function declare_departure(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_case uuid; v_class text := coalesce(p->>'retentionClass', 'standard'); v_reason text := p->>'retentionReason';
begin
  perform require_role('rh');
  perform check_retention(v_class, v_reason);
  v_case := create_departure(p);
  perform apply_retention(v_case, v_class, v_reason);
  return v_case;
end $$;
