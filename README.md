<div align="center">

# Jour 1 → Dernier jour

**Gestion du cycle de vie des comptes professionnels**

![Next.js](https://img.shields.io/badge/Frontend-Next.js-000000?logo=nextdotjs)
![Supabase](https://img.shields.io/badge/Backend-Supabase-3ECF8E?logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Déploiement-Vercel-000000?logo=vercel)

[Installation](#installation-10-min) · [Modèle de données](#modèle-de-données) · [Workflows](#workflows) · [Interface utilisateur](#interface-utilisateur) · [Intégration Next.js](#intégration-nextjs)

</div>

---

## Périmètre fonctionnel

L'application permet aux RH, au service IT, aux managers et aux administrateurs de suivre l'arrivée et le départ des employés.

> [!IMPORTANT]
> L'application **ne crée pas directement les comptes informatiques professionnels**. Le service IT réalise cette opération en dehors de l'application, puis confirme sa réalisation dans le dossier. Les comptes Supabase des acteurs de l'application (`profiles`) sont distincts des employés suivis (`employees`). Le même principe de suivi s'applique à la fermeture du compte professionnel.

| RH | IT | Manager | Admin |
|---|---|---|---|
| Demandes d'arrivée et départs | Vérifications, confirmation de création et fermeture | Récapitulatif et suivi | Administration et notifications d'investissement |

---

## Installation (10 min)

1. Créer le projet sur supabase.com → **SQL Editor** → coller et exécuter `schema.sql`.
2. **Authentication → Users → Add user** (cocher *Auto Confirm User*) :

   | Rôle | Adresse de démonstration |
   |---|---|
   | RH | `rh@demo.fr` |
   | IT | `it@demo.fr` |
   | Manager | `manager@demo.fr` |
   | Admin | `admin@demo.fr` |

   Mot de passe de démonstration initial : `Demo1234!` (uniquement pour un environnement local isolé ; utiliser des mots de passe distincts pour tout déploiement public).
3. **SQL Editor** → exécuter `seed.sql`.
4. **Authentication → Providers → Email** : désactiver *Allow new users to sign up* (comptes créés par l'admin uniquement).
5. Générer les types TypeScript :
   `npx supabase gen types typescript --project-id <ID> > src/types/database.ts`

---

## Modèle de données

### Relations entre les tables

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

### Dictionnaire des tables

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

---

## Workflows

### 1. Onboarding — arrivée

```mermaid
flowchart TD
    A[demande_rh] -->|RH| B[verif_it]
    B -->|IT : matériel disponible| C[creation_compte]
    B -->|Demande d'investissement| P[en_pause]
    P -->|Matériel reçu : automatique| B
    C -->|IT : création externe confirmée| D[recap_manager]
    D -->|Manager| E[termine]
    classDef pending fill:#fff4d6,stroke:#b7791f,color:#513600
    classDef done fill:#dcfce7,stroke:#15803d,color:#14532d
    class P pending
    class E done
```

### 2. Offboarding — départ

```mermaid
flowchart TD
    A[depart_declare] -->|Automatique : jour J| B[suivi_mail]
    B -->|Automatique : J+30 par défaut| C[fermeture_en_attente]
    C -->|IT : fermeture confirmée| D[ferme]
    D -->|RH| E[archive]
    R[Rappels J-7 et J-1 à IT et manager] -.-> C
    classDef pending fill:#fff4d6,stroke:#b7791f,color:#513600
    classDef done fill:#dcfce7,stroke:#15803d,color:#14532d
    class C pending
    class D,E done
```

La durée du suivi de messagerie est paramétrable via `app_settings` ; le flux initial retient 30 jours. Les rappels J-7 et J-1 précèdent la fermeture prévue.

---

## Automatisation et règles métier

### Actions automatiques (dans la base)

- Créer un employé → dossier d'onboarding + 6 tâches + notification RH
- Créer une demande d'investissement → **pause automatique** + notification admin
- Matériel reçu → **reprise automatique** + notification IT
- Passage à `recap_manager` → le manager reçoit le **récapitulatif** (adresse + tâches faites)
- Déclarer un départ → tâches + notifications IT et manager (« qui surveille la boîte ? »)
- Fermeture du compte → le matériel revient en stock
- Chaque action → ligne dans `activity_logs`

### Contrôles de la base

> [!NOTE]
> La base refuse la validation de création du compte si du matériel est en attente, la validation de fermeture avant la fin du suivi mail et toute transition non autorisée pour le rôle.

---

## Interface utilisateur

*Proposition de présentation des fonctionnalités déjà définies, sans ajout de règles métier.*

### Tableau de bord

| Zone | Source | Présentation |
|---|---|---|
| Cartes de synthèse | `dashboard_stats` | Indicateurs lisibles en un coup d'œil |
| Qui bloque ? | `workflow_board` | Dossiers, statut, responsable et durée d'attente |
| Mes actions | `my_tasks` | Checklist des tâches classées par échéance |
| Notifications | `notifications` | Cloche et boîte de réception en temps réel |
| Historique du dossier | `activity_logs` | Chronologie des actions |

### Fiche d'un dossier

```text
┌──────────────────────────────────────────────────┐
│ Employé : Ahmed — Dossier d'arrivée             │
│ Statut : Vérification IT                        │
├──────────────────────────────────────────────────┤
│ Demande RH → [Vérification IT] → Création       │
│              → Récapitulatif → Terminé           │
├──────────────────────────────────────────────────┤
│ Tâches du dossier          État du matériel     │
│ Checklist existante        Disponible / attente │
├──────────────────────────────────────────────────┤
│ Actions autorisées par workflow_transitions     │
│ Historique des actions                           │
└──────────────────────────────────────────────────┘
```

- Afficher uniquement les actions autorisées pour le rôle et l'état courant ; la base reste responsable des contrôles.
- À l'étape `creation_compte`, utiliser un libellé explicite : **Confirmer la création du compte**.
- Afficher les erreurs de transition près de l'action concernée.
- Distinguer les états par des libellés textuels, accompagnés éventuellement de couleurs ; prévoir un contraste lisible, des labels de formulaire et une navigation au clavier.
- Réutiliser le bouton de démonstration `+7 jours` déjà prévu pour simuler le temps.

---

## Intégration Next.js

### Dépendances

```bash
npm i @supabase/supabase-js @supabase/ssr
```

### Exemples d’intégration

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

### Rappels automatiques

 dans Supabase, activer l'extension `pg_cron` et exécuter la ligne commentée à la fin de `schema.sql` (Vercel Cron en plan Hobby ne tourne qu'une fois par jour). Pour la démo, le bouton ⏩ suffit.

### E-mails

 route `app/api/emails/route.ts` (clé `SUPABASE_SERVICE_ROLE_KEY`, jamais côté client) qui lit
`notifications where email_status = 'a_envoyer'`, envoie via Nodemailer + Ethereal, puis enregistre `email_status = 'envoye'` et `email_preview_url`.
