# Défi Jour 1 → Dernier Jour

Projet collaboratif · Base de données (Next.js + Vercel + Supabase).

## Installation (10 min)

1. Créer le projet sur supabase.com → **SQL Editor** → coller et exécuter `schema.sql`.
2. **Authentication → Users → Add user** (cocher *Auto Confirm User*) :
   `rh@demo.fr`, `it@demo.fr`, `manager@demo.fr`, `admin@demo.fr` — mot de passe `Demo1234!`
3. **SQL Editor** → exécuter `seed.sql`.
4. **Authentication → Providers → Email** : désactiver *Allow new users to sign up* (comptes créés par l'admin uniquement).
5. Générer les types TypeScript :
   `npx supabase gen types typescript --project-id <ID> > types/database.ts`

## Schéma

```mermaid
erDiagram
  PROFILES ||--o{ EMPLOYEES : "manage (manager_id)"
  EMPLOYEES ||--|| ONBOARDINGS : "a un"
  EMPLOYEES ||--o| OFFBOARDINGS : "a un"
  ONBOARDINGS ||--o{ TASKS : "génère"
  OFFBOARDINGS ||--o{ TASKS : "génère"
  ONBOARDINGS ||--o{ EQUIPMENT_REQUESTS : "demande d'investissement"
  EMPLOYEES ||--o{ EQUIPMENT : "attribué à"
  PROFILES ||--o{ NOTIFICATIONS : "reçoit"
  EMPLOYEES ||--o{ ACTIVITY_LOGS : "historique"
  TASK_TEMPLATES ||..o{ TASKS : "modèle"
  WORKFLOW_TRANSITIONS ||..o{ ONBOARDINGS : "règles"
```

| Table | Rôle |
|---|---|
| `profiles` | Utilisateurs de l'app (lié à `auth.users`) + rôle `rh / it / manager / admin` + fuseau horaire |
| `employees` | Les personnes qui arrivent / partent |
| `onboardings` | 1 dossier d'arrivée par employé, **créé automatiquement** |
| `offboardings` | Dossier de départ, `mail_closure_date` calculée (départ + N jours) |
| `workflow_transitions` | Qui peut passer de quel état à quel état (+ texte du bouton) |
| `task_templates` → `tasks` | Checklist générée automatiquement par département |
| `equipment` / `equipment_requests` | Stock + demandes d'investissement |
| `notifications` | Boîte de réception de chaque utilisateur (temps réel) |
| `activity_logs` | Qui a fait quoi et quand (écrit uniquement par la base) |
| `app_settings` | Horloge de démo, durée de suivi mail |

**Vues :** `dashboard_stats` (cartes), `workflow_board` (« Qui bloque ? »), `my_tasks` (« Mes actions »).

## Flux

```
Onboarding : demande_rh ─RH→ verif_it ─IT→ creation_compte ─IT→ recap_manager ─Manager→ termine
                               │  ▲
          demande d'investissement │  matériel reçu (automatique)
                               ▼  │
                             en_pause

Offboarding : depart_declare ─(auto le jour J)→ suivi_mail ─(auto J+30)→ fermeture_en_attente ─IT→ ferme ─RH→ archive
              rappels J-7 et J-1 à IT + manager
```

## Ce qui est automatique (dans la base)

- Créer un employé → dossier d'onboarding + 6 tâches + notification RH
- Créer une demande d'investissement → **pause automatique** + notification admin
- Matériel reçu → **reprise automatique** + notification IT
- Passage à `recap_manager` → le manager reçoit le **récapitulatif** (adresse + tâches faites)
- Déclarer un départ → tâches + notifications IT et manager (« qui surveille la boîte ? »)
- Fermeture du compte → le matériel revient en stock
- Chaque action → ligne dans `activity_logs`
- La base **refuse** : création de compte si matériel en attente, fermeture avant la fin du suivi mail, toute transition non autorisée pour le rôle

## Côté Next.js

```bash
npm i @supabase/supabase-js @supabase/ssr
```

```ts
// Lire (la RLS filtre selon le rôle connecté)
const { data: stats } = await supabase.from('dashboard_stats').select().single()
const { data: board } = await supabase.from('workflow_board').select().order('jours_en_attente', { ascending: false })
const { data: todo }  = await supabase.from('my_tasks').select().order('due_date')

// Boutons d'action : les transitions possibles pour le rôle courant
const { data: actions } = await supabase.from('workflow_transitions')
  .select('to_status,label').eq('workflow', 'onboarding').eq('from_status', dossier.status).eq('allowed_role', role)

// Faire avancer un dossier (erreur claire si interdit)
const { error } = await supabase.rpc('transition_onboarding', { p_id, p_to: 'verif_it', p_note: null })
await supabase.rpc('transition_offboarding', { p_id, p_to: 'ferme' })

// Bouton démo « ⏩ +7 jours »
const { data } = await supabase.rpc('advance_clock', { p_days: 7 })

// Cocher une tâche
await supabase.from('tasks').update({ status: 'fait' }).eq('id', taskId)

// Cloche en temps réel
supabase.channel('notifs').on('postgres_changes',
  { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` },
  (p) => setNotifs((n) => [p.new, ...n])).subscribe()
```

**Rappels automatiques :** dans Supabase, activer l'extension `pg_cron` et exécuter la ligne commentée à la fin de `schema.sql` (Vercel Cron en plan Hobby ne tourne qu'une fois par jour). Pour la démo, le bouton ⏩ suffit.

**E-mails :** route `app/api/emails/route.ts` (clé `SUPABASE_SERVICE_ROLE_KEY`, jamais côté client) qui lit
`notifications where email_status = 'a_envoyer'`, envoie via Nodemailer + Ethereal, puis enregistre `email_status = 'envoye'` et `email_preview_url`.
Le destinataire est l'e-mail du compte `auth.users` correspondant à `recipient_id`.
La route exige le header `Authorization: Bearer <CRON_SECRET>` :

```powershell
Invoke-RestMethod -Method Post http://localhost:3000/api/emails -Headers @{ Authorization = "Bearer $env:CRON_SECRET" }
```
