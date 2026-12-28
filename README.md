# Epolia Front

Application mobile d’Epolia. Elle met en relation des particuliers et des
étudiants qui proposent des services liés à leurs études. L’inscription comme
particulier ou étudiant est réservée aux personnes de **18 ans et plus**.
Les étudiants majeurs en alternance ou en apprentissage sont inclus si leur
formation est éligible.

Ce dépôt contient l’application mobile. Le backend et la documentation sont
maintenus dans des dépôts séparés.

## Stack

- Vue 3, TypeScript et Vite
- Composition API avec `<script setup>`
- Vue Router
- Pinia
- Tailwind CSS
- Capacitor pour Android et iOS
- Storybook
- Vitest
- ESLint, Prettier, Husky et lint-staged

Le socle des composants partages utilise shadcn-vue, Reka UI et Tailwind 4.
Les composants sont ajoutes au besoin et leur code reste dans le depot.
Voir [les conventions UI](docs/design-system.md).

## Prerequis

- Node.js LTS 22.22.2 ou plus recent
- npm
- Android Studio pour ouvrir le projet Android
- Xcode et CocoaPods pour generer puis ouvrir le projet iOS

## Installation

```sh
npm install
```

Si le fichier `.env` n’existe pas encore, copier l’exemple puis [choisir l’API](#choisir-lapi-pour-npm-run-dev).

```sh
cp .env.example .env
```

## Developpement

```sh
npm run dev
```

Le serveur n'est accessible que depuis ton ordinateur. Pour tester sur un
téléphone branché au même Wi-Fi, lancer `npm run dev:lan` : le serveur devient
alors visible par tout le réseau local. À éviter sur un réseau public (école,
café), et à arrêter une fois l'essai fini.

## Qualite

Les imports internes utilisent exclusivement `@/`, qui correspond a la racine
`src/`, meme entre fichiers du meme dossier. Exemple :
`import BaseButton from '@/shared/components/BaseButton.vue'`.
Cet alias est pris en charge par Vite, TypeScript, Vitest et Storybook.
ESLint interdit les imports relatifs dans `src/` et `.storybook/`.

```sh
npm run typecheck
npm run lint
npm run format
npm run test
```

## Build

```sh
VITE_API_URL=http://localhost:3000 npm run build
```

## Storybook

```sh
npm run storybook
npm run build-storybook
```

## Capacitor

Le build Vite produit les fichiers web dans `dist`, utilise ensuite par
Capacitor.

```sh
VITE_API_URL=http://localhost:3000 npm run cap:sync
npm run cap:open:android
npm run cap:open:ios
```

Le projet Android est initialise dans `android/`. La generation du projet iOS
necessite CocoaPods disponible localement, puis :

```sh
npx cap add ios
```

Les plugins natifs seront ajoutes uniquement au moment des features qui en ont
besoin.

## Variables d'environnement

### Choisir l’API pour `npm run dev`

Dans `.env`, garder une seule ligne active. Par défaut, le site sur le Mac
utilise les mêmes données que le site DEV. Toute modification est partagée.

```dotenv
VITE_API_URL=https://epolia-api-dev.onrender.com
# VITE_API_URL=http://localhost:3000
```

Pour isoler un test, déplacer le `#` sur la ligne Render, lancer le Back local
avec sa base locale, puis relancer `npm run dev`. Se reconnecter après le
changement d’API. Les sessions restent séparées.

En mode DEV, Vite relaie uniquement les appels `/api/` vers l’API de test.
Les sites hébergés continuent à joindre leur API directement.

### Compilation locale

Pour tester avec l’API locale, utiliser `VITE_API_URL=http://localhost:3000 npm run build`.
Hors CI et Vercel, sans cible web, seuls `localhost` et `127.0.0.1` sont admis.
Cela vaut aussi pour la compilation lancée par `npm run cap:sync`. Le serveur
`npm run dev` et Storybook restent indépendants de ce contrôle.

### Sites DEV et PP

Les deux sites partagent l’API de test. Pour reproduire les compilations de la CI
ou préparer une livraison Front depuis un même commit, exécuter après `npm ci`
et `npm run typecheck` les commandes suivantes dans un sous-shell.

```sh
(
  export VITE_API_URL=https://epolia-api-dev.onrender.com
  export VITE_REGISTRATION_TERMS_VERSION=cgu-test-v1
  EPOLIA_WEB_TARGET=dev npm exec -- vite build --outDir dist/dev
  EPOLIA_WEB_TARGET=pp npm exec -- vite build --outDir dist/pp
)
```

Sur un téléphone, `localhost` désigne le téléphone. Pour synchroniser Capacitor
avec l’API de test dans le répertoire habituel `dist`, utiliser la commande suivante.

```sh
EPOLIA_WEB_TARGET=dev VITE_API_URL=https://epolia-api-dev.onrender.com \
  VITE_REGISTRATION_TERMS_VERSION=cgu-test-v1 npm run cap:sync
```

GitHub Actions doit fournir `EPOLIA_WEB_TARGET`. Sur Vercel, le contrôle lit
[`VERCEL_PROJECT_PRODUCTION_URL`](https://vercel.com/docs/environment-variables/system-environment-variables)
pour distinguer `epolia-dev.vercel.app` (DEV) de `epolia-pp.vercel.app` (PP).
Les deux projets peuvent porter la mention « Production » chez Vercel.
Une adresse de projet absente, inconnue ou contraire à la cible explicite bloque
la compilation. La PROD Epolia reste désactivée.

Vite exige l’URL exacte de l’API de test et la version des
[CGU du formulaire](src/domains/auth/content/cgu-test-v1.json), quel que soit le
mode. Cette version doit aussi correspondre à `REGISTRATION_TERMS_VERSION` côté
API. La compilation ne lit aucun réglage du serveur. Utiliser des données fictives
pour l’inscription. Les variables `VITE_*` sont publiques, ne jamais y mettre de secret.

La ligne `[web]` du journal donne la version du `package.json`, le commit
(`VERCEL_GIT_COMMIT_SHA` ou `GITHUB_SHA`, sinon `unavailable`), la cible et l’API.
La CI compile les sites sans déployer, publier dans les stores ni activer GA4.

### Vérification après mise en ligne

Ouvrir directement `/` sur chacun des deux sites et recharger la page. Pour la
PP, passer d’abord la protection Vercel. Dans l’onglet Réseau, vérifier que
`GET /api/student-profiles` répond en HTTP 200 sur l’API de test et que
`Access-Control-Allow-Origin` correspond à l’origine du site consulté. Vérifier
que la liste ou son état vide s’affiche et qu’aucune requête GA4 ne part.

### Livrer le Front par tag

Sur une PR qui modifie la livraison, ouvrir **Quality Check → Simulate a DEV tag through Plan and Apply**. GitHub utilise le site DEV compilé, un tag temporaire et des réponses d’API fictives. L’image et les fichiers Vercel restent sur le runner.

Le workflow **Deployment** publie uniquement les tags de préproduction sur [epolia-pp](https://epolia-pp.vercel.app). La DEV et la PROD restent simulées. Les retours arrière passent par le workflow séparé **Rollback**. Les déploiements existants liés à `main` restent indépendants. Aucun tag du Back ou de l’Admin n’est nécessaire.

| Action                       | Exemple                              | Déclenchement                                       |
| ---------------------------- | ------------------------------------ | --------------------------------------------------- |
| Simuler une livraison en DEV | `dev-222-rc0`                        | Automatique à la création du tag                    |
| Déployer la PP protégée      | `pp-v0.1.0-rc0`                      | Automatique à la création du tag                    |
| Simuler la PROD              | `v0.1.0`                             | Automatique jusqu’au plan, confirmation avant Apply |
| Restaurer la PP              | De `pp-v0.1.0-rc1` à `pp-v0.1.0-rc0` | Manuel dans **Rollback**, depuis `main`             |

Pour la DEV, la PP et la PROD, le tag peut viser un commit de `main`, de `release/...` ou de toute autre branche. Pousser uniquement le tag suffit. Le workflow teste ce commit même si la branche avance. Les scripts de contrôle proviennent de `main`.

Pour tester une même modification en DEV et en PP, pointer les deux tags vers le même commit. Un nouvel essai peut utiliser `rc1`, puis `rc2`. La PP reste facultative avant la PROD.

La même exécution vérifie le tag puis enchaîne **Tests / quality**, **Build Docker**, **Execute Plan** et **Execute Apply**. Seule la PROD attend un accord après le plan.

En DEV et en PP, **Build Docker** conserve le site compilé pendant un jour dans GitHub Actions. L’image Docker reste sur le runner. **Execute Plan** indique le projet et l’identifiant du site compilé. **Execute Apply** contrôle à nouveau le plan et l’API, puis vérifie la version dans `index.html` et prépare les fichiers Vercel.

En DEV, la simulation s’arrête aux fichiers prêts pour `epolia-dev`, sans connexion à Vercel. Seule la PP publie le site. L’option `--prod` désigne l’adresse stable du projet isolé `epolia-pp`, protégé par connexion Vercel.

L’environnement GitHub `pp` est réservé aux tags `pp-v*`. Il contient les variables `VERCEL_ORG_ID` et `VERCEL_PROJECT_ID`. La règle OIDC Vercel `epolia-front-pp` autorise la commande de déploiement sur ce seul projet pour le workflow **Deployment** du dépôt Front, lors de la création d’un tag dans l’environnement `pp`. L’ancien nom `Web release` reste autorisé pour les relances des tags existants. Aucun jeton permanent à stocker.

Le contrôle de l’API inclut un prévol `OPTIONS` sur la route des propositions. Il exige l’origine exacte, la méthode `POST` et les en-têtes `Authorization` et `Content-Type`. Il ne transmet ni identifiant ni formulaire.

En cas de refus CORS pour la PP, conserver toutes les origines existantes et autoriser `https://epolia-pp.vercel.app` dans `CORS_ORIGIN` sur l’API DEV avant de relancer tous les jobs du même tag. Vérifier ensuite la disponibilité du site après connexion à Vercel, la navigation directe sur une fiche et le tag associé au déploiement.

DEV et PP vérifient la santé de l’API, la liste des étudiants et le CORS de leur site. La simulation PROD compile avec une adresse réservée non routable et ne contacte aucune API réelle. Pour vérifier le site compilé, y compris le dépôt des justificatifs, lancer `npm run test -- src/tests/webBuild.spec.ts`. Cette vérification ne publie rien.

Dans **Actions**, ouvrir l’exécution au nom du tag pour voir les étapes et leur résultat. GitHub affiche un seul **Execute Apply** pour la cible du tag. Si le plan échoue, cette étape est ignorée. Après un incident temporaire, utiliser **Re-run jobs** → **Re-run all jobs** sur cette exécution pour recalculer le plan et refaire la confirmation PROD. Le tag et le commit restent identiques. En DEV et en PP, une relance est bloquée si une exécution plus récente a déjà réussi sur le même site. Pour corriger le code, pousser un nouveau tag.

Pour le tag stable, ouvrir **Review deployments** → **prod-simulation** → **Approve and deploy**. La personne qui a poussé le tag peut confirmer. Garder la liste des approbateurs de cet environnement GitHub à jour lors de chaque arrivée ou départ de collaborateurs en écriture. La confirmation ne déclenche aucun déploiement réel.

**En PP, la confirmation bascule réellement le domaine Vercel** si deux livraisons sont vérifiables et que l’API DEV accepte la PP. La base reste intacte.

Dans **Actions → Rollback**, sélectionner le site puis lire **Execute Plan**. Pour DEV ou PP, lancer **Run workflow** deux fois sur `main` avec le même compte et le même site. Laisser la confirmation vide la première fois puis copier le code du plan au second lancement. **Re-run jobs** est refusé pour un rollback.

Pour la PROD simulée, ouvrir **Actions → Rollback** avec ou sans PR. Si vous utilisez le raccourci de la PR de release active, copier d’abord l’identifiant de livraison du commentaire **Rollback**. Dans **Run workflow**, choisir `main` et `prod`, laisser **Confirmation** vide et remplir **Delivery ID** uniquement avec l’identifiant copié depuis la PR. En accès direct, laisser les deux champs vides. Vérifier les versions du plan puis confirmer dans **Review deployments**. Un ancien identifiant est refusé, même si le lien reste visible. Le retour exige deux livraisons vérifiables de la même cible et ne publie rien sur Vercel. Le tag peut viser un commit de toute branche.

Pour tester avec deux versions fictives sans publier sur Vercel, ouvrir [Rollback Test](https://github.com/SabSab93/epolia-front/actions/workflows/rollback-rehearsal.yml), choisir `main`, lire le plan `v0.2.0` → `v0.1.0` et confirmer dans **Review deployments → prod-simulation**.

Pour rejouer les scénarios hors ligne, utiliser `npm run test -- src/tests/webRelease.spec.ts`.
Les tests créent leurs propres tags dans un dépôt temporaire et simulent les réponses HTTP.

### Version de l’application

La version du Front vient de `package.json`, indépendamment du Back et de
l’Admin. Pour `0.1.0`, `dev-222-rc0` identifie une issue et un essai.
`pp-v0.1.0-rc0` et `v0.1.0` exigent la version `0.1.0` dans le commit ciblé.
Le numéro de candidat ne fait pas partie de la version affichée.

Avant une livraison, vérifier les deux entrées de version dans `package-lock.json`
(`version` et `packages[""].version`) et `versionName` dans
`android/app/build.gradle`. La CI compare les fichiers sans les réécrire.
Pour contrôler une branche localement, exécuter
`BASE_COMMIT=origin/main node scripts/app-version.mjs`.

Le [numéro technique Android](https://developer.android.com/studio/publish/versioning)
`versionCode` ne diminue jamais. L’augmenter quand la version change et avant
chaque nouvelle distribution Android, même à version identique. Un build web seul
peut conserver ce numéro. Pour vérifier une distribution, fournir le dernier
numéro distribué, par exemple `LAST_ANDROID_VERSION_CODE=1 node scripts/app-version.mjs`.
Ce contrôle ne consulte aucun store.

Vite intègre la version dans `import.meta.env.APP_VERSION` et dans la balise
`meta[name="application-version"]` du HTML embarqué. La version reste lisible
hors ligne, y compris après un retour à un ancien build. À la création de la
[cible iOS](https://developer.apple.com/library/archive/qa/qa1827/_index.html),
utiliser la version lisible pour `CFBundleShortVersionString` et le numéro
technique de la compilation iOS pour `CFBundleVersion`.

## Structure

```txt
src/
  domains/auth/                 Parcours, API et modèles d’authentification
  shared/api/                   Client HTTP commun
  shared/components/            Composants Vue partagés
    stories/                    Exemples Storybook de ces composants
  shared/models/types/          Types utilisés par plusieurs composants
  router/                       Routes Vue Router
  assets/                       Styles, polices et images
  tests/                        Préparation et suites Vitest
    domains/auth/               Suites des vues et du store
    shared/components/          Tests de comportement des composants
    storybook/components/       Tests des exemples Storybook
  HomeView.vue
  App.vue
  main.ts
```

## Architecture par domaine

Le code metier est organise dans `src/domains/<domain>/`. Les domaines suivent
les responsabilites fonctionnelles du backend : `auth`, `profile`, `student`,
`discovery`, `messaging`, `missions`, `payments` ou `reviews`, selon les besoins
reels. Aucun domaine ni sous-dossier vide n'est cree par anticipation.
L'ecran technique `HomeView.vue` reste a la racine avec le bootstrap ; les futurs
ecrans metier appartiendront aux `views/` de leur domaine.

Dans chaque domaine, creer uniquement les dossiers necessaires :

- `api/` : appels aux endpoints du domaine, via `@/shared/api/apiClient`.
- `components/` : composants Vue propres au domaine.
- `composables/` : logique Vue extraite lorsqu'elle isole une responsabilite
  significative ou permet une reutilisation.
- `models/dtos/` : contrats de donnees echanges avec l'API.
- `models/types/` et `models/enums/` : structures et valeurs propres au domaine,
  avec une seule source de verite par modele.
- `stores/` : etat Pinia reellement partage entre composants ou ecrans ; l'etat
  local reste dans le composant.
- `views/` : ecrans complets assemblant les composants du domaine.

`shared/` accueille uniquement le code transversal ou clairement destine a
plusieurs domaines. Les composants specifiques restent dans leur domaine.

## Tests et modèles

Pour tester une fonctionnalité, reprendre son chemin sous `src/tests/`. Par exemple,
`domains/auth/stores/authStore.ts` a sa suite dans `tests/domains/auth/stores/authStore.spec.ts`.
Pour un composant partagé, ranger sa story dans `shared/components/stories/` et les tests
de cette story dans `tests/storybook/components/`. Les tests de son comportement restent
dans `tests/shared/components/`. Tous ces chemins partent de `src/`.

Pour les nouveaux modèles, utiliser `I…Dto` pour une interface de données d’API,
`…Types` pour un alias de type et `…Enum` pour un enum.
Un DTO décrit les données envoyées ou reçues par l’API, comme `IEducationDto`.
Valider le JSON reçu avant de l’utiliser. Un type décrit une donnée manipulée dans
l’application, comme l’état de session. Un enum fournit des valeurs nommées utilisées
dans le code, comme les rôles proposés à l’inscription. Réutiliser les modèles existants
et garder un type propre à un seul composant près de ses props.

## Appels API

Le client `apiFetch(path, options)` centralise l'URL de base, `fetch`, les headers
et les erreurs HTTP. Il renvoie une `Response`, y compris pour les reponses sans
contenu, et conserve les options `RequestInit` (signal, body, credentials, etc.).
Il fournit `Accept: application/json` par defaut ; le domaine indique le
`Content-Type` adapte au body. Aucun endpoint metier ni logique de session n'est
ajoute au client. Les composants Vue ne font pas directement d'appels HTTP.

Exemple de flux pour une future fonctionnalite :

```txt
domains/auth/views/LoginView.vue
  -> domains/auth/components/LoginForm.vue
  -> domains/auth/composables/useLoginForm.ts
  -> domains/auth/api/useAuthApi.ts
  -> shared/api/apiClient.ts
  -> API REST epolia-back
```

Le store Pinia d'authentification partage la session entre les ecrans. Marquer
une route privee avec `meta.requiresAuth` pour que le routeur verifie la session
avant d'afficher la page. Au redemarrage, l'API `/api/auth/me` confirme la session
avant tout acces prive.

L’adresse e-mail est confirmée une seule fois pour les deux rôles. Après création du
compte, à la connexion et par lien direct, la route privée de confirmation reste
accessible avant vérification. Les autres routes privées exigent une adresse
confirmée. Le serveur applique le même contrôle aux opérations métier.

La correction d’une adresse utilise `PATCH /api/auth/email-verification`. Le
compte et les brouillons sont conservés. Une correction enregistrée invalide
les anciens codes, même en cas d’échec de l’envoi. Le délai entre deux envois
est partagé avec le renvoi simple et repris depuis `GET /api/auth/me`.

Seul le jeton de session est conserve sur l'appareil. Android utilise le
Keystore et iOS le trousseau local, via
[le plugin Capacitor Secure Storage](https://github.com/aparajita/capacitor-secure-storage/blob/v7.1.3/README.md).
Executer `npm run cap:sync` apres installation. Dans le navigateur (Vite en
developpement comme build web de recette), le jeton est conserve dans
`sessionStorage` : il survit au rechargement de l'onglet et disparait a sa
fermeture. Jamais dans `localStorage`.

## Études et vérification du statut étudiant

La date de début des études est obligatoire. La date de fin prévue est facultative. Epolia prévoit une vérification du statut étudiant chaque année, y compris lorsque la date de fin est inconnue.

### Intitulés de formation en saisie manuelle

Le champ recherche sur l’appareil, sans quota quotidien, parmi les intitulés et sigles de l’export [Idéo-Formations initiales en France](https://www.data.gouv.fr/datasets/ideo-formations-initiales-en-france), produit par l’Onisep sous [licence ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). L’index est chargé à la première recherche et contient les intitulés acceptés par le profil étudiant (150 caractères maximum). L’index dérivé est distribué sous cette même licence. Pour l’actualiser avant une version, exécuter `node scripts/update-onisep-titles.mjs`.

## Hooks Git

Le pre-commit Husky lance lint-staged sur les fichiers modifies :

- ESLint avec correction automatique sur les fichiers JavaScript, TypeScript et Vue
- Prettier sur les fichiers JSON, Markdown et CSS

Les tests et builds complets restent executes manuellement et dans la CI pour
garder les commits rapides.
