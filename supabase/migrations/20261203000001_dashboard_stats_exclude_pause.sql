-- onboardings_en_cours n'inclut plus les dossiers en_pause, comptés à part dans onboardings_en_pause.
create or replace view dashboard_stats with (security_invoker = true) as
select
  (select count(*) from onboardings  where status not in ('termine', 'en_pause'))         as onboardings_en_cours,
  (select count(*) from onboardings  where status = 'en_pause')                           as onboardings_en_pause,
  (select count(*) from onboardings  where status = 'termine')                            as onboardings_termines,
  (select count(*) from offboardings where status not in ('archive'))                     as offboardings_en_cours,
  (select count(*) from tasks where status <> 'fait' and due_date < app_today())          as taches_en_retard,
  (select count(*) from equipment_requests where status = 'en_attente')                   as demandes_investissement_en_attente,
  (select count(*) from employees where start_date between app_today() and app_today() + 7) as arrivees_7j,
  (select count(*) from employees where end_date   between app_today() and app_today() + 7) as departs_7j;
