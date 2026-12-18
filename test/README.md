# Testumgebung

1. `raw.json` neu holen: Vorlage `raw-template.jinja` per `ha_eval_template` rendern, Ergebnis als `test/raw.json` speichern.
2. `python3 mkmock.py` (im Ordner test/) erzeugt `mock.json`.
3. Bundles bauen (aus dem Projektordner):
   - Karte: `npx esbuild test/harness.js --bundle --format=esm --outfile=test/harness.bundle.js`
   - Editor: `npx esbuild test/editor-harness.js --bundle --format=esm --outfile=test/editor.bundle.js`
   - Fertiges Build testen: in einer Kopie von `editor-harness.js` `../src/climate-heatmap-card.ts` durch `../dist/climate-heatmap-card.js` ersetzen, die Zeile mit `../src/editor.ts` entfernen und `dist/climate-heatmap-card-editor.js` nach `test/` kopieren (die Karte lädt den Editor relativ zu sich selbst nach).

## Builds (`node build.mjs`)
- `dist/climate-heatmap-card.js` + `dist/climate-heatmap-card-editor.js`: für den Upload nach HA (`www/climate-heatmap-card/`), je < 64 KB, Editor wird erst beim Bearbeiten geladen.
- `dist/single/climate-heatmap-card.js`: alles in einer Datei, für GitHub/HACS.
- In `raw.json`/`mock.json` stehen echte Rollos alle auf zu; für Screenshots ggf. einzelne Positionen in `mock.json` ändern.
4. Karte rendern: `python3 shot.py '<config-json>' out.png <breite> [dark]`
5. Editor: `python3 edshot.py script.json` – Schritte `["js", "..."]`, `["shot", "datei.png"]`, `["print", "ausdruck"]`.
   Helfer im Browser: `edit(cfg, dark)`, `tab(n)`, `click(selector, idx)`, `forms()`, `formByLabel(text)`, `formSet(i, key, value)`, `last()` (zuletzt gemeldete Config), `picker()` (Kartenauswahl: Stub-Config + Vorschau), `CFG` (= cfg.json).
   `editor-stubs.js` ersetzt ha-form/ha-switch nur grob – die echten HA-Selektoren sehen anders aus.
