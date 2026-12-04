-- M3: new columns and tables. Existing rows keep NULL in new columns (legacy files).

alter table app_settings add column reminder_lead_days int not null default 7;
alter table app_settings add column require_manager_approval boolean not null default true;
alter table profiles add column notification_prefs jsonb not null default '{}';
grant update (notification_prefs) on profiles to authenticated;

alter table employees add column phone text;
alter table employees add column location text;
alter table employees add column employment_type text;
alter table employees add column photo_path text;

alter table onboardings add column flow_version int;
alter table onboardings add column hr_id uuid references profiles(id) on delete set null;
alter table onboardings add column it_id uuid references profiles(id) on delete set null;
alter table onboardings add column it_requirements jsonb;
alter table onboardings add column account_status text check (account_status in ('not_requested', 'pending', 'created'));

alter table tasks add column template_key text;
alter table tasks add column stage int;
alter table tasks add column priority text check (priority in ('low', 'medium', 'high', 'urgent'));
alter table tasks add column requires_approval boolean not null default false;
alter table tasks add column approver_id uuid references profiles(id) on delete set null;
alter table tasks add column system_kind text check (system_kind in ('equipment', 'account'));

create table lifecycle_task_templates (
  position          int primary key,
  stage             int not null,
  title             text not null,
  description       text not null,
  team              user_role not null,
  offset_days       int not null,
  priority          text not null,
  system_kind       text,
  requires_approval boolean not null default false
);

create table task_comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references tasks(id) on delete cascade,
  author_id  uuid references profiles(id) on delete set null,
  body       text not null,
  created_at timestamptz not null default now()
);
create index on task_comments (task_id);

create table task_events (
  id         bigserial primary key,
  task_id    uuid not null references tasks(id) on delete cascade,
  actor_id   uuid references profiles(id) on delete set null,
  message    text not null,
  vars       jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on task_events (task_id);

create sequence asset_tag_seq start 2000;
alter table equipment add column asset_tag text unique;
alter table equipment add column category text;
alter table equipment add column reserved_for uuid references equipment_requests(id) on delete set null;
alter table equipment add column condition text;
alter table equipment add column location text;
alter table equipment add column purchased_at date;

alter table equipment_requests add column category text;
alter table equipment_requests add column equipment_id uuid references equipment(id) on delete set null;
alter table equipment_requests add column needed_by date;
alter table equipment_requests add column flow_status text check (flow_status in
  ('requested', 'reserved', 'assigned', 'unavailable', 'waiting_approval', 'purchase_approved', 'purchase_rejected'));

create sequence purchase_ref_seq start 413;
create table purchase_requests (
  id                uuid primary key default gen_random_uuid(),
  request_id        uuid not null unique references equipment_requests(id) on delete cascade,
  reference         text not null unique,
  estimated_cost    numeric(10,2) not null check (estimated_cost > 0),
  supplier          text not null,
  justification     text not null,
  approver_id       uuid references profiles(id) on delete set null,
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at        timestamptz not null default now(),
  decided_at        timestamptz,
  decision_note     text,
  expected_delivery date
);

create table equipment_request_events (
  id         bigserial primary key,
  request_id uuid not null references equipment_requests(id) on delete cascade,
  actor_id   uuid references profiles(id) on delete set null,
  message    text not null,
  vars       jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on equipment_request_events (request_id);

alter table offboardings add column flow_version int;
alter table offboardings add column hr_id uuid references profiles(id) on delete set null;
alter table offboardings add column it_id uuid references profiles(id) on delete set null;
alter table offboardings add column manager_id uuid references profiles(id) on delete set null;
alter table offboardings add column step int;
alter table offboardings add column forwarding_to uuid;
alter table offboardings add column auto_reply boolean;
alter table offboardings add column retention_days int;
alter table offboardings add column reminders_sent_at timestamptz;
alter table offboardings add column manager_approved_at timestamptz;
alter table offboardings add column account_closed_at timestamptz;
alter table offboardings add column equipment_returned boolean;
alter table offboardings add column completed_at timestamptz;
alter table offboardings add column notes text;

create table offboarding_access_items (
  id             uuid primary key default gen_random_uuid(),
  offboarding_id uuid not null references offboardings(id) on delete cascade,
  position       int not null,
  system         text not null,
  detail         text not null,
  decision       text not null default 'pending' check (decision in ('pending', 'revoke', 'retain'))
);
create index on offboarding_access_items (offboarding_id);

alter table notifications add column tone text;
alter table notifications add column data jsonb;

-- RLS: readable when the parent row is readable; written only by server functions.
alter table lifecycle_task_templates enable row level security;
alter table task_comments            enable row level security;
alter table task_events              enable row level security;
alter table purchase_requests        enable row level security;
alter table equipment_request_events enable row level security;
alter table offboarding_access_items enable row level security;

create policy ltt_read on lifecycle_task_templates for select to authenticated using (current_user_role() is not null);
create policy tc_read on task_comments for select to authenticated
  using (exists (select 1 from tasks t where t.id = task_id));
create policy te_read on task_events for select to authenticated
  using (exists (select 1 from tasks t where t.id = task_id));
create policy pr_read on purchase_requests for select to authenticated
  using (exists (select 1 from equipment_requests r where r.id = request_id));
create policy ere_read on equipment_request_events for select to authenticated
  using (exists (select 1 from equipment_requests r where r.id = request_id));
create policy oai_read on offboarding_access_items for select to authenticated
  using (exists (select 1 from offboardings o where o.id = offboarding_id));

revoke insert, update, delete on lifecycle_task_templates, task_comments, task_events, purchase_requests,
  equipment_request_events, offboarding_access_items from anon, authenticated;
insert into lifecycle_task_templates (position, stage, title, description, team, offset_days, priority, system_kind, requires_approval) values
  (1, 0, 'Collect employee information', 'Gather identity, bank and emergency contact details through the HR portal.', 'rh', -21, 'high', null, false),
  (2, 0, 'Prepare paperwork and employment contract', 'Draft the contract and administrative documents for signature.', 'rh', -18, 'high', null, false),
  (3, 0, 'Prepare new-hire training plan', 'Define the first-month training path and nominate an onboarding buddy.', 'manager', -10, 'medium', null, false),
  (4, 0, 'Order IT equipment', 'Completed automatically once every equipment request is assigned.', 'it', -14, 'high', 'equipment', false),
  (5, 1, 'Create employee accounts', 'Create the directory identity and mailbox. Completed from the onboarding file once IT confirms creation.', 'it', -2, 'urgent', 'account', false),
  (6, 1, 'Validate signed employment contract', 'Check the signed contract and file it in the employee record.', 'rh', 0, 'high', null, false),
  (7, 1, 'Assign access rights', 'Grant application and building access. Requires manager approval.', 'it', 0, 'high', null, true),
  (8, 1, 'Code of Conduct acknowledgement', 'Employee reads and acknowledges the FläktGroup Code of Conduct.', 'rh', 1, 'medium', null, false),
  (9, 1, 'Introduce employee to the team', 'Team welcome meeting and introduction to key contacts.', 'manager', 1, 'medium', null, false),
  (10, 2, 'Work environment and safety induction', 'Site tour, health & safety rules and workstation setup.', 'manager', 5, 'medium', null, false),
  (11, 2, 'Tools and software walkthrough', 'Hands-on session for the core tools and business applications.', 'it', 7, 'medium', null, false),
  (12, 2, 'Define job expectations', 'Agree on objectives, responsibilities and ways of working.', 'manager', 10, 'high', null, false),
  (13, 2, 'Schedule initial training', 'Book the mandatory induction and product training sessions.', 'rh', 14, 'medium', null, false),
  (14, 3, 'Team integration check-in', 'One-to-one check-in on integration and well-being.', 'manager', 30, 'medium', null, false),
  (15, 3, 'Skills training plan', 'Plan role-specific skills training for the next quarter.', 'rh', 60, 'low', null, false),
  (16, 3, 'Performance follow-up', 'First structured performance conversation.', 'manager', 90, 'medium', null, false),
  (17, 4, 'Induction review', 'Review the induction programme with the employee.', 'rh', 150, 'medium', null, false),
  (18, 4, 'Identify additional training needs', 'Capture further training needs and budget them.', 'manager', 165, 'low', null, false),
  (19, 4, 'Progress evaluation', 'End of probation / six-month evaluation.', 'manager', 180, 'high', null, false),
  (20, 5, 'Confirm initial training completed', 'Verify the induction curriculum is fully completed.', 'rh', 330, 'medium', null, false),
  (21, 5, 'Validate essential skills', 'Confirm the essential skills for the role are obtained.', 'manager', 350, 'medium', null, false),
  (22, 5, 'Relationship building review', 'Annual review of network, mentoring and collaboration.', 'manager', 365, 'low', null, false);

-- Private bucket for employee photos (skipped where Supabase Storage is absent).
do $$ begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Storage schema not available: create the private bucket employee-photos manually.';
    return;
  end if;
  insert into storage.buckets (id, name, public) values ('employee-photos', 'employee-photos', false)
  on conflict (id) do nothing;
  execute $p$ create policy employee_photos_read on storage.objects for select to authenticated
    using (bucket_id = 'employee-photos' and public.current_user_role() is not null) $p$;
  execute $p$ create policy employee_photos_write on storage.objects for insert to authenticated
    with check (bucket_id = 'employee-photos' and public.current_user_role() in ('rh', 'admin')) $p$;
end $$;
