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
| **Allgemein** | Titel, Messgröße, Umschalter, Etagen, Nebenwerte, Warnungen, Solltemperatur, Trend, Kachel-Mindestbreite, Tipp auf das Raum-Icon, Lüftungsempfehlung, Hintergrundbild |
| **Räume** | Räume an/aus, Filter nach Etage oder Bereich, Rollo-Erkennung. Pro Raum: Name, Icon, Sensoren, Heizkörper mit Ventilsensor, Klimaanlagen, Lüfter, Fenster, Rollos, Zusatzwerte, Indikatoren, „Anzeigen bei“, eigene Schwellwerte |
| **Schwellwerte** | Farbstufen je Messgröße („unter X“ mit zwei Verlaufsfarben), Stufen hinzufügen/löschen, auf Standard zurücksetzen |
| **Sonstiges** | Zusätzliche Kacheln mit eigenen Sensoren und Indikatoren |

## Lizenz

[MIT](LICENSE)
