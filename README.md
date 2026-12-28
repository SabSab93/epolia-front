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

## Documentation technique

Pour plus d’informations sur le projet, sa configuration et les conventions de développement, référez-vous à la [documentation technique d’Epolia](https://github.com/SabSab93/epolia-doc).
