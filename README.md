# Dart Tournament Manager

Responsive React + TypeScript + Vite starter app for simple single-elimination dart tournaments.

## Start

```bash
npm install
npm run dev
```

Build for deployment:

```bash
npm run build
npm run preview
```

The deployable production files are written to `dist/`.

## Features

- Add and remove players with optional email addresses
- Random single-elimination draw with automatic byes
- Best-of-1/3/5/7/9 legs setting
- Enter match legs and automatically advance winners
- Final ranking / winner view
- Persist tournament data in browser LocalStorage
- Prepare a result email using the device's default mail app (BCC recipients)
- Responsive mobile layout and installable PWA manifest

## Email note

The email action opens the user's mail application with a prefilled BCC list and result text. The user must press Send. A real unattended email delivery requires a backend endpoint and a mail provider; never put provider secrets in the React frontend.

## Data note

Data is stored locally in the browser on the current device. Clearing browser site data removes the saved tournament. There is no multi-device sync or server backup in this starter version.

## Installierbare App / Offline

Die App enthält ein Web-App-Manifest, ein App-Icon und einen Service Worker. Nach dem ersten Aufruf kann sie – abhängig vom Browser – zum Startbildschirm hinzugefügt werden. Der App-Shell-Cache ermöglicht das erneute Öffnen ohne Netzverbindung. Für die Installation und den Service Worker ist beim Hosting HTTPS erforderlich (localhost ist für die Entwicklung ausgenommen).

## Spielmodus

Die Auswahl „Best of 1/3/5/7/9“ legt fest, wie viele Legs ein Spieler zum Sieg benötigt (1/2/3/4/5). Ein Match wird erst entschieden, wenn diese Zahl erreicht ist.
