# Climate Heatmap Card (Deutsch)

Eine Dashboard-Karte für Home Assistant, die jeden Raum als farbige Kachel zeigt – Temperatur, Feuchte oder CO₂ auf einen Blick – zusammen mit dem, was im Raum passiert: Heizkörper (gefüllt nach Ventilöffnung), Klimaanlagen (gefüllt nach Lüfterstufe), Lüfter, Fenster und Rollos.

Die Karte funktioniert **ohne Konfiguration**: Räume, Etagen, Sensoren und Geräte kommen aus deinen Bereichen. Alles lässt sich im grafischen Editor anpassen, YAML ist nicht nötig.

🇬🇧 [English README](README.md) – dort steht auch die vollständige Liste aller Optionen.

![Climate Heatmap Card](docs/images/card-dark.png)

## Funktionen

- **Automatische Einrichtung** aus Bereichen und Etagen, optional nach Etage gruppiert
- **Temperatur, Feuchte und CO₂** mit Umschalter; Farbstufen global oder pro Raum einstellbar
- **Heizkörper** gefüllt nach Ventilöffnung, leuchten beim Heizen; der Ventilsensor wird automatisch gefunden
- **Klimaanlagen** gefüllt nach Lüfterstufe, gefärbt nach Modus, „A“ bei Automatik
- **Lüfter, Fenster/Türen und Rollos** – mehrere Fenster/Türen bzw. Rollos eines Raums werden zu einem Symbol zusammengefasst (Tippen zeigt alle); die Fenster-Gruppe wird rot, sobald eins offen ist
- **Leckagesensoren**: in der Feuchte-Ansicht als Tropfen; bei Wasser blinkt die Kachel in jeder Ansicht rot
- **Warnung bei offenem Fenster**: Die Kachel blinkt rot, wenn ein Fenster offen ist, während geheizt oder gekühlt wird
- **Solltemperatur** der laufenden Thermostate, klein und grau neben dem Istwert
- **Trendpfeil**: zeigt die aktuelle Richtung (letzte 20 Minuten) oder, wenn sich dort nichts getan hat, die Änderung in der letzten Stunde
- **Absolute Feuchte und Lüftungsempfehlung**: Die Feuchte-Ansicht zeigt die absolute Feuchte (g/m³) und ein Wind-Symbol, wenn innen deutlich mehr Wasser in der Luft ist als draußen (gelb: Lüften sinnvoll, rot: unbedingt lüften)
- **Zusätzliche Kacheln** („Sonstiges“) für Orte ohne Bereich, z. B. PC-Schrank oder Warmwasser, mit eigenen Indikatoren
- **Hintergrundbild** hinter den Kacheln, mit Abdunklung und Unschärfe
- **Grafischer Editor** für alles, auf Deutsch und Englisch

## Installation

### Marketplace / HACS (empfohlen)

[![Repository in Home Assistant öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Scream4Life&repository=ha-climate-heatmap-card&category=plugin)

Oder von Hand:

1. Den **Marketplace** öffnen (ab Home Assistant 2026.11 unter *Einstellungen → Marketplace*, davor *HACS*).
2. `https://github.com/Scream4Life/ha-climate-heatmap-card` als benutzerdefiniertes Repository vom Typ **Dashboard** hinzufügen.
3. **Climate Heatmap Card** installieren und den Browser neu laden.

### Manuell

1. `climate-heatmap-card.js` aus dem [neuesten Release](https://github.com/Scream4Life/ha-climate-heatmap-card/releases/latest) herunterladen.
2. Nach `config/www/climate-heatmap-card.js` kopieren.
3. Ressource anlegen: *Einstellungen → Dashboards → ⋮ → Ressourcen → Hinzufügen*, URL `/local/climate-heatmap-card.js?v=1`, Typ **JavaScript-Modul**. Nach jedem Update `v` erhöhen.

## Benutzung

Karte über die Kartenauswahl hinzufügen („Climate Heatmap Card“). Sie startet mit der automatischen Erkennung; im Editor passt du sie an:

| Reiter | Inhalt |
|---|---|
| **Allgemein** | Titel, Messgröße, Umschalter, Etagen, Nebenwerte, Warnungen, Solltemperatur, Trend, Kachel-Mindestbreite, maximale Spaltenzahl, Tipp auf das Raum-Icon, Lüftungsempfehlung, Hintergrundbild |
| **Räume** | Räume an/aus, Filter nach Etage oder Bereich, Rollo-Erkennung. Pro Raum: Name, Icon, Sensoren, Heizkörper mit Ventilsensor, Klimaanlagen, Lüfter, Fenster, Rollos, Zusatzwerte, Indikatoren, „Anzeigen bei“, eigene Schwellwerte |
| **Schwellwerte** | Farbstufen je Messgröße („unter X“ mit zwei Verlaufsfarben), Stufen hinzufügen/löschen, auf Standard zurücksetzen |
| **Sonstiges** | Zusätzliche Kacheln mit eigenen Sensoren und Indikatoren |

## iPhone-Widgets

Die Heatmap gibt es auch als Widget für den iPhone-Homescreen, auf zwei Wegen:

| | Scriptable | Claude-Widget (Beta) |
|---|---|---|
| Voraussetzung | kostenlose App [Scriptable](https://scriptable.app), ein langlebiges Zugangstoken aus Home Assistant | Claude-App mit einem Plan, der Homescreen-Widgets (Beta) enthält, iOS 26.4 oder neuer, Home Assistant mit Claude verbunden |
| Einrichtung | Script kopieren, ein paar Zeilen anpassen | Widget im Chat beschreiben – Claude baut es |
| Aktualisierung | etwa alle 10 Minuten (iOS entscheidet), Tippen lädt neu | etwa alle 30 Minuten (iOS entscheidet) |
| Tippen | lädt neu und öffnet das Dashboard in der Home-Assistant-App | öffnet einen Web-Link (siehe Tipp unten) |

### Scriptable

<img src="docs/images/widget-scriptable.png" width="360" alt="Scriptable-Widget">

1. [Scriptable](https://scriptable.app) aus dem App Store installieren.
2. Neues Script anlegen und [`examples/scriptable/climate-heatmap-widget.js`](examples/scriptable/climate-heatmap-widget.js) hineinkopieren.
3. Oben im Block `CONFIG` anpassen: Adresse(n) von Home Assistant (zuerst lokal, dann von unterwegs), das Dashboard, das beim Tippen aufgeht, und deine Räume mit ihren Sensoren. Die Farbstufen sind die Standardwerte der Karte – eigene Schwellwerte dort übernehmen.
4. Das Script einmal in Scriptable starten. Es fragt nach einem **langlebigen Zugangstoken** (Home Assistant: *Profil → Sicherheit → Langlebige Zugangstoken*) und speichert es im iOS-Schlüsselbund.
5. Ein Scriptable-Widget auf den Homescreen legen (klein, mittel oder groß), lange drücken → *Widget bearbeiten* → das Script wählen. Optionaler **Parameter**: `temp` (Standard), `hum` oder `co2`.

Alle Werte kommen mit einer einzigen Anfrage über `/api/template`. Ist Home Assistant nicht erreichbar, zeigt das Widget die letzten Werte und im großen Widget die Uhrzeit in Orange.

### Claude-Widget (Beta)

<img src="docs/images/widget-claude.png" width="360" alt="Claude-Widget">

1. Home Assistant mit Claude verbinden (zum Beispiel über den Server [ha-mcp](https://github.com/homeassistant-ai/ha-mcp)), damit Claude deine Sensoren lesen kann.
2. In der Claude-App auf dem iPhone das Widget beschreiben, zum Beispiel:

   > Baue mir ein iPhone-Widget „Klima-Heatmap“, das Temperatur, Feuchte und CO₂ meiner Räume aus Home Assistant zeigt, eingefärbt wie die Climate-Heatmap-Karte auf meinem Dashboard `dashboard-temperatur`. Mittlere Größe: Wohnzimmer, Büro, Kinderzimmer und Schlafzimmer als 2×2-Kacheln. Tippen soll das Dashboard öffnen.

3. Claude liest die Kartenkonfiguration und deine Sensoren, baut das Widget und zeigt eine Vorschau. Änderungen wünschst du dir im selben Chat („Temperatur größer, Feuchte grau“ …).
4. Auf den Homescreen legen: lange drücken → *Bearbeiten* → *Widget hinzufügen* → *Claude* → Widget auswählen.

**Tipp – beim Tippen die Home-Assistant-App öffnen:** Ein Widget darf nur `https`-Links öffnen. Lege eine kleine Weiterleitungsseite als `config/www/klima.html` an und lass das Widget `https://<deine-ha-adresse>/local/klima.html` öffnen:

```html
<!doctype html><meta charset="utf-8"><title>Klima</title>
<script>location.href = "homeassistant://navigate/dashboard-temperatur";</script>
<a href="homeassistant://navigate/dashboard-temperatur">Home Assistant öffnen</a>
```

Dateien in `config/www` kann jeder ohne Anmeldung abrufen, der die Adresse kennt – die Seite enthält nur die Weiterleitung, keine Daten.

## Lizenz

[MIT](LICENSE)
