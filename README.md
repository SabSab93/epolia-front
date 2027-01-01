# Epolia Front

Epolia est une application mobile qui met en relation des particuliers et des étudiants proposant des prestations de services en lien avec leurs compétences et leur formation.

Ce dépôt contient la partie frontend de l’application, développée avec Vue.js, TypeScript et Capacitor. Elle communique avec l’API Epolia Back.

## Prérequis

Avant de commencer, assurez-vous de disposer des éléments suivants.

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) 22.22.2 ou une version compatible
- npm, inclus avec Node.js

## Installation

Clonez le dépôt et accédez au dossier du projet.

```bash
git clone https://github.com/SabSab93/epolia-front.git
cd epolia-front
```

Installez les dépendances.

```bash
npm ci
```

Créez le fichier de configuration locale.

```bash
cp -n .env.example .env
```

Dans le fichier `.env`, commentez la ligne qui pointe vers Render. Retirez le `#` devant la ligne suivante pour utiliser l’API locale.

```dotenv
VITE_API_URL=http://localhost:3000
```

## Lancement de l’application en local

Après avoir démarré [Epolia Back](https://github.com/SabSab93/epolia-back), lancez l’application dans un autre terminal.

```bash
npm run dev
```

L’application est accessible sur [http://localhost:5173](http://localhost:5173).

## Inscription sur le Web et sur mobile

Le Front Web et l’application Capacitor nécessitent ensemble les trois routes de [Back #285](https://github.com/SabSab93/epolia-back/issues/285). Coordonner la bascule avec la mise à jour des clients mobiles. Une ancienne application ne fournit pas la preuve exigée à la création. Avec une ancienne API, le nouveau Front ne peut pas demander le code. Dans les deux cas, mettre à jour la version incompatible avant de reprendre l’inscription.

1. `POST /api/auth/registration/request` demande un code valable 10 minutes. Le renvoi est disponible après une minute. Avant confirmation, pour reprendre sur un autre appareil, renseigner la même adresse et choisir « J’ai déjà un code ».
2. `POST /api/auth/registration/verify` vérifie le code. Pour un compte existant, passer par la connexion ou la récupération habituelle. Les comptes non confirmés conservent leur vérification après connexion.
3. Pour un nouveau compte, envoyer la preuve à usage unique avec le formulaire à `POST /api/auth/register` sous 30 minutes. Après confirmation, un rechargement ou une fermeture avant la création du compte oblige à demander un nouveau code. Le code, la preuve et le mot de passe restent en mémoire pendant le parcours. Seule la session obtenue après création suit le stockage habituel.

## Documentation technique

Pour plus d’informations sur le projet, sa configuration et les conventions de développement, référez-vous à la [documentation technique d’Epolia](https://github.com/SabSab93/epolia-doc).
