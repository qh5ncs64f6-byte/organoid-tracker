# Organoid Tracker

Eine kleine PWA (Progressive Web App) zur Dokumentation von Organoidlinien mit
täglichen Fotos, automatischem Zuschnitt des Okular-Rands und Verlaufsansicht.

Alle Daten (Bilder + Metadaten) werden **nur lokal auf dem jeweiligen Gerät**
gespeichert (IndexedDB). Es gibt keinen Server, keine Cloud, keine Internetpflicht
im Betrieb – nur zum Installieren wird einmalig eine URL benötigt.

## Installation auf dem iPhone (und Mac)

1. **Hosten via GitHub Pages** (kostenlos, ca. 5 Minuten):
   1. Bei [github.com](https://github.com) einloggen (Account erstellen, falls nötig).
   2. Neues **Repository** anlegen, z.B. `organoid-tracker` (öffentlich, ohne README).
   3. Alle Dateien aus diesem Ordner in das Repository hochladen
      (im Browser: "Add file" → "Upload files", alle Dateien + den `icons`-Ordner
      per Drag & Drop hineinziehen, dann "Commit changes").
   4. Im Repository zu **Settings → Pages** gehen.
   5. Unter "Source" **"Deploy from a branch"** wählen, Branch `main`, Ordner `/root` → **Save**.
   6. Nach ca. 1 Minute ist die App erreichbar unter:
      `https://DEIN-BENUTZERNAME.github.io/organoid-tracker/`

2. **Auf dem iPhone installieren:**
   1. Die URL oben in **Safari** öffnen (muss Safari sein, nicht Chrome).
   2. Auf das **Teilen-Symbol** tippen (Quadrat mit Pfeil nach oben).
   3. **"Zum Home-Bildschirm"** wählen.
   4. Die App erscheint als Icon auf dem Home-Bildschirm und startet im Vollbild,
      wie eine native App.

3. **Auf dem Mac nutzen:** einfach dieselbe URL in Safari/Chrome öffnen.
   Optional lässt sie sich auch dort zum Dock hinzufügen.

## Mac ↔ iPhone abgleichen

Da die Daten pro Gerät lokal gespeichert sind, unter **Einstellungen** in der App:
- **"Alle Daten exportieren"** lädt eine Backup-Datei (`.json`) herunter.
- Diese Datei z.B. per AirDrop, iCloud Drive oder Mail auf das andere Gerät übertragen.
- Dort unter Einstellungen **"Backup importieren"** auswählen.

## Funktionen

- Organoidlinien anlegen und verwalten
- Fotos direkt in der App aufnehmen (Kamera) oder alte Bilder importieren
- Automatische Erkennung und Zuschnitt des runden Okular-Bereichs, mit
  Vorschau zum manuellen Nachjustieren (Ecken ziehen)
- Pro Bild: Datum, Proben-ID (Toggle-Liste), Vergrößerung (Toggle-Liste),
  Passage-Nummer, Notizen
- Verlaufsansicht pro Linie, gruppiert nach Tag, filterbar (7 Tage / 30 Tage / alle)
- Funktioniert offline nach dem ersten Laden

## Updates später einspielen

Wenn ich die App später erweitere, einfach die geänderten Dateien erneut ins
GitHub-Repository hochladen (überschreiben) – GitHub Pages aktualisiert sich
automatisch. Beim nächsten Öffnen auf dem iPhone lädt der Service Worker die
neue Version.
