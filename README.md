# RD-Fortbildung – Fortbildungsnachweis Rettungsdienst

Eine kleine App, mit der Rettungsdienstpersonal die jährlichen Pflichtfortbildungen erfasst:

- **Jahresübersicht:** angerechnete Stunden gegenüber den Pflichtstunden (Standard 30 Std), offene Stunden, Tage bis Jahresende
- **Zertifikate:** zu jeder Fortbildung ein oder mehrere Fotos/PDFs hinterlegen, mit Hinweis „X Fortbildungen ohne Zertifikat“
- **Fernunterricht:** wird nur bis zur Obergrenze angerechnet (Standard max. 10 Std/Jahr, davon mind. 2,5 Std synchron). Beide Werte sind einstellbar.
- **Geplante Termine:** Fortbildungen mit Datum in der Zukunft erscheinen schraffiert im Fortschrittsbalken als „geplant“, zählen aber noch nicht als abgeleistet. Ein Zertifikat kann erst ab dem Fortbildungstag hochgeladen werden.
- **Stunden oder UE:** Unterrichtseinheiten (45 oder 60 Min.) werden umgerechnet
- **Auswertung:** pro Jahr, Kategorie, Monat sowie Präsenz und Fernunterricht
- **Export:** PDF-Nachweis mit Unterschriftszeile und CSV für Excel
- **Datensicherung:** alles (auch Zertifikate) in einer Datei sichern und auf einem neuen Gerät wieder einspielen

**Alle Daten bleiben auf dem Gerät.** Es gibt keinen Server, kein Konto und kein Tracking. Die App ist eine *Progressive Web App (PWA)*: Sie läuft auf Android, iPhone/iPad und im Desktop-Browser, lässt sich auf dem Startbildschirm installieren und funktioniert danach auch ohne Internet.

---

## Auf GitHub veröffentlichen (GitHub Pages)

1. Auf GitHub ein neues Repository anlegen, z. B. `rd-fortbildung` (öffentlich, sonst braucht GitHub Pages ein kostenpflichtiges Konto).
2. Alle Dateien dieses Ordners hochladen:
   - im Browser: im Repository **Add file → Upload files**, den Inhalt des Ordners hineinziehen (auch die Ordner `icons` und `vendor`), dann **Commit changes**
   - oder mit Git:
     ```bash
     git remote add origin https://github.com/DEIN-NAME/rd-fortbildung.git
     git push -u origin main
     ```
3. Im Repository **Settings → Pages** öffnen. Unter *Build and deployment* bei **Source** „Deploy from a branch“ wählen, Branch **main** und Ordner **/ (root)**, dann **Save**.
4. Nach ein bis zwei Minuten ist die App erreichbar unter
   `https://DEIN-NAME.github.io/rd-fortbildung/`

## Auf dem Handy installieren

**Android (Chrome):** Adresse öffnen → Drei-Punkte-Menü → **App installieren** bzw. **Zum Startbildschirm hinzufügen**. Alternativ in der App unter *Einstellungen → App installieren* auf den Knopf tippen.

**iPhone / iPad (Safari):** Adresse in **Safari** öffnen → **Teilen** (Quadrat mit Pfeil) → **Zum Home-Bildschirm** → *Hinzufügen*.

> **Wichtig für iPhone:** Die App immer über das Symbol auf dem Home-Bildschirm öffnen. Safari löscht Daten von Webseiten, die man nur im Browser-Tab nutzt, nach einiger Zeit ohne Besuch. Installierte Apps auf dem Home-Bildschirm sind davon ausgenommen.

## Datensicherung

Weil alles nur auf dem Gerät liegt, gehen die Daten verloren, wenn die App gelöscht, der Browser-Speicher geleert oder das Handy getauscht wird. Unter **Export & Sicherung → Sicherung erstellen** entsteht eine `.json`-Datei mit allen Einträgen, Einstellungen und Zertifikaten. Diese z. B. in iCloud, Google Drive oder auf dem PC ablegen. Auf einem neuen Gerät mit **Sicherung einspielen** zurückholen. Die App erinnert nach 60 Tagen ohne Sicherung.

## Updates veröffentlichen

Nach einer Änderung an den Dateien in `sw.js` die Zeile `const VERSION = '...'` hochzählen (z. B. `v1.0.1`) und hochladen. Die installierte App meldet dann „Neue Version verfügbar – Neu laden“. Die gespeicherten Daten bleiben erhalten.

## Lokal ausprobieren

Service Worker brauchen `http://localhost` oder `https://`. Im Projektordner z. B.:

```bash
python3 -m http.server 8000
```

und dann `http://localhost:8000` öffnen.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche |
| `app.css` | Gestaltung (hell und dunkel) |
| `app.js` | Logik, Speicher (IndexedDB), PDF, Sicherung |
| `sw.js` | Offline-Zwischenspeicher |
| `manifest.webmanifest` | Name, Symbol, Farben für die Installation |
| `icons/` | App-Symbole |
| `vendor/` | jsPDF und jsPDF-AutoTable (MIT-Lizenz), Schrift Barlow (SIL Open Font License) |

## Hinweis

Die Anrechnungsregeln (Pflichtstunden, Fernunterricht) unterscheiden sich je nach Bundesland und Arbeitgeber. Bitte die Werte in den Einstellungen prüfen. Die App ersetzt keine offizielle Bescheinigung.
