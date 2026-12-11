# Dokumentation

[Projekt und Schnellstart](../README.md)

Die folgenden Anleitungen beschreiben den aktuellen Ablauf. Englische Bedienungs- und Entwicklungsanleitungen wurden aus der früheren langen README ausgelagert; Formatbeschreibungen und Autorenprompts bleiben deutsch. Historische Berichte sind weiter unten getrennt aufgeführt.

## Nutzung und Betrieb

| Ziel | Einstieg |
| --- | --- |
| Lernen, Ergebnisansicht und Tastenkürzel | [Study guide](study-guide.md) |
| Import/Export, Backups, Speicherorte und Wiederherstellung | [Data guide](data.md) |
| OpenRouter einrichten, Schlüssel, Modelle und Fehler prüfen | [OpenRouter](openrouter.md) |
| Lokal entwickeln, Desktop/Mobile bauen und Releases prüfen | [Development and releases](development.md) |
| Aufgabentypen, Zahlen, Toleranzen und Generierung verstehen | [Aufgabentypen](task-types.md) |
| Wiederholungen, Zusatzüben und Lernpfad-Nachweise verstehen | [Lernregeln](learning-policy.md) |
| Vorhandene Karten gezielt ändern oder ergänzen | [Zusatz-JSON](json-supplements.md) |
| Stapelbilder und Benachrichtigungen | [Stapelbilder](deck-covers.md) · [Benachrichtigungen](notifications.md) |

## Inhalte erstellen und importieren

Die Prompts sind vollständige Kopiervorlagen. Formatbeispiele und Schema beschreiben die technische Struktur; sie ersetzen keine fachliche Prüfung generierter Inhalte.

| Inhalt | Prompt | Importierbares Beispiel |
| --- | --- | --- |
| Neue Karten | [Karten erstellen](flashcard-prompt.md) | [Alle Aufgabentypen](task-types.example.json) |
| Karten aktualisieren | [Stapel überarbeiten](flashcard-update-prompt.md) | [Zusatzdatei](json-supplements.example.json) |
| Lernpfad | [Lernpfad erstellen](learning-path-prompt.md) | [Grundbeispiel](learning-path.example.json) · [Runden](learning-path.rounds.example.json) |
| Ausführbare Coding-Aufgaben | [Format und Laufzeit](development.md#local-coding-exercises) | [Coding-Grundlagen](coding-basics.example.json) |

[Lernpfad-Schema](learning-path.schema.json): Version 1 und 2; ausführbare Coding-Aufgaben benötigen Version 2. Die Laufzeit prüft zusätzliche Beziehungen zwischen Feldern und IDs. JSON erhält interaktive Aufgaben und Lernstände; CSV/TXT-Reimport erzeugt Textkarten.

## Prüfungen

Die aktuellen Befehle stehen unter [Entwicklung und Tests](development.md#install-and-run) und [UI-Review](development.md#ui-review-gallery). Maßgeblich für den aktuellen Arbeitsstand ist ein neuer Prüflauf, nicht eine Testzahl aus einem Bericht. Electron-Screenshots prüfen Chromium-Layouts und ersetzen keine nativen Geräte- oder Safari/WebKit-Tests.

## Historische Berichte und eingefrorene Prüfungen

Diese Dateien dokumentieren den damaligen Stand. Ihre Befunde, Versionsangaben und Testzahlen sind keine aktuellen Freigaben. Sie bleiben an ihren bisherigen Pfaden, damit bestehende Verweise erhalten bleiben.

| Zeitraum | Bericht |
| --- | --- |
| Dezember 2026 | [App-Review](review-2026-12-11.md) · [Nachverfolgung](review-remediation-2026-12-11.md) |
| November 2026 | [Forschungsabgleich](lernstrategien-abgleich-2026-11-10.md) · [Aufgabentypen-Review](task-types-review-2026-11-13.md) |
| November 2026 | [Aufgabenqualität: Umsetzungsplan](task-quality-implementation.md) · [Abnahmebericht](task-quality-validation.md) |
| Oktober 2026 | [Plattformprüfung](platform-completeness-2026-10-06.md) · [Design-Review](design-review-task-types-2026-10-14.md) |
| Promptvergleich | [Methodik und Ergebnisse](prompt-quality/README.md) · [eingefrorene Lernpfad-Baseline](prompt-quality/learning-path-baseline.md) |

`prompt-quality/prompts/` und `prompt-quality/runs/` enthalten eingefrorene Eingaben und Ergebnisse für reproduzierbare Vergleiche. Für neue Inhalte die oben verlinkten aktuellen Autorenprompts verwenden; historische Prüfdaten nicht nachträglich an neue Regeln anpassen.
