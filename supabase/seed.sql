-- =====================================================================
-- seed.sql — Données de démo
-- À exécuter UNE SEULE FOIS, après schema.sql ET la création des 4 utilisateurs
-- (rh@demo.fr, it@demo.fr, manager@demo.fr, admin@demo.fr).
-- Les triggers de la base génèrent automatiquement dossiers, tâches,
-- notifications et historique.
-- =====================================================================

-- 1. Profils (rôles) ---------------------------------------------------
insert into profiles (id, email, full_name, role, timezone)
select u.id, u.email, v.full_name, v.role::user_role, 'Europe/Paris'
from auth.users u
join (values
  ('rh@demo.fr',      'Claire Rousseau',  'rh'),
  ('it@demo.fr',      'Karim Haddad',     'it'),
  ('manager@demo.fr', 'Antoine Lefèvre',  'manager'),
  ('admin@demo.fr',   'Sophie Marchand',  'admin')
) as v(email, full_name, role) on v.email = u.email
on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;

-- 2. Paramètres ----------------------------------------------------------
update app_settings set demo_offset_days = 0, mail_follow_days = 30, company_domain = 'demo.fr' where id = 1;

-- 3. Employés (→ onboarding + tâches + notifications générés par les triggers)
insert into employees (id, first_name, last_name, personal_email, department, job_title, start_date, manager_id, created_by)
select v.id::uuid, v.first_name, v.last_name, v.personal_email, v.department, v.job_title, v.start_date,
       (select id from profiles where role = 'manager' limit 1),
       (select id from profiles where role = 'rh' limit 1)
from (values
  -- Arrivées
  ('e0000000-0000-0000-0000-000000000001', 'Camille', 'Dubois',  'camille.dubois@gmail.com', 'Tech',      'Développeuse front-end',   app_today() + 14),
  ('e0000000-0000-0000-0000-000000000002', 'Lucas',   'Martin',  'lucas.martin@gmail.com',   'Marketing', 'Chargé de communication',  app_today() + 10),
  ('e0000000-0000-0000-0000-000000000003', 'Sarah',   'Benali',  'sarah.benali@gmail.com',   'Tech',      'Data analyst',             app_today() + 7),
  ('e0000000-0000-0000-0000-000000000004', 'Thomas',  'Leroy',   'thomas.leroy@gmail.com',   'Ventes',    'Commercial grands comptes', app_today() + 3),
  ('e0000000-0000-0000-0000-000000000005', 'Inès',    'Moreau',  'ines.moreau@gmail.com',    'Finance',   'Comptable',                app_today() - 20),
  -- Départs
  ('e0000000-0000-0000-0000-000000000006', 'Julien',  'Petit',   'julien.petit@gmail.com',   'Ventes',    'Responsable de secteur',   app_today() - 400),
  ('e0000000-0000-0000-0000-000000000007', 'Nadia',   'Chaoui',  'nadia.chaoui@gmail.com',   'Marketing', 'Community manager',        app_today() - 700),
  ('e0000000-0000-0000-0000-000000000008', 'Pierre',  'Garnier', 'pierre.garnier@gmail.com', 'Tech',      'Développeur back-end',     app_today() - 900)
) as v(id, first_name, last_name, personal_email, department, job_title, start_date);

-- 4. États des onboardings ------------------------------------------------
-- 1 : demande_rh (déjà en attente depuis 1 jour)
update onboardings set status_since = app_today() - 1
 where employee_id = 'e0000000-0000-0000-0000-000000000001';

-- 2 : vérification IT depuis 3 jours
update onboardings set status = 'verif_it', status_since = app_today() - 3
 where employee_id = 'e0000000-0000-0000-0000-000000000002';

-- 3 : vérification IT → demande d'investissement → pause automatique
update onboardings set status = 'verif_it', status_since = app_today() - 4
 where employee_id = 'e0000000-0000-0000-0000-000000000003';

insert into equipment_requests (onboarding_id, item, justification, estimated_cost)
select id, 'MacBook Pro 14" (M3)', 'Plus aucun portable adapté en stock pour un profil data.', 2190.00
from onboardings where employee_id = 'e0000000-0000-0000-0000-000000000003';

update onboardings set status_since = app_today() - 2
 where employee_id = 'e0000000-0000-0000-0000-000000000003';

-- 4 : en attente de validation du manager (tâches RH + IT terminées)
update onboardings set status = 'recap_manager', status_since = app_today() - 1
 where employee_id = 'e0000000-0000-0000-0000-000000000004';
update tasks set status = 'fait'
 where employee_id = 'e0000000-0000-0000-0000-000000000004' and assigned_role in ('rh', 'it');

-- 5 à 8 : onboarding terminé, toutes les tâches faites
update onboardings set status = 'termine', completed_at = now(), status_since = app_today() - 15
 where employee_id in ('e0000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000006',
                       'e0000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000008');
update tasks set status = 'fait'
 where workflow = 'onboarding'
   and employee_id in ('e0000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000006',
                       'e0000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000008');

-- 5. Départs ---------------------------------------------------------------
insert into offboardings (employee_id, departure_date, reason) values
  ('e0000000-0000-0000-0000-000000000006', app_today() + 10, 'Démission'),
  ('e0000000-0000-0000-0000-000000000007', app_today() - 5,  'Fin de CDD'),
  ('e0000000-0000-0000-0000-000000000008', app_today() - 35, 'Rupture conventionnelle');

-- 7 : suivi mail en cours
update offboardings
   set status = 'suivi_mail', status_since = departure_date, reminder_j7_sent = true, reminder_j1_sent = true
 where employee_id = 'e0000000-0000-0000-0000-000000000007';
update tasks set status = 'fait'
 where workflow = 'offboarding' and employee_id = 'e0000000-0000-0000-0000-000000000007'
   and assigned_role in ('rh', 'manager');

-- 8 : fermeture du compte à effectuer
update offboardings
   set status = 'fermeture_en_attente', status_since = mail_closure_date, reminder_j7_sent = true, reminder_j1_sent = true
 where employee_id = 'e0000000-0000-0000-0000-000000000008';
update tasks set status = 'fait'
 where workflow = 'offboarding' and employee_id = 'e0000000-0000-0000-0000-000000000008';

-- 6. Matériel ------------------------------------------------------------------
insert into equipment (type, label, serial_number, status, employee_id) values
  ('Ordinateur portable', 'Dell Latitude 5440',        'DL-0001', 'attribue', 'e0000000-0000-0000-0000-000000000008'),
  ('Téléphone',           'iPhone 13',                 'IP-0001', 'attribue', 'e0000000-0000-0000-0000-000000000008'),
  ('Ordinateur portable', 'MacBook Air 13" (M2)',      'MB-0001', 'attribue', 'e0000000-0000-0000-0000-000000000007'),
  ('Ordinateur portable', 'Dell Latitude 5440',        'DL-0002', 'attribue', 'e0000000-0000-0000-0000-000000000005'),
  ('Ordinateur portable', 'Dell Latitude 5440',        'DL-0003', 'attribue', 'e0000000-0000-0000-0000-000000000006'),
  ('Ordinateur portable', 'Dell Latitude 5440',        'DL-0004', 'en_stock', null),
  ('Ordinateur portable', 'Dell Latitude 5440',        'DL-0005', 'en_stock', null),
  ('Écran',               'Dell 24" P2422H',           'EC-0001', 'en_stock', null),
  ('Écran',               'Dell 24" P2422H',           'EC-0002', 'en_stock', null),
  ('Casque',              'Jabra Evolve2 40',          'CA-0001', 'en_stock', null),
  ('Ordinateur portable', 'MacBook Pro 14" (M3)',      'MB-0002', 'en_commande', null);

-- Fin : se connecter avec rh@demo.fr / it@demo.fr / manager@demo.fr / admin@demo.fr (Demo1234!)
