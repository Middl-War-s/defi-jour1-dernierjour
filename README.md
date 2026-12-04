# Défi Jour 1 → Dernier Jour

Gestion du parcours collaborateur (arrivée → départ). Next.js 15 (App Router), React 19, Tailwind 4, Supabase.
Interface en français (par défaut) et en anglais.

## Validation, accès des arrivants et RGPD

- **Compte** : l’IT demande sa création, un administrateur approuve ou refuse. Personne n’approuve sa propre demande.
- **Pause** : les RH ou un administrateur peuvent suspendre une arrivée, avec motif.
- **Accès du nouvel arrivant** : après approbation, un lien à usage unique est envoyé à son adresse personnelle.
  Il faut `APP_URL` (adresse publique de l’application). Son compte n’a aucun rôle interne : il ne voit que son arrivée.
  La durée de validité du lien se règle dans Supabase (Authentication). Désactiver l’inscription libre.
- **Conservation** : standard (12 mois) ou longue (60 mois, motif obligatoire) après la clôture des comptes.
  À échéance, un administrateur anonymise manuellement ; c’est irréversible. Durées modifiables dans `app_settings`,
  à faire valider par le DPO.
- **Planification** : `vercel.json` appelle `/api/emails` chaque jour (rappels, retards, échéances, e-mails).

## Lancer en local, sans Docker ni projet Supabase

```bash
npm install
npm run local        # backend de test local + application sur http://localhost:3000
```

`PORT=3100 npm run local` si le port 3000 est pris.

Le premier lancement crée une base embarquée dans `.local-db/` avec des données **fictives** et un compte de test
par rôle. Les identifiants (mots de passe aléatoires) sont écrits dans `.local-db/test-accounts.txt`, ignoré par git.
Supprimer `.local-db/` repart de zéro.

Ce backend imite le sous-ensemble de Supabase utilisé par l'application. Il sert aux tests et à la démonstration
locale, **jamais en production**.

## Brancher un projet Supabase

1. Copier `.env.example` vers `.env.local` et renseigner les clés.
2. Appliquer les migrations de `supabase/migrations/` **dans l'ordre**, d'abord sur un projet de test.
   Les migrations `20261204…` retirent d'anciens déclencheurs, droits d'écriture directe et fonctions
   (`transition_onboarding`, `transition_offboarding`, `advance_clock`) : toute intégration qui les utilise cessera
   de fonctionner. Faire une sauvegarde avant.
3. **Authentication → Providers → Email** : désactiver *Allow new users to sign up* (comptes créés par un administrateur).
4. Créer les comptes dans **Authentication → Users**. Le rôle vient uniquement de `app_metadata.role`
   (`rh`, `it`, `manager`, `admin`) ou de la page **Paramètres → Utilisateurs et rôles**. Un compte sans rôle ne voit rien.
5. Activer l'extension `pg_cron` pour les rappels et alertes de retard (fonction `run_automations()`),
   ou appeler régulièrement `/api/emails`, qui l'exécute avant d'envoyer les e-mails.
6. Vérifier que le bucket privé `employee-photos` existe.

## Règles métier

- Toute modification passe par une fonction de la base, qui vérifie le rôle de l'appelant et agit de façon atomique.
  Les écritures directes dans les tables sont refusées (hors notifications lues et préférences).
- La visibilité est filtrée par la sécurité au niveau des lignes (RLS) : un manager voit son équipe.
- Les comptes ne sont **jamais fermés automatiquement** : l'IT confirme après la période de suivi, les approbations,
  le retour du matériel et la revue des accès.
- Aucune messagerie ni aucun annuaire externe n'est modifié par l'application.

## E-mails

La route `app/api/emails/route.ts` (clé `SUPABASE_SERVICE_ROLE_KEY`, jamais côté client) exécute `run_automations()`,
puis envoie les notifications en attente via Nodemailer, à l'adresse `profiles.email` du destinataire.

Le fournisseur SMTP est choisi par `EMAIL_PROVIDER` ([lib/email/provider.ts](lib/email/provider.ts), variables dans
`.env.example`) : `ethereal` (défaut) redirige tout vers la boîte de test, `brevo` envoie réellement.
La colonne `email_sent_at` n'est pas renseignée.

Elle exige l'en-tête `Authorization: Bearer <CRON_SECRET>` :

```powershell
Invoke-RestMethod -Method Post http://localhost:3000/api/emails -Headers @{ Authorization = "Bearer $env:CRON_SECRET" }
```

## Vérifications

```bash
npm run typecheck
npm run lint
npm test             # permissions et les deux parcours, sur les vraies migrations (base embarquée)
npm run build
```

## Organisation

| Dossier | Contenu |
|---|---|
| `app/` | Routes Next.js, page de connexion, route d'e-mails |
| `features/`, `components/` | Écrans et composants |
| `lib/data/` | Lecture des tables et conversion vers l'état de l'application |
| `lib/store.tsx` | Actions (appels des fonctions de la base) |
| `lib/i18n/` | Dictionnaires français |
| `supabase/migrations/` | Schéma, sécurité, automatisations |
| `scripts/local-backend/` | Backend de test local |
| `tests/` | Tests |

Voir `docs/frontend-integration-plan.md` pour les décisions d'intégration.
