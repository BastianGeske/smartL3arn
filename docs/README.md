# Dokumentation

[Projekt und Schnellstart](../README.md)

Die folgenden Anleitungen beschreiben den aktuellen Ablauf. Englische Bedienungs- und Entwicklungsanleitungen wurden aus der früheren langen README ausgelagert; Formatbeschreibungen und Autorenprompts bleiben deutsch.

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
| Lernpfad | [Lernpfad erstellen](learning-path-prompt.md) | [Grundbeispiel](learning-path.example.json) · [Runden](learning-path.rounds.example.json) · [Version 3](learning-path.v3.example.json) |
| Ausführbare Coding-Aufgaben | [Format und Laufzeit](development.md#local-coding-exercises) | [Coding-Grundlagen](coding-basics.example.json) |

[Lernpfad-Schema](learning-path.schema.json): Version 1 bis 3; ausführbare Coding-Aufgaben benötigen mindestens Version 2, Version 3 verlangt in Prüfungen selbst erzeugte Antworten. Die Laufzeit prüft zusätzliche Beziehungen zwischen Feldern und IDs. JSON erhält interaktive Aufgaben und Lernstände; CSV/TXT-Reimport erzeugt Textkarten.

## Prüfungen

Die aktuellen Befehle stehen unter [Entwicklung und Tests](development.md#install-and-run) und [UI-Review](development.md#ui-review-gallery). Maßgeblich für den aktuellen Arbeitsstand ist ein neuer Prüflauf, nicht eine Testzahl aus einem Bericht. Electron-Screenshots prüfen Chromium-Layouts und ersetzen keine nativen Geräte- oder Safari/WebKit-Tests.

## Promptvergleich

[Methodik und Ergebnisse](prompt-quality/README.md) · [eingefrorene Lernpfad-Baseline](prompt-quality/learning-path-baseline.md). `prompt-quality/prompts/` enthält eingefrorene Eingaben für reproduzierbare Vergleiche; Ergebnisläufe und datierte Berichte bleiben lokal und werden nicht versioniert.
