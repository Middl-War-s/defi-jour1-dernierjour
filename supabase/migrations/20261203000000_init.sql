-- =====================================================================
-- schema.sql — Jour 1 → Dernier jour (Next.js + Vercel + Supabase)
-- À exécuter dans Supabase → SQL Editor, AVANT de créer les utilisateurs.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Types
-- ---------------------------------------------------------------------
create type user_role          as enum ('rh', 'it', 'manager', 'admin');
create type onboarding_status  as enum ('demande_rh', 'verif_it', 'creation_compte', 'recap_manager', 'termine', 'en_pause');
create type offboarding_status as enum ('depart_declare', 'suivi_mail', 'fermeture_en_attente', 'ferme', 'archive');
create type task_status        as enum ('a_faire', 'en_cours', 'fait');
create type equipment_status   as enum ('en_stock', 'attribue', 'en_commande', 'hors_service');
create type request_status     as enum ('en_attente', 'recu', 'annulee');
create type workflow_kind      as enum ('onboarding', 'offboarding');

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------
create table app_settings (
  id               int primary key default 1 check (id = 1),
  demo_offset_days int  not null default 0,          -- horloge de démo (bouton ⏩)
  mail_follow_days int  not null default 30,         -- durée de suivi de la boîte mail
  company_domain   text not null default 'demo.fr'
);
insert into app_settings (id) values (1);

create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text,
  role       user_role not null default 'manager',
  timezone   text not null default 'Europe/Paris',
  created_at timestamptz not null default now()
);

create table employees (
  id             uuid primary key default gen_random_uuid(),
  first_name     text not null,
  last_name      text not null,
  personal_email text,
  work_email     text unique,
  department     text not null,
  job_title      text,
  start_date     date not null,
  end_date       date,
  manager_id     uuid references profiles(id) on delete set null,
  created_by     uuid references profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index on employees (manager_id);

create table onboardings (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null unique references employees(id) on delete cascade,
  status       onboarding_status not null default 'demande_rh',
  paused_from  onboarding_status,                    -- état avant la pause
  status_since date not null default current_date,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table offboardings (
  id                uuid primary key default gen_random_uuid(),
  employee_id       uuid not null unique references employees(id) on delete cascade,
  status            offboarding_status not null default 'depart_declare',
  departure_date    date not null,
  mail_closure_date date,                            -- calculée : départ + N jours
  reason            text,
  reminder_j7_sent  boolean not null default false,
  reminder_j1_sent  boolean not null default false,
  status_since      date not null default current_date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table workflow_transitions (
  id           serial primary key,
  workflow     workflow_kind not null,
  from_status  text not null,
  to_status    text not null,
  allowed_role user_role not null,
  label        text not null,
  unique (workflow, from_status, to_status, allowed_role)
);

create table task_templates (
  id              serial primary key,
  workflow        workflow_kind not null,
  department      text,                              -- NULL = tous les départements
  title           text not null,
  description     text,
  assigned_role   user_role not null,
  due_offset_days int not null default 0,            -- vs date d'arrivée / de départ
  active          boolean not null default true
);

create table tasks (
  id             uuid primary key default gen_random_uuid(),
  workflow       workflow_kind not null,
  onboarding_id  uuid references onboardings(id)  on delete cascade,
  offboarding_id uuid references offboardings(id) on delete cascade,
  employee_id    uuid not null references employees(id) on delete cascade,
  template_id    int references task_templates(id) on delete set null,
  title          text not null,
  description    text,
  assigned_role  user_role not null,
  assignee_id    uuid references profiles(id) on delete set null,
  status         task_status not null default 'a_faire',
  due_date       date,
  completed_at   timestamptz,
  completed_by   uuid references profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  check (onboarding_id is not null or offboarding_id is not null)
);
create index on tasks (employee_id);
create index on tasks (assigned_role, status);

create table equipment (
  id            uuid primary key default gen_random_uuid(),
  type          text not null,
  label         text not null,
  serial_number text unique,
  status        equipment_status not null default 'en_stock',
  employee_id   uuid references employees(id) on delete set null,
  created_at    timestamptz not null default now()
);

create table equipment_requests (
  id             uuid primary key default gen_random_uuid(),
  onboarding_id  uuid not null references onboardings(id) on delete cascade,
  employee_id    uuid references employees(id) on delete cascade,
  item           text not null,
  justification  text,
  estimated_cost numeric(10,2),
  status         request_status not null default 'en_attente',
  requested_by   uuid references profiles(id) on delete set null default auth.uid(),
  received_at    timestamptz,
  created_at     timestamptz not null default now()
);

create table notifications (
  id                uuid primary key default gen_random_uuid(),
  recipient_id      uuid not null references profiles(id) on delete cascade,
  type              text not null,
  title             text not null,
  body              text,
  link              text,
  read_at           timestamptz,
  email_status      text not null default 'a_envoyer'
                    check (email_status in ('a_envoyer', 'envoye', 'erreur', 'non_requis')),
  email_preview_url text,
  email_sent_at     timestamptz,
  created_at        timestamptz not null default now()
);
create index on notifications (recipient_id, read_at);
create index on notifications (email_status) where email_status = 'a_envoyer';

create table activity_logs (
  id          bigserial primary key,
  employee_id uuid references employees(id) on delete set null,
  actor_id    uuid references profiles(id)  on delete set null,
  action      text not null,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index on activity_logs (employee_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3. Fonctions utilitaires
-- ---------------------------------------------------------------------
create or replace function app_today() returns date
language sql stable security definer set search_path = public as $$
  select current_date + coalesce((select demo_offset_days from app_settings where id = 1), 0)
$$;

create or replace function current_user_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function log_activity(p_employee uuid, p_action text, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into activity_logs (employee_id, actor_id, action, details)
  values (p_employee, auth.uid(), p_action, coalesce(p_details, '{}'));
end $$;

create or replace function notify_user(p_recipient uuid, p_type text, p_title text,
                                       p_body text default null, p_link text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_recipient is null then return; end if;
  insert into notifications (recipient_id, type, title, body, link)
  values (p_recipient, p_type, p_title, p_body, p_link);
end $$;

create or replace function notify_role(p_role user_role, p_type text, p_title text,
                                       p_body text default null, p_link text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (recipient_id, type, title, body, link)
  select id, p_type, p_title, p_body, p_link from profiles where role = p_role;
end $$;

-- Génération des tâches d'un dossier à partir des modèles
create or replace function generate_tasks(p_workflow workflow_kind, p_dossier uuid,
                                          p_employee uuid, p_department text, p_ref_date date)
returns void language plpgsql security definer set search_path = public as $$
declare v_manager uuid;
begin
  select manager_id into v_manager from employees where id = p_employee;
  insert into tasks (workflow, onboarding_id, offboarding_id, employee_id, template_id,
                     title, description, assigned_role, assignee_id, due_date)
  select p_workflow,
         case when p_workflow = 'onboarding'  then p_dossier end,
         case when p_workflow = 'offboarding' then p_dossier end,
         p_employee, t.id, t.title, t.description, t.assigned_role,
         case when t.assigned_role = 'manager' then v_manager end,
         p_ref_date + t.due_offset_days
  from task_templates t
  where t.workflow = p_workflow and t.active
    and (t.department is null or t.department = p_department);
end $$;

-- ---------------------------------------------------------------------
-- 4. Triggers « génériques »
-- ---------------------------------------------------------------------
-- updated_at + status_since (jours en attente) pour onboardings / offboardings
create or replace function touch_dossier() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status and new.status_since is not distinct from old.status_since then
    new.status_since := app_today();
  end if;
  return new;
end $$;

create trigger trg_onboardings_touch  before update on onboardings  for each row execute function touch_dossier();
create trigger trg_offboardings_touch before update on offboardings for each row execute function touch_dossier();

-- Profil créé automatiquement à la création d'un utilisateur Auth
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
          coalesce((new.raw_user_meta_data->>'role')::user_role, 'manager'))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();

-- ---------------------------------------------------------------------
-- 5. Employé créé → onboarding + tâches + notification RH
-- ---------------------------------------------------------------------
create or replace function employees_before_insert() returns trigger
language plpgsql as $$
begin
  if new.work_email is null then
    new.work_email :=
      translate(lower(new.first_name), 'àâäéèêëîïôöùûüç ', 'aaaeeeeiioouuuc-') || '.' ||
      translate(lower(new.last_name),  'àâäéèêëîïôöùûüç ', 'aaaeeeeiioouuuc-') || '@' ||
      (select company_domain from app_settings where id = 1);
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end $$;

create trigger trg_employees_before_insert before insert on employees
for each row execute function employees_before_insert();

create or replace function employees_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into onboardings (employee_id, status_since) values (new.id, app_today())
  returning id into v_id;

  perform generate_tasks('onboarding', v_id, new.id, new.department, new.start_date);

  perform notify_role('rh', 'onboarding',
    'Nouvelle arrivée : ' || new.first_name || ' ' || new.last_name,
    'Arrivée prévue le ' || to_char(new.start_date, 'DD/MM/YYYY') || ' — ' || new.department,
    '/onboardings/' || v_id);

  perform log_activity(new.id, 'employee_created',
    jsonb_build_object('name', new.first_name || ' ' || new.last_name, 'department', new.department));
  return new;
end $$;

create trigger trg_employees_after_insert after insert on employees
for each row execute function employees_after_insert();

-- ---------------------------------------------------------------------
-- 6. Demandes d'investissement : pause / reprise automatiques
-- ---------------------------------------------------------------------
create or replace function equipment_requests_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select employee_id into new.employee_id from onboardings where id = new.onboarding_id;
  new.status := 'en_attente';
  new.received_at := null;
  return new;
end $$;

create trigger trg_eqreq_before_insert before insert on equipment_requests
for each row execute function equipment_requests_before_insert();

create or replace function equipment_requests_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_emp employees%rowtype;
begin
  update onboardings
     set paused_from = status, status = 'en_pause'
   where id = new.onboarding_id and status not in ('en_pause', 'termine');

  select * into v_emp from employees where id = new.employee_id;

  perform notify_role('admin', 'investissement',
    'Demande d''investissement : ' || new.item,
    'Pour ' || v_emp.first_name || ' ' || v_emp.last_name ||
      coalesce(' — ' || new.estimated_cost || ' €', '') ||
      '. Le dossier est en pause jusqu''à réception du matériel.',
    '/onboardings/' || new.onboarding_id);

  perform log_activity(new.employee_id, 'equipment_requested',
    jsonb_build_object('item', new.item, 'cost', new.estimated_cost));
  return new;
end $$;

create trigger trg_eqreq_after_insert after insert on equipment_requests
for each row execute function equipment_requests_after_insert();

create or replace function equipment_requests_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ob onboardings%rowtype;
begin
  if old.status = 'en_attente' and new.status <> 'en_attente' then
    if new.status = 'recu' then new.received_at := now(); end if;

    perform log_activity(new.employee_id, 'equipment_' || new.status::text,
      jsonb_build_object('item', new.item));

    -- Reprise automatique s'il ne reste plus aucune demande en attente
    if not exists (select 1 from equipment_requests
                   where onboarding_id = new.onboarding_id and status = 'en_attente' and id <> new.id) then
      select * into v_ob from onboardings where id = new.onboarding_id for update;
      if v_ob.status = 'en_pause' then
        update onboardings
           set status = coalesce(paused_from, 'verif_it'), paused_from = null
         where id = new.onboarding_id;
        perform notify_role('it', 'reprise',
          'Dossier repris : matériel reçu (' || new.item || ')',
          'Le dossier d''onboarding est repris automatiquement.',
          '/onboardings/' || new.onboarding_id);
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger trg_eqreq_before_update before update on equipment_requests
for each row execute function equipment_requests_before_update();

-- ---------------------------------------------------------------------
-- 7. Tâches : horodatage + historique
-- ---------------------------------------------------------------------
create or replace function tasks_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'fait' and old.status <> 'fait' then
    new.completed_at := now();
    new.completed_by := auth.uid();
    perform log_activity(new.employee_id, 'task_done', jsonb_build_object('task', new.title));
  elsif new.status <> 'fait' and old.status = 'fait' then
    new.completed_at := null;
    new.completed_by := null;
    perform log_activity(new.employee_id, 'task_reopened', jsonb_build_object('task', new.title));
  end if;
  return new;
end $$;

create trigger trg_tasks_before_update before update on tasks
for each row execute function tasks_before_update();

-- ---------------------------------------------------------------------
-- 8. Transition d'onboarding (RPC)
-- ---------------------------------------------------------------------
create or replace function transition_onboarding(p_id uuid, p_to onboarding_status, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role  user_role := current_user_role();
  v_ob    onboardings%rowtype;
  v_emp   employees%rowtype;
  v_from  onboarding_status;
  v_done  int; v_total int; v_list text;
  r       record;
begin
  if v_role is null then raise exception 'Utilisateur non autorisé'; end if;

  select * into v_ob from onboardings where id = p_id for update;
  if not found then raise exception 'Dossier d''onboarding introuvable'; end if;
  select * into v_emp from employees where id = v_ob.employee_id;

  if v_role = 'manager' and v_emp.manager_id is distinct from auth.uid() then
    raise exception 'Ce dossier n''appartient pas à votre équipe';
  end if;

  if p_to = 'creation_compte'
     and exists (select 1 from equipment_requests where onboarding_id = p_id and status = 'en_attente') then
    raise exception 'Création de compte impossible : du matériel est encore en attente';
  end if;

  if v_ob.status = 'en_pause' then
    raise exception 'Dossier en pause : en attente de la réception du matériel';
  end if;

  if not exists (select 1 from workflow_transitions
                 where workflow = 'onboarding' and from_status = v_ob.status::text
                   and to_status = p_to::text and allowed_role = v_role) then
    raise exception 'Transition % → % non autorisée pour le rôle %', v_ob.status, p_to, v_role;
  end if;

  v_from := v_ob.status;
  update onboardings
     set status = p_to,
         completed_at = case when p_to = 'termine' then now() else completed_at end
   where id = p_id;

  perform log_activity(v_emp.id, 'onboarding_transition',
    jsonb_build_object('from', v_from, 'to', p_to, 'note', p_note));

  if p_to = 'recap_manager' then
    select count(*) filter (where status = 'fait'), count(*),
           coalesce(string_agg(title, ', ' order by created_at, title) filter (where status = 'fait'), 'aucune')
      into v_done, v_total, v_list
      from tasks where onboarding_id = p_id;

    perform notify_user(v_emp.manager_id, 'recap',
      'Récapitulatif : ' || v_emp.first_name || ' ' || v_emp.last_name || ' est prêt(e)',
      'Adresse e-mail : ' || coalesce(v_emp.work_email, 'non créée') ||
      '. Tâches terminées (' || v_done || '/' || v_total || ') : ' || v_list || '.',
      '/onboardings/' || p_id);
  elsif p_to = 'termine' then
    perform notify_role('rh', 'onboarding',
      'Onboarding terminé : ' || v_emp.first_name || ' ' || v_emp.last_name,
      'Le manager a confirmé l''accueil.', '/onboardings/' || p_id);
  else
    -- Prévenir ceux qui doivent agir ensuite
    for r in select distinct allowed_role from workflow_transitions
             where workflow = 'onboarding' and from_status = p_to::text and allowed_role <> 'admin'
    loop
      if r.allowed_role = 'manager' then
        perform notify_user(v_emp.manager_id, 'action',
          'À vous : ' || v_emp.first_name || ' ' || v_emp.last_name, null, '/onboardings/' || p_id);
      else
        perform notify_role(r.allowed_role, 'action',
          'À traiter : ' || v_emp.first_name || ' ' || v_emp.last_name,
          'Le dossier est passé à l''étape « ' || p_to || ' ».', '/onboardings/' || p_id);
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 9. Offboarding : création, transitions, horloge
-- ---------------------------------------------------------------------
create or replace function offboardings_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.status            := 'depart_declare';
  new.mail_closure_date := new.departure_date + (select mail_follow_days from app_settings where id = 1);
  new.reminder_j7_sent  := false;
  new.reminder_j1_sent  := false;
  new.status_since      := app_today();
  return new;
end $$;

create trigger trg_offboardings_before_insert before insert on offboardings
for each row execute function offboardings_before_insert();

create or replace function offboardings_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_emp employees%rowtype;
begin
  select * into v_emp from employees where id = new.employee_id;
  update employees set end_date = new.departure_date where id = new.employee_id;

  perform generate_tasks('offboarding', new.id, v_emp.id, v_emp.department, new.departure_date);

  perform notify_role('it', 'offboarding',
    'Départ déclaré : ' || v_emp.first_name || ' ' || v_emp.last_name,
    'Départ le ' || to_char(new.departure_date, 'DD/MM/YYYY') ||
    '. Boîte mail à suivre jusqu''au ' || to_char(new.mail_closure_date, 'DD/MM/YYYY') || '.',
    '/offboardings/' || new.id);

  perform notify_user(v_emp.manager_id, 'offboarding',
    'Départ de ' || v_emp.first_name || ' ' || v_emp.last_name || ' : qui surveille la boîte mail ?',
    'Départ le ' || to_char(new.departure_date, 'DD/MM/YYYY') ||
    '. Merci de désigner une personne pour surveiller la boîte jusqu''au ' ||
    to_char(new.mail_closure_date, 'DD/MM/YYYY') || '.',
    '/offboardings/' || new.id);

  perform log_activity(v_emp.id, 'offboarding_declared',
    jsonb_build_object('departure_date', new.departure_date, 'mail_closure_date', new.mail_closure_date));
  return new;
end $$;

create trigger trg_offboardings_after_insert after insert on offboardings
for each row execute function offboardings_after_insert();

create or replace function transition_offboarding(p_id uuid, p_to offboarding_status, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role user_role := current_user_role();
  v_off  offboardings%rowtype;
  v_emp  employees%rowtype;
  v_from offboarding_status;
  r      record;
begin
  if v_role is null then raise exception 'Utilisateur non autorisé'; end if;

  select * into v_off from offboardings where id = p_id for update;
  if not found then raise exception 'Dossier de départ introuvable'; end if;
  select * into v_emp from employees where id = v_off.employee_id;

  if v_role = 'manager' and v_emp.manager_id is distinct from auth.uid() then
    raise exception 'Ce dossier n''appartient pas à votre équipe';
  end if;

  if p_to = 'ferme' and v_off.status in ('depart_declare', 'suivi_mail') then
    raise exception 'Fermeture impossible avant la fin du suivi mail (prévue le %)',
      to_char(v_off.mail_closure_date, 'DD/MM/YYYY');
  end if;

  if not exists (select 1 from workflow_transitions
                 where workflow = 'offboarding' and from_status = v_off.status::text
                   and to_status = p_to::text and allowed_role = v_role) then
    raise exception 'Transition % → % non autorisée pour le rôle %', v_off.status, p_to, v_role;
  end if;

  if p_to = 'ferme' and app_today() < v_off.mail_closure_date then
    raise exception 'Fermeture impossible avant la fin du suivi mail (prévue le %)',
      to_char(v_off.mail_closure_date, 'DD/MM/YYYY');
  end if;

  v_from := v_off.status;
  update offboardings set status = p_to where id = p_id;

  if p_to = 'ferme' then
    -- Le matériel revient en stock
    update equipment set status = 'en_stock', employee_id = null where employee_id = v_emp.id;
  end if;

  perform log_activity(v_emp.id, 'offboarding_transition',
    jsonb_build_object('from', v_from, 'to', p_to, 'note', p_note));

  for r in select distinct allowed_role from workflow_transitions
           where workflow = 'offboarding' and from_status = p_to::text and allowed_role <> 'admin'
  loop
    perform notify_role(r.allowed_role, 'action',
      'À traiter : départ de ' || v_emp.first_name || ' ' || v_emp.last_name,
      'Le dossier est passé à l''étape « ' || p_to || ' ».', '/offboardings/' || p_id);
  end loop;
end $$;

-- Horloge : transitions automatiques + rappels (appelée par pg_cron et par le bouton démo)
create or replace function process_clock() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_today date := app_today();
  r record;
  n_suivi int := 0; n_fermeture int := 0; n_rappels int := 0;
begin
  -- Rappels J-7 et J-1 (IT + manager)
  for r in select o.id, o.departure_date, o.reminder_j7_sent, o.reminder_j1_sent,
                  e.id as emp_id, e.first_name, e.last_name, e.manager_id
           from offboardings o join employees e on e.id = o.employee_id
           where o.status = 'depart_declare' and o.departure_date > v_today
  loop
    if r.departure_date - v_today <= 7 and not r.reminder_j7_sent then
      perform notify_role('it', 'rappel', 'Rappel J-7 : départ de ' || r.first_name || ' ' || r.last_name,
        'Départ le ' || to_char(r.departure_date, 'DD/MM/YYYY'), '/offboardings/' || r.id);
      perform notify_user(r.manager_id, 'rappel', 'Rappel J-7 : départ de ' || r.first_name || ' ' || r.last_name,
        'Départ le ' || to_char(r.departure_date, 'DD/MM/YYYY'), '/offboardings/' || r.id);
      update offboardings set reminder_j7_sent = true where id = r.id;
      n_rappels := n_rappels + 1;
    end if;
    if r.departure_date - v_today <= 1 and not r.reminder_j1_sent then
      perform notify_role('it', 'rappel', 'Rappel J-1 : départ de ' || r.first_name || ' ' || r.last_name,
        'Départ demain.', '/offboardings/' || r.id);
      perform notify_user(r.manager_id, 'rappel', 'Rappel J-1 : départ de ' || r.first_name || ' ' || r.last_name,
        'Départ demain.', '/offboardings/' || r.id);
      update offboardings set reminder_j1_sent = true where id = r.id;
      n_rappels := n_rappels + 1;
    end if;
  end loop;

  -- Jour J : départ_declare → suivi_mail
  for r in select o.id, o.mail_closure_date, e.id as emp_id, e.first_name, e.last_name, e.manager_id
           from offboardings o join employees e on e.id = o.employee_id
           where o.status = 'depart_declare' and o.departure_date <= v_today
  loop
    update offboardings set status = 'suivi_mail' where id = r.id;
    perform log_activity(r.emp_id, 'offboarding_auto', jsonb_build_object('to', 'suivi_mail'));
    perform notify_user(r.manager_id, 'offboarding',
      'Suivi mail démarré : ' || r.first_name || ' ' || r.last_name,
      'Boîte à surveiller jusqu''au ' || to_char(r.mail_closure_date, 'DD/MM/YYYY'), '/offboardings/' || r.id);
    n_suivi := n_suivi + 1;
  end loop;

  -- Fin du suivi : suivi_mail → fermeture_en_attente
  for r in select o.id, e.id as emp_id, e.first_name, e.last_name
           from offboardings o join employees e on e.id = o.employee_id
           where o.status = 'suivi_mail' and o.mail_closure_date <= v_today
  loop
    update offboardings set status = 'fermeture_en_attente' where id = r.id;
    perform log_activity(r.emp_id, 'offboarding_auto', jsonb_build_object('to', 'fermeture_en_attente'));
    perform notify_role('it', 'action',
      'Fermeture du compte à effectuer : ' || r.first_name || ' ' || r.last_name,
      'Le suivi de la boîte mail est terminé.', '/offboardings/' || r.id);
    n_fermeture := n_fermeture + 1;
  end loop;

  return jsonb_build_object('date', v_today, 'passes_en_suivi_mail', n_suivi,
                            'fermetures_en_attente', n_fermeture, 'rappels_envoyes', n_rappels);
end $$;

-- Bouton démo « ⏩ +7 jours » (ouvert à tout utilisateur connecté pour la démo ;
-- remplacer par un contrôle de rôle = 'admin' en production)
create or replace function advance_clock(p_days int default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Non authentifié'; end if;
  if p_days < 0 or p_days > 365 then raise exception 'Nombre de jours invalide'; end if;
  update app_settings set demo_offset_days = demo_offset_days + p_days where id = 1;
  return process_clock();
end $$;

-- ---------------------------------------------------------------------
-- 10. Vues (security_invoker : la RLS s'applique à l'utilisateur connecté)
-- ---------------------------------------------------------------------
create view dashboard_stats with (security_invoker = true) as
select
  (select count(*) from onboardings  where status not in ('termine'))                     as onboardings_en_cours,
  (select count(*) from onboardings  where status = 'en_pause')                           as onboardings_en_pause,
  (select count(*) from onboardings  where status = 'termine')                            as onboardings_termines,
  (select count(*) from offboardings where status not in ('archive'))                     as offboardings_en_cours,
  (select count(*) from tasks where status <> 'fait' and due_date < app_today())          as taches_en_retard,
  (select count(*) from equipment_requests where status = 'en_attente')                   as demandes_investissement_en_attente,
  (select count(*) from employees where start_date between app_today() and app_today() + 7) as arrivees_7j,
  (select count(*) from employees where end_date   between app_today() and app_today() + 7) as departs_7j;

create view workflow_board with (security_invoker = true) as
select 'onboarding'::text as workflow, o.id as dossier_id, e.id as employee_id,
       e.first_name || ' ' || e.last_name as employee_name, e.department, e.manager_id,
       o.status::text as status,
       case when o.status = 'en_pause' then 'it'
            else coalesce((select t.allowed_role::text from workflow_transitions t
                           where t.workflow = 'onboarding' and t.from_status = o.status::text
                             and t.allowed_role <> 'admin' limit 1), 'systeme') end as bloque_par,
       greatest(app_today() - o.status_since, 0) as jours_en_attente,
       o.status_since
from onboardings o join employees e on e.id = o.employee_id
where o.status <> 'termine'
union all
select 'offboarding', f.id, e.id, e.first_name || ' ' || e.last_name, e.department, e.manager_id,
       f.status::text,
       coalesce((select t.allowed_role::text from workflow_transitions t
                 where t.workflow = 'offboarding' and t.from_status = f.status::text
                   and t.allowed_role <> 'admin' limit 1), 'systeme'),
       greatest(app_today() - f.status_since, 0),
       f.status_since
from offboardings f join employees e on e.id = f.employee_id
where f.status <> 'archive';

create view my_tasks with (security_invoker = true) as
select t.id, t.title, t.description, t.workflow, t.status, t.due_date,
       (t.due_date < app_today()) as en_retard,
       t.assigned_role, e.id as employee_id,
       e.first_name || ' ' || e.last_name as employee_name, e.department
from tasks t join employees e on e.id = t.employee_id
where t.status <> 'fait'
  and (t.assignee_id = auth.uid() or t.assigned_role = current_user_role() or current_user_role() = 'admin');

-- ---------------------------------------------------------------------
-- 11. Sécurité (RLS)
-- ---------------------------------------------------------------------
alter table app_settings         enable row level security;
alter table profiles             enable row level security;
alter table employees            enable row level security;
alter table onboardings          enable row level security;
alter table offboardings         enable row level security;
alter table workflow_transitions enable row level security;
alter table task_templates       enable row level security;
alter table tasks                enable row level security;
alter table equipment            enable row level security;
alter table equipment_requests   enable row level security;
alter table notifications        enable row level security;
alter table activity_logs        enable row level security;

-- Référentiels
create policy settings_read  on app_settings         for select to authenticated using (true);
create policy settings_admin on app_settings         for update to authenticated
  using (current_user_role() = 'admin') with check (current_user_role() = 'admin');
create policy trans_read     on workflow_transitions for select to authenticated using (true);
create policy tpl_read       on task_templates       for select to authenticated using (true);
create policy tpl_admin      on task_templates       for all    to authenticated
  using (current_user_role() = 'admin') with check (current_user_role() = 'admin');

-- Profils
create policy profiles_read on profiles for select to authenticated using (true);
create policy profiles_self on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on profiles from authenticated;
grant  update (full_name, timezone) on profiles to authenticated;

-- Employés : RH / IT / admin voient tout, un manager voit son équipe
create policy emp_read on employees for select to authenticated
  using (current_user_role() in ('rh', 'it', 'admin') or manager_id = auth.uid());
create policy emp_insert on employees for insert to authenticated
  with check (current_user_role() in ('rh', 'admin'));
create policy emp_update on employees for update to authenticated
  using (current_user_role() in ('rh', 'admin')) with check (current_user_role() in ('rh', 'admin'));
create policy emp_delete on employees for delete to authenticated
  using (current_user_role() = 'admin');

-- Dossiers (visibles si l'employé est visible ; modifiés uniquement via les RPC)
create policy onb_read on onboardings for select to authenticated
  using (exists (select 1 from employees e where e.id = employee_id));
create policy off_read on offboardings for select to authenticated
  using (exists (select 1 from employees e where e.id = employee_id));
create policy off_insert on offboardings for insert to authenticated
  with check (current_user_role() in ('rh', 'manager', 'admin')
              and exists (select 1 from employees e where e.id = employee_id));

-- Tâches : lecture selon l'employé, mise à jour du statut par le rôle concerné
create policy tasks_read on tasks for select to authenticated
  using (exists (select 1 from employees e where e.id = employee_id));
create policy tasks_update on tasks for update to authenticated
  using (exists (select 1 from employees e where e.id = employee_id)
         and (assigned_role = current_user_role() or assignee_id = auth.uid() or current_user_role() = 'admin'))
  with check (true);
revoke update on tasks from authenticated;
grant  update (status, assignee_id) on tasks to authenticated;

-- Matériel
create policy eq_read on equipment for select to authenticated
  using (current_user_role() in ('rh', 'it', 'admin')
         or exists (select 1 from employees e where e.id = employee_id));
create policy eq_write on equipment for all to authenticated
  using (current_user_role() in ('it', 'admin')) with check (current_user_role() in ('it', 'admin'));

create policy eqreq_read on equipment_requests for select to authenticated
  using (exists (select 1 from employees e where e.id = employee_id));
create policy eqreq_insert on equipment_requests for insert to authenticated
  with check (current_user_role() in ('it', 'rh', 'admin')
              and exists (select 1 from onboardings o where o.id = onboarding_id));
create policy eqreq_update on equipment_requests for update to authenticated
  using (current_user_role() in ('it', 'admin')) with check (current_user_role() in ('it', 'admin'));
revoke update on equipment_requests from authenticated;
grant  update (status) on equipment_requests to authenticated;

-- Notifications : chacun les siennes
create policy notif_read   on notifications for select to authenticated using (recipient_id = auth.uid());
create policy notif_update on notifications for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
revoke update on notifications from authenticated;
grant  update (read_at) on notifications to authenticated;

-- Journal : lecture seule (écrit uniquement par les fonctions de la base)
create policy logs_read on activity_logs for select to authenticated
  using (current_user_role() = 'admin'
         or exists (select 1 from employees e where e.id = employee_id));
revoke insert, update, delete on activity_logs from authenticated, anon;

-- Fonctions internes : non appelables depuis le client
revoke execute on function log_activity(uuid, text, jsonb)                      from public, anon, authenticated;
revoke execute on function notify_user(uuid, text, text, text, text)            from public, anon, authenticated;
revoke execute on function notify_role(user_role, text, text, text, text)       from public, anon, authenticated;
revoke execute on function generate_tasks(workflow_kind, uuid, uuid, text, date) from public, anon, authenticated;
revoke execute on function process_clock()                                      from public, anon, authenticated;
-- RPC exposées
revoke execute on function transition_onboarding(uuid, onboarding_status, text)   from public, anon;
revoke execute on function transition_offboarding(uuid, offboarding_status, text) from public, anon;
revoke execute on function advance_clock(int)                                     from public, anon;
grant  execute on function transition_onboarding(uuid, onboarding_status, text)   to authenticated;
grant  execute on function transition_offboarding(uuid, offboarding_status, text) to authenticated;
grant  execute on function advance_clock(int)                                     to authenticated;

-- ---------------------------------------------------------------------
-- 12. Temps réel (cloche de notifications)
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table notifications;
exception when others then
  raise notice 'Publication supabase_realtime indisponible : activez le Realtime sur la table notifications.';
end $$;

-- ---------------------------------------------------------------------
-- 13. Données de référence : workflows et modèles de tâches
-- ---------------------------------------------------------------------
insert into workflow_transitions (workflow, from_status, to_status, allowed_role, label) values
  ('onboarding',  'demande_rh',           'verif_it',             'rh',      'Valider la demande'),
  ('onboarding',  'verif_it',             'creation_compte',      'it',      'Matériel vérifié'),
  ('onboarding',  'creation_compte',      'recap_manager',        'it',      'Compte créé — envoyer le récapitulatif'),
  ('onboarding',  'recap_manager',        'termine',              'manager', 'Confirmer l''accueil'),
  ('offboarding', 'fermeture_en_attente', 'ferme',                'it',      'Fermer le compte'),
  ('offboarding', 'ferme',                'archive',              'rh',      'Archiver le dossier');

-- L'admin peut effectuer toutes les transitions manuelles
insert into workflow_transitions (workflow, from_status, to_status, allowed_role, label)
select workflow, from_status, to_status, 'admin', label
from workflow_transitions where allowed_role <> 'admin';

insert into task_templates (workflow, department, title, description, assigned_role, due_offset_days) values
  -- Onboarding : socle commun
  ('onboarding', null, 'Préparer le contrat et les documents administratifs', 'Contrat, mutuelle, RIB, pièce d''identité.', 'rh', -7),
  ('onboarding', null, 'Commander et préparer le poste de travail',           'Ordinateur, écran, accessoires.',            'it', -5),
  ('onboarding', null, 'Créer le compte e-mail et les accès de base',         'Messagerie, SSO, VPN.',                      'it', -2),
  ('onboarding', null, 'Organiser l''accueil et le parcours d''intégration',  'Planning de la première semaine.',           'manager', 0),
  -- Onboarding : par département
  ('onboarding', 'Tech',      'Configurer les accès GitHub et l''environnement de développement', null, 'it', 0),
  ('onboarding', 'Tech',      'Désigner un parrain technique',                                   null, 'manager', -3),
  ('onboarding', 'Marketing', 'Donner accès aux outils (CMS, analytics, design)',                null, 'it', 0),
  ('onboarding', 'Marketing', 'Présenter les marques et la charte graphique',                    null, 'manager', 1),
  ('onboarding', 'Ventes',    'Créer le compte CRM',                                             null, 'it', 0),
  ('onboarding', 'Ventes',    'Planifier la formation commerciale',                              null, 'manager', 2),
  ('onboarding', 'Finance',   'Configurer les droits ERP et bancaires',                          null, 'it', 0),
  ('onboarding', 'Finance',   'Présenter le calendrier de clôture',                              null, 'manager', 2),
  -- Offboarding
  ('offboarding', null, 'Entretien de départ',                                      null, 'rh', -3),
  ('offboarding', null, 'Transférer les dossiers et responsabilités',               null, 'manager', -5),
  ('offboarding', null, 'Désactiver les accès applicatifs (SSO, VPN, outils)',      null, 'it', 0),
  ('offboarding', null, 'Récupérer le matériel',                                    null, 'it', 0),
  ('offboarding', null, 'Configurer la réponse automatique et la redirection des e-mails', null, 'it', 0),
  ('offboarding', null, 'Préparer le solde de tout compte',                         null, 'rh', 0);

-- ---------------------------------------------------------------------
-- 14. Rappels automatiques (optionnel)
-- Activer l'extension pg_cron (Database → Extensions), puis décommenter :
-- ---------------------------------------------------------------------
-- select cron.schedule('process-clock-daily', '0 6 * * *', $$ select public.process_clock() $$);
