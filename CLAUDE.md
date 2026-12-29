# Arbeitsweise für dieses Repo

Kevin (Scream4Life) entwickelt diese Karte mit Claude. Antworten auf Deutsch.

## Ablauf bei Änderungen

1. Code ändern (`src/`), Version in `package.json` erhöhen (Patch für Korrekturen, Minor für Funktionen).
2. `npm ci` (einmalig), `npm run check`, `npm run build`.
3. In der Testumgebung prüfen (siehe `test/README.md`): Screenshots der Karte und des Editors, auch schmal (≈ 390 px) und dunkel.
4. Zum Testen in Kevins Home Assistant einspielen (HA-Connector):
   - `dist/climate-heatmap-card.js` und `dist/climate-heatmap-card-editor.js` nach `www/climate-heatmap-card/` schreiben (je < 64 KB, Schreibgrenze pro Aufruf). Danach zurücklesen und mit dem Build vergleichen.
   - Die Karte ist seit 0.8.1 über HACS installiert (Ressource `/local/community/ha-climate-heatmap-card/climate-heatmap-card.js?v=…`). Zum Testen die ID dieser HACS-Ressource per `ha_config_list_dashboard_resources` suchen und ihre URL vorübergehend auf `/local/climate-heatmap-card/climate-heatmap-card.js?v=<version>` setzen. **Keine zweite Ressource anlegen** (die Karte würde doppelt laden). Nach dem Release und Kevins HACS-Update zeigt die Ressource wieder auf die HACS-Datei; prüfen, dass das so ist.
5. Auf `main` committen und pushen.
6. **Nicht selbst releasen.** Kevin fragen: „Soll ich das auf GitHub releasen?“ Erst nach seinem ausdrücklichen Ja: `git push origin main:release`. Der Workflow `release.yml` baut dann das Release `v<version>` mit `climate-heatmap-card.js` (Einzeldatei aus `dist/single/`). Danach prüfen, ob das Release mit der Datei entstanden ist.

## Regeln

- Kevins Dashboards nur ändern, wenn er darum bittet. Ein eigenes Testdashboard gibt es nicht mehr (das frühere `heatmap-test` ist gelöscht); getestet wird in der Testumgebung, live läuft die Karte im Klima-Dashboard (`dashboard-temperatur`). Es gehört Kevin; bei Änderungen vorher neu lesen, er bearbeitet es oft parallel.
- Tags lassen sich aus Claude-Sitzungen nicht pushen; Releases laufen deshalb über den Branch `release`.
- Ein Release-Stand muss vorher in HA getestet sein.

## Aufbau

- `src/climate-heatmap-card.ts` – Karte; `src/editor.ts` – grafischer Editor (wird im HA-Build als eigene Datei nachgeladen); `src/discovery.ts` – automatische Erkennung aus Bereichen; `src/defaults.ts`, `src/editor-strings.ts` – Standardwerte und Texte (de/en).
- `build.mjs` – zwei Builds: geteilt für den HA-Upload (`dist/`), Einzeldatei für Releases (`dist/single/`).
- `test/` – Headless-Chrome-Testumgebung mit HA-Attrappen; echte Zustände holt `test/raw-template.jinja` per `ha_eval_template` (Ergebnis als `test/raw.json`, wird nicht eingecheckt).
