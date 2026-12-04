# Prompt de design — « Jour 1 → Dernier jour »

> À coller dans un outil de génération d'UI (v0, Lovable, Claude, Figma AI…).

---

Conçois l'interface complète d'une application web interne de RH appelée **« Jour 1 → Dernier jour »**, qui suit les **arrivées (onboarding)** et les **départs (offboarding)** des employés d'une PME. Toute l'interface est **en français**.

## Contexte technique
- Next.js 15 (App Router) + React 19 + TypeScript, déployé sur Vercel, données dans Supabase.
- Style : Tailwind CSS + composants type shadcn/ui, icônes Lucide.
- Application desktop d'abord, mais utilisable sur tablette et mobile (sidebar repliable en menu).
- Dates au format `JJ/MM/AAAA`, montants en `€`.

## Ton visuel
Outil de travail professionnel, calme et lisible, pas un site marketing. Fond clair neutre, une couleur primaire sobre (bleu indigo ou vert sapin), beaucoup d'espace, coins arrondis modérés, ombres légères. Mode sombre souhaité. L'information importante est : **qui doit agir, sur quel dossier, depuis combien de jours**. Le design doit rendre les blocages visibles d'un coup d'œil.

## Utilisateurs et rôles
4 rôles, chacun voit une navigation adaptée (badge du rôle à côté de l'avatar en haut à droite) :

| Rôle | Ce qu'il fait |
|---|---|
| **RH** (Claire Rousseau) | Crée les employés, valide les demandes d'arrivée, déclare les départs, archive |
| **IT** (Karim Haddad) | Vérifie le matériel, crée les comptes, demande des investissements, ferme les comptes |
| **Manager** (Antoine Lefèvre) | Voit uniquement son équipe, confirme l'accueil, désigne qui surveille la boîte mail d'un partant |
| **Admin** (Sophie Marchand) | Voit tout, peut tout faire, gère les paramètres et les modèles de tâches |

## Codes couleur des statuts (badges / pastilles, réutilisés partout)

**Onboarding** — affiché comme un stepper à 5 étapes :
`demande_rh` « Demande RH » → `verif_it` « Vérification IT » → `creation_compte` « Création du compte » → `recap_manager` « Récap manager » → `termine` « Terminé » (vert).
Statut spécial `en_pause` « En pause — matériel en attente » : orange/ambre, avec icône pause, bien distinct.

**Offboarding** — stepper à 5 étapes :
`depart_declare` « Départ déclaré » → `suivi_mail` « Suivi de la boîte mail » → `fermeture_en_attente` « Fermeture à effectuer » → `ferme` « Compte fermé » → `archive` « Archivé » (gris).
Les passages `depart_declare → suivi_mail` et `suivi_mail → fermeture_en_attente` sont **automatiques** (icône horloge « auto »).

**Tâches** : `a_faire` (gris), `en_cours` (bleu), `fait` (vert, barré léger). Tâche en retard : bordure ou texte rouge + libellé « En retard ».
**Matériel** : `en_stock`, `attribue`, `en_commande`, `hors_service`.
**Demandes d'investissement** : `en_attente`, `recu`, `annulee`.
**Rôle qui bloque** : une couleur par rôle (RH, IT, Manager, Système) pour les badges « Bloqué par ».

## Structure générale
- **Sidebar gauche** : Tableau de bord, Mes actions (avec compteur), Arrivées, Départs, Employés, Matériel, Historique, Paramètres (admin seulement). Le manager ne voit pas Matériel ni Paramètres.
- **Barre du haut** : recherche d'employé, **cloche de notifications** (temps réel, compteur non lus), **bandeau « horloge de démo »** discret affichant la date simulée (ex. « Aujourd'hui (démo) : 12/12/2026 · +7 j ») avec un bouton **« ⏩ +7 jours »** et « +1 jour ».
- **Toasts** pour les succès et pour les **erreurs métier renvoyées par la base**, à afficher telles quelles et de façon compréhensible, par exemple :
  « Création de compte impossible : du matériel est encore en attente »,
  « Fermeture impossible avant la fin du suivi mail (prévue le 02/01/2027) »,
  « Dossier en pause : en attente de la réception du matériel ».

## Écrans à concevoir

### 1. Connexion
Email + mot de passe, logo, nom de l'app, pas d'inscription (« Les comptes sont créés par l'administrateur »). En mode démo : 4 boutons raccourcis « Se connecter en RH / IT / Manager / Admin ».

### 2. Tableau de bord
- **8 cartes de stats** : Onboardings en cours, En pause, Terminés, Départs en cours, Tâches en retard (rouge si > 0), Demandes d'investissement en attente, Arrivées sous 7 jours, Départs sous 7 jours.
- **Tableau « Qui bloque ? »** (le cœur de l'app) : une ligne par dossier ouvert (arrivées et départs mélangés), colonnes : Type (icône arrivée/départ), Employé, Département, Étape actuelle (badge), **Bloqué par** (badge rôle), **Jours en attente** (chiffre en gros, orange ≥ 3 j, rouge ≥ 7 j), lien vers le dossier. Trié par jours en attente décroissant, filtres par type et par rôle.
- Colonne latérale : « Prochaines arrivées » et « Prochains départs » (avatars + date + compte à rebours J-x).

### 3. Mes actions
Liste des tâches à faire pour l'utilisateur connecté (assignées à son rôle ou à lui), groupées par **En retard / Aujourd'hui / Cette semaine / Plus tard**. Chaque ligne : case à cocher, titre, description courte, employé concerné + département, type (arrivée/départ), échéance. Cocher = animation légère et la ligne disparaît. En haut, un encart « Dossiers qui attendent votre validation » avec les boutons de transition.

### 4. Arrivées (liste)
Deux vues commutables :
- **Kanban** avec une colonne par étape (Demande RH, Vérif IT, Création compte, Récap manager) + colonne « En pause » mise en évidence. Carte : nom, poste, département, date d'arrivée (J-x), progression des tâches (ex. 3/6), jours dans l'étape.
- **Tableau** filtrable (département, statut, manager).
Bouton principal (RH/admin) : **« + Nouvelle arrivée »**.

### 5. Formulaire « Nouvelle arrivée »
Prénom, nom, email personnel, département (Tech, Marketing, Ventes, Finance…), intitulé de poste, date d'arrivée, manager. Aperçu en direct de l'**adresse e-mail pro générée** (`prenom.nom@demo.fr`) et de la **liste des tâches qui seront créées** selon le département. Message de confirmation : « Dossier créé, 6 tâches générées, l'équipe RH a été notifiée ».

### 6. Détail d'un onboarding
- En-tête : avatar/initiales, nom, poste, département, date d'arrivée, email pro, manager.
- **Stepper horizontal** des 5 étapes avec l'étape courante, les dates de passage ; si en pause, bandeau ambre « Dossier en pause : en attente de MacBook Pro 14" (M3) — reprise automatique à la réception ».
- **Boutons d'action** : uniquement les transitions autorisées pour le rôle connecté, avec leur libellé exact (« Valider la demande », « Matériel vérifié », « Compte créé — envoyer le récapitulatif », « Confirmer l'accueil »). Champ note optionnel dans une modale de confirmation.
- **Checklist des tâches** groupée par rôle (RH / IT / Manager), avec échéance relative (J-7, J-5, J0…), cochable selon les droits, auteur + date quand faite.
- **Demandes d'investissement** (IT/RH/admin) : liste (article, justification, coût estimé, statut) + bouton « Demander un investissement » (modale avec avertissement : « Le dossier passera automatiquement en pause »). Bouton « Marquer comme reçu » / « Annuler » pour IT/admin.
- **Historique** : timeline verticale (qui, quoi, quand) — création, transitions avec notes, tâches faites/réouvertes, matériel demandé/reçu.

### 7. Départs (liste + détail)
- Liste/kanban par étape, avec la **date de départ** et la **date de fin de suivi mail**.
- Bouton « Déclarer un départ » (RH, manager, admin) : choisir l'employé, date de départ, motif (Démission, Fin de CDD, Rupture conventionnelle, Licenciement, Retraite…). Afficher la date de fermeture calculée (départ + 30 jours).
- Détail : stepper, **frise temporelle** montrant Aujourd'hui, J-7 (rappel), J-1 (rappel), Jour J, et la fin du suivi mail, avec une **jauge/compte à rebours** « Suivi de la boîte mail : 18 jours restants ». Indicateurs « Rappel J-7 envoyé ✓ / J-1 envoyé ✓ ». Encart « Qui surveille la boîte mail ? » côté manager.
- Checklist de départ (entretien, transfert des dossiers, désactivation des accès, récupération du matériel, redirection mail, solde de tout compte) + **matériel attribué à récupérer**. Bouton « Fermer le compte » (IT) désactivé avec infobulle tant que la date n'est pas atteinte ; à la fermeture, message « Le matériel est revenu en stock ».

### 8. Employés
Annuaire en tableau/cartes : nom, poste, département, manager, date d'arrivée, date de départ éventuelle, statut (En arrivée / Actif / En départ / Parti). Fiche employé avec onglets Arrivée, Départ, Matériel, Historique. Un manager ne voit que son équipe.

### 9. Matériel (IT / RH / admin)
Inventaire : type, modèle, n° de série, statut, attribué à. Filtres par type et statut, résumé en haut (X en stock, Y attribués, Z en commande). Actions IT : ajouter, attribuer, retirer, mettre hors service. Onglet **« Demandes d'investissement »** avec les demandes en attente, le coût total estimé et le dossier concerné.

### 10. Notifications
- Panneau déroulant depuis la cloche : icône selon le type (onboarding, offboarding, action, rappel, récap, investissement, reprise), titre en gras si non lu, corps sur 2 lignes, ancienneté (« il y a 5 min »), clic = ouvre le dossier et marque lu. « Tout marquer comme lu ».
- Page complète « Boîte de réception » avec filtres lu/non lu et par type, et une petite mention de l'état de l'e-mail (envoyé / à envoyer / erreur) avec lien « Voir l'aperçu de l'e-mail ».

### 11. Historique global (admin)
Journal d'activité filtrable par employé, acteur, type d'action et période.

### 12. Paramètres (admin)
- Horloge de démo (décalage en jours, bouton réinitialiser).
- Durée de suivi de la boîte mail (jours), domaine de l'entreprise.
- **Modèles de tâches** : tableau éditable par workflow et département (titre, description, rôle assigné, échéance relative en jours, actif/inactif).
- Vue lecture seule des **règles de transition** (de → vers, rôle autorisé, libellé du bouton).

## États à prévoir
États vides illustrés (« Aucune action en attente 🎉 »), chargement en skeleton, erreurs, boutons désactivés avec raison en infobulle, confirmation avant toute transition.

## Données d'exemple à utiliser dans les maquettes
- **Camille Dubois** — Développeuse front-end, Tech, arrive dans 14 j, étape *Demande RH* depuis 1 j.
- **Lucas Martin** — Chargé de communication, Marketing, arrive dans 10 j, *Vérification IT* depuis 3 j.
- **Sarah Benali** — Data analyst, Tech, arrive dans 7 j, **En pause** (MacBook Pro 14" M3, 2 190 €).
- **Thomas Leroy** — Commercial grands comptes, Ventes, arrive dans 3 j, *Récap manager* (tâches RH et IT faites).
- **Inès Moreau** — Comptable, Finance, arrivée il y a 20 j, *Terminé*.
- **Julien Petit** — Responsable de secteur, Ventes, départ dans 10 j (Démission), *Départ déclaré*.
- **Nadia Chaoui** — Community manager, Marketing, partie il y a 5 j (Fin de CDD), *Suivi mail* (25 j restants).
- **Pierre Garnier** — Développeur back-end, Tech, parti il y a 35 j (Rupture conventionnelle), *Fermeture à effectuer* ; matériel à récupérer : Dell Latitude 5440 (DL-0001), iPhone 13 (IP-0001).
- Stock : 2 Dell Latitude 5440, 2 écrans Dell 24" P2422H, 1 casque Jabra Evolve2 40 en stock ; 1 MacBook Pro 14" M3 en commande.

## Livrables attendus
Un design system (couleurs, typographie, badges de statut, boutons, cartes, tableaux, stepper, timeline) puis les écrans ci-dessus, en commençant par **Tableau de bord**, **Mes actions** et **Détail d'un onboarding**, montrés depuis le point de vue de chaque rôle quand l'affichage change.
