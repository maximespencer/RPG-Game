# Client lourd – Exécution avec Electron

Ce document explique comment lancer le **client Angular** en tant qu'**application desktop
(client lourd) sous Windows 11** via Electron.

L'application Angular n'est pas modifiée : Electron sert uniquement de conteneur desktop
qui charge le `index.html` généré par `ng build`.

---

## Prérequis

| Outil    | Version utilisée pour l'intégration |
| -------- | ----------------------------------- |
| Node.js  | v22.12.0                            |
| npm      | 10.8.2                              |
| Angular  | 20.0.0 (`@angular/build:application`) |
| Electron | 44.3.0 (devDependency)              |
| Packager | `@electron/packager` 20.3.0 (devDependency) |

Installer les dépendances (si ce n'est pas déjà fait) :

```bash
cd heavy_client
npm install
```

---

## Lancer l'application en développement

```bash
cd heavy_client
npm run start:electron
```

Ce script :

1. compile Angular en mode développement avec `--base-href ./index.html`
   (`ng build --configuration=development --base-href ./index.html`) ;
2. écrit le résultat dans `heavy_client/dist/client` ;
3. lance Electron (`electron .`), qui ouvre une fenêtre desktop chargeant
   `dist/client/index.html`.

La fenêtre affiche directement la page d'accueil de l'application (`#/home`).

> Le routing Angular utilise déjà `withHashLocation()` (voir `src/main.ts`), ce qui est
> nécessaire pour que la navigation fonctionne sous le protocole `file://` d'Electron.
>
> La base doit être `./index.html` et non `./` : le navigateur résout l'URL écrite par le
> routeur (`#/home`) par rapport à la base. Avec `./`, l'adresse devenait `dist/client/#/home`,
> sans `index.html`, et un rechargement (F5) chargeait un dossier (`ERR_FILE_NOT_FOUND`).

---

## Générer une version packagée (exécutable Windows)

```bash
cd heavy_client
npm run build:electron
```

Ce script :

1. compile Angular en mode production avec `--base-href ./index.html` ;
2. exécute `@electron/packager` pour produire une application Windows autonome.

Résultat :

```text
heavy_client/build/heavy-client-win32-x64/heavy-client.exe
```

Double-cliquer sur `heavy-client.exe` pour lancer le client lourd (aucune installation
de Node ou d'Angular n'est requise sur la machine cible).

Paramètres de packaging utilisés :

* `--platform=win32 --arch=x64` : cible Windows 11 64 bits ;
* `--asar` : archive les sources applicatives ;
* `--no-prune` + `--ignore=/node_modules/` : le bundle Angular (`dist/client`) est
  autonome, `node_modules` est donc exclu du package ;
* `--ignore=...` : exclut `src`, `.angular`, la configuration de build, la doc, etc. ;
* `--out=./build --overwrite`.

Le dossier `build/` est ignoré par Git (`.gitignore`).

---

## Point d'entrée Electron

Le fichier `heavy_client/main.js` (au même niveau que `package.json`) :

* crée une `BrowserWindow` (1280×800, menu masqué) ;
* charge `dist/client/index.html` via `win.loadFile(...)` ;
* n'active **pas** `nodeIntegration` et laisse `contextIsolation` activé
  (le renderer n'exécute que l'application Angular, aucun accès Node requis) ;
* gère `window-all-closed` / `activate` selon les conventions Electron.

Aucun script de preload ni canal IPC n'est ajouté à ce stade : l'application Angular
est une SPA web classique (backend en HTTP + Socket.IO, assets en `file://`), le
renderer se suffit donc à lui-même. Preload + IPC ne servent qu'à donner au renderer
un accès contrôlé au système (fichiers, dialogues natifs, etc.), ce qui n'est pas
requis à ce stade-ci — et chaque fonction exposée est une surface d'attaque en plus.

Le jour où une fonctionnalité desktop réelle est demandée (export de fichier, capture
d'écran sauvegardée sur disque, etc.), on ajoutera un `preload.js` avec `contextBridge`
+ un `ipcMain.handle(...)` ciblé dans `main.js`.

---

### Limites / points à noter

* Les polices Google Fonts sont chargées via des `<link>` distants dans
  `src/index.html` (choix existant de l'application). Sans connexion Internet, ces
  requêtes échouent mais l'application reste fonctionnelle (polices de repli). Ce
  comportement est indépendant de l'intégration Electron.
* Le test a été réalisé sous Windows 11 (plateforme de développement actuelle).
* En mode développement, Electron affiche un avertissement de sécurité CSP
  (`unsafe-eval`) provenant du bundle Angular non optimisé ; il disparaît avec le
  build de production / l'application packagée.
