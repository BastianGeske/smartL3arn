# Aufgabentypen und Antwortformate

Im Karteneditor legt **Aufgabentyp** die Darstellung und das Antwortfeld fest.
Smart Study verwendet die interaktiven Felder, wenn **Antwort eingeben** aktiv ist.
Der Standardmodus und Smart Study ohne Antworteingabe zeigen die Aufgaben und
anschließend die Musterlösung. Die Lernbewertung bleibt immer manuell.
Freie Textantworten werden lokal anhand der Musterlösung selbst bewertet;
Zeichenähnlichkeit liefert kein Richtig/Falsch-Urteil. Strukturierte Antworten
und optionale KI-Prüfungen erhalten fachliches Feedback.

Nach Nochmal/Schwer gilt in beiden Modi eine gespeicherte Pause von zehn Minuten
für diese Karte. Andere Karten können weitergelernt werden. Freiwilliges Üben
verändert keine FSRS-Fälligkeiten. JSON erhält `practiceAvailableAt` in den
Kartenstatistiken und die Kennzeichnung `practice` an Übungssitzungen.

| `task.kind` | Eingabe und Lösungskonfiguration |
| --- | --- |
| `short_text` | Einzeilige Antwort; `back` ist die Musterantwort. |
| `long_text` | Mehrzeilige Erklärung; `back` ist die Musterantwort. |
| `calculation` | `answer.kind`: `number`, `fraction`, `quantity` oder `formula`. |
| `single_choice` | `options: [{id, text}]`, genau eine ID in `correctIds`. |
| `multiple_choice` | `options: [{id, text}]`, alle richtigen IDs in `correctIds`. |
| `true_false` | `correct: true` oder `false`. |
| `cloze` | Platzhalter `{{ID}}` in `front`; `gaps: [{id, kind, answer}]`. |
| `matching` | `pairs: [{id, left, right}]`; eine ID bezeichnet das richtige Paar. |
| `ordering` | `items: [{id, text}]`; `correctOrder` enthält jede ID genau einmal. |

## Mathematik

- `number`: `value` als Zeichenkette, optional eine der unten beschriebenen Prüfregeln.
- `fraction`: ganzzahlige `numerator` und `denominator` als Zeichenketten; der Nenner muss ungleich null sein. Lernende können auch eine Dezimalzahl eingeben.
- `quantity`: `pairs: [{value, unit}]` enthält alle erlaubten Wert-Einheit-Paare; optional `tolerance`. Beispielsweise sind `5 m` und `500 cm` beide richtig, wenn beide hinterlegt sind. Andere Umrechnungen werden nicht automatisch angenommen. Groß-/Kleinschreibung der Einheit bleibt relevant.
- `formula`: `value` enthält LaTeX. Der visuelle Editor bietet eine Symboltastatur; der LaTeX-Modus bearbeitet denselben Inhalt und zeigt eine Vorschau.

Die Symboltastatur folgt dem Hell-/Dunkelmodus der App. Fehlermeldungen bleiben
darüber sichtbar. Reicht die Bildschirmhöhe nicht für Tastatur und Formel,
schließt sie mit einem Hinweis; die Eingabe bleibt erhalten und LaTeX ist verfügbar.

Dezimalkomma und Dezimalpunkt sind gleichwertig. Werte und Brüche werden exakt
verglichen, einschließlich Vorzeichen und großer Zahlen. Ohne Prüfregel gilt ein
exakter Vergleich; `1/3` ist beispielsweise nicht gleich `0.333`. Wissenschaftliche
Notation ist möglich; Eingaben werden auf 2048 Zeichen und Exponenten bis ±1000
begrenzt. Die App führt keine eingegebenen Programme oder beliebigen Ausdrücke aus.

Text mit `\(...\)` stellt eingebettete Formeln dar; `\[...\]` stellt Formelblöcke
dar. Zusätzlich werden geschlossene `$…$`- und `$$…$$`-Begrenzer als Mathematik erkannt. Ein einzelnes, nicht geschlossenes Dollarzeichen bleibt Text. In neuen Inhalten sind die LaTeX-Begrenzer vorzuziehen, damit Geldbeträge nicht versehentlich als Formel erkannt werden.
Ungültiges LaTeX wird sichtbar als Quelle dargestellt.

Rechenaufgaben können `solutionSteps: [{kind: "text" | "math", value}]` enthalten.
Lernende können ihren eigenen Rechenweg aus Text- und Formelzeilen ergänzen.
Im KI-Modus wird dieser unabhängig vom Ergebnis geprüft. Ohne KI bewerten Lernende
ihren Rechenweg und lokal nicht prüfbare Formeln selbst. Ergebnis und Rechenweg
erhalten getrenntes Feedback; eine andere gültige Lösungsmethode ist zulässig.
KI-Eingaben sind auf 4000 UTF-16-Zeichen je Feld begrenzt. Bei Fehlern bleiben
alle Eingaben erhalten. Für Formel und Rechenweg wird zusammen eine Anfrage gesendet.

Bei Formelkarten vergleicht die App algebraische Terme lokal an 20 reproduzierbaren
Stichproben mit exakter Bruchrechnung. Ein Gegenbeispiel genügt für eine Abweichung.
Konstanten werden einmal ausgewertet. Unterstützt sind einzelne Buchstaben als
Variablen, Grundrechenarten, implizite Produkte wie `2x` und `xy`, Klammern,
`\frac{x}{2}` einschließlich kompakter MathLive-Brüche wie `\frac12`, π als
symbolische Konstante und ganzzahlige Potenzen von −64 bis 64. Bei Formeln
wie `A=\pi r^2` darf die Antwort `A=` weglassen. Steht die Variable auf beiden
Seiten, muss es dieselbe sein. Sie darf im zu vergleichenden Term nicht vorkommen.
Gemischte Zahlen wie `2\frac12` bleiben wegen der mehrdeutigen Schreibweise offen.
Enthält der Bruch Variablen wie in `2\frac{x}{2}`, gilt er als Produkt.
Die Prüfung gilt auch für
bestehende Karten. Sie prüft den Wert des Terms. So gilt bei einer Faktorisierung
auch der unveränderte Ausgangsterm als gleichwertig.
Ableitungen wie `\frac{dy}{dx}` gelten nur bei gleicher Schreibweise als richtig.
Jede andere Antwort dazu bleibt zur Selbsteinschätzung offen.

Stichproben können Unterschiede und Definitionslücken übersehen. Bei einseitig
undefinierten Stichproben ohne Gegenbeispiel, weniger als 20 gültigen Punkten
nach 60 Versuchen, allgemeinen Gleichungen, Funktionen oder zu komplexen Ausdrücken bleibt
die Bewertung offen. Das gilt auch für Terme über 500 Zeichen. Identische Terme
in zusätzlichen Schreibweisen wie `\sqrt{x}`, `x_1`, `2^n` und `\sin(x)` werden
nach einer Syntaxprüfung und mindestens einer definierten Auswertung lokal
bestätigt. Das erweitert die Prüfung nicht auf verschieden geschriebene Wurzeln
oder Funktionen.

Im KI-Modus werden passende Terme, Zahlen-, Bruch- und Einheitenergebnisse lokal
bestätigt. Abweichende Ergebnisse prüft die KI auf gleichwertige Schreibweisen;
andere Werte oder Vorzeichen bleiben falsch. Wird ein Rechenweg mitgeschickt,
prüft die KI ihn getrennt vom Ergebnis, bei einem abweichenden Ergebnis gemeinsam
in einer Anfrage. Andere strukturierte Typen werden auch im KI-Modus lokal geprüft.

## Codebeispiele in Karten

Fragen, Musterlösungen und Erklärungen zeigen Markdown-Codeblöcke mit erhaltener
Einrückung, kompakten Zeilenabständen, Zeilennummern und Syntaxfarben für die
vorhandenen unterstützten Sprachen. Verwende drei Backticks mit Sprachkennung
(z. B. cpp oder typescript), den Quelltext und eine eigene Abschlusszeile mit drei
Backticks. In JSON werden die Zeilenumbrüche als `\n` kodiert. Klar erkennbare
unmarkierte Codeabschnitte vorhandener Karten erhalten ebenfalls diese Ansicht;
bei mehrdeutigem Text sind explizite Codeblöcke zuverlässiger. Die Anzeige ist
schreibgeschützt und führt keinen Code aus. Lange Codezeilen scrollen innerhalb
des Blocks horizontal. Gespeicherte Inhalte und Lernstände werden nicht verändert.

## Import, Speicherung und Export

[Beispieldeck für alle Typen](task-types.example.json) über **Import JSON** importieren.
Für eigene Inhalte gibt es die vollständige [Promptvorlage](flashcard-prompt.md).
`front` ist erforderlich. Freie Textkarten benötigen zusätzlich `back`. Bei
strukturierten Aufgaben sind die Daten in `task` maßgeblich; `back` kann fehlen
und wird als lesbare Musterlösung daraus erzeugt.
`explanation` ergänzt die Musterlösung. Bei Textaufgaben steht die Musterantwort
weiterhin direkt in `back`.

Jede Lücke benötigt eine eindeutige ID und mindestens einen passenden Platzhalter
in `front`. `gaps[].kind` ist `text` oder `number`; `alternatives` kann zusätzliche
gültige Antworten enthalten. Textlücken verwenden einen normalisierten Vergleich; Groß-/Kleinschreibung und
Leerzeichen werden normalisiert, Umlaute und andere Diakritika bleiben erhalten.
„schon“ ersetzt daher nicht „schön“. Zahlenlücken verwenden einen mathematischen Vergleich.

IDs müssen eindeutig sein. Eine Aufgabe darf höchstens 50 Elemente enthalten.
Sortiertexte sowie linke und rechte Zuordnungsbegriffe müssen jeweils eindeutig
sein; dafür werden äußere Leerzeichen entfernt und Unicode-Zeichen mit NFKC
normalisiert. Doppelte Beschriftungen werden auch beim Import abgelehnt.
Unbekannte Aufgabentypen und ungültige Konfigurationen werden beim Import abgelehnt.
Bestehende Karten ohne `task` bleiben Textkarten mit ihren bisherigen Lernständen.
Neue Typdaten bleiben nach Neustarts und beim JSON-Export/-Import erhalten.

JSON ist das vollständige Austauschformat. CSV und Anki-TXT exportieren eine
lesbare Frage einschließlich Optionen und eine Musterlösung; ein erneuter Import
erzeugt Textkarten. Dabei werden interaktive Typdaten nicht übernommen.

Optionen, Zuordnungen und Reihenfolgen werden pro Versuch gemischt. Während
Eingabe und Wiederholungsanfragen bleibt ihre Reihenfolge stabil. Enter prüft
einzeilige Eingaben; Strg/Cmd+Enter prüft auch mehrzeilige Eingaben. Sortieraufgaben
lassen sich mit den Aufwärts-/Abwärts-Schaltflächen vollständig per Tastatur lösen.

## Technische Prüfung

`npm test` prüft Bewertung, Import/Export, Editor und Eingabekomponenten.
Nach `npm run build:web` prüft `npm run test:tasks:ui` alle zwölf Antwortformate
im echten Electron-Fenster auf Desktop- und Mobilgröße. Der Test verwendet ein
isoliertes Profil, Beispieldaten und eine simulierte KI. Aufnahmen liegen unter
`design-evidence/task-types/`; externe Netzwerkanfragen werden im Test blockiert.

`npm run test:design` prüft zusätzlich Hauptansichten auf Desktop-/Mobilbreiten
und bis 400 % Zoom. Den aktuellen Galerie-Ablauf beschreibt die
[Entwicklungsanleitung](development.md#ui-review-gallery). Das
[Design Review von Oktober 2026](design-review-task-types-2026-10-14.md) ist eine historische Momentaufnahme.

## Qualitätshinweise und Einzelkarten

### Abruf, Verständnis und Anwendung

Die Autorenprompts wählen den Typ nach der geforderten Leistung. Soll ein Begriff,
eine Erklärung oder ein Verfahren selbstständig verfügbar sein, bevorzugen die
Kartenprompts offene Aufgaben. Auswahlaufgaben bleiben sinnvoll, wenn das Abgrenzen
plausibler Alternativen zum Lernziel gehört. Zuordnungen und Reihenfolgen stellen
Antwortmaterial bereit; sie belegen deshalb nicht automatisch, dass Lernende die
Elemente auch selbst nennen könnten. Es gibt keine feste Typenquote.

Das ist eine redaktionelle Entscheidung für diese Lernziele, keine allgemeine
Überlegenheit offener Fragen: Auch Multiple Choice kann mit korrigierendem Feedback
das spätere Lernen verbessern. Erfolgreicher Abruf und Vorwissen beeinflussen die
Wirkung ebenfalls ([Smith & Karpicke, 2014](https://learninglab.psych.purdue.edu/downloads/2014/2014_Smith_Karpicke_Memory.pdf)).
Transfer auf neue Anwendungen folgt nicht automatisch aus richtigen Antworten auf
bekannte Fragen ([Pan & Rickard, 2018](https://pubmed.ncbi.nlm.nih.gov/29733621/)).

Offene Musterlösungen benennen wenige überprüfbare Kernaussagen und akzeptieren
fachlich gleichwertige Formulierungen. Programmierziele brauchen eigenen Code,
etwa eine Reparatur oder Ergänzung. Eine `long_text`-Karte kann dafür Quelltext und
Bewertungskriterien enthalten; die Kartenansicht führt ihn nicht aus. Lokale
Selbstbewertung und optionale KI-Prüfung bleiben die vorhandenen Bewertungswege.
Lernpfade verwenden ihre gesonderten `written`- und `coding`-Regeln: Freitext ist
kein zulässiger lokaler Lernpfad-Aufgabentyp. Nötige Grundlagen gehören dort vor
die Aufgaben in Erklärung und Beispiel.

Beim manuellen Bewerten sollte ein erratener Treffer nicht als sicherer Abruf
gelten. Aussagekräftiger für Behalten und Anwendung ist ein späterer Versuch ohne
Antwortvorgaben beziehungsweise mit einem neuen passenden Fall. Dies ist eine
Lernempfehlung; die App erkennt Raten nicht automatisch und die Änderung fügt
keine neue Bewertung oder Messung hinzu.

Bei einer angeforderten Überarbeitung wird jede Karte auf Quellenbezug,
eigenständiges Lernziel, Lösungshinweise, notwendiges Vorwissen und Bewertbarkeit
geprüft. Ein bloßer Austausch von `task.kind` reicht häufig nicht. Bestehende IDs
bleiben nur bei demselben Lernziel erhalten; der Zusatzimport erhält deren Verlauf
auch bei einem Typwechsel. Frühere Auswahlerfolge sind kein zusätzlicher Nachweis
für freien Abruf. Neue eigenständige Lernziele starten als neue Karten. Die Prompts
ändern keine vorhandenen Stapel automatisch.

### Hinweise im Editor und nach dem Import

Der Karteneditor erklärt den Einsatz jedes Typs und zeigt bei technisch gültigen
Karten redaktionelle Hinweise: mehr als fünf Zuordnungspaare, mehr als zwei
Lücken, mehr als sechs Sortierelemente, fehlende Erklärungen bei Auswahl/Wahr-Falsch
sowie Mehrfachauswahl mit nur einer oder ausschließlich richtigen Optionen.
Diese Hinweise verhindern das Speichern nicht. Bei genau einer richtigen Option
kann bewusst auf Einfachauswahl gewechselt werden; Optionen und richtige ID bleiben erhalten.

Nach JSON-Import erscheint bei Bedarf eine zusammengefasste Liste betroffener
Karten. Sie führt direkt zur Bearbeitung und aktualisiert sich nach Korrekturen.
Die Liste ist ausblendbar und zeigt höchstens 20 betroffene Karten pro Seite.
Die Hinweise sind keine fachliche Inhaltsprüfung; alte gültige Decks bleiben gültig.

Gespeicherte Zuordnungen lassen sich außerhalb einer Lernsitzung über
**In Einzelkarten aufteilen** im Karteneditor bearbeiten. Änderungen an der
Originalkarte zuerst speichern. Einen gemeinsamen Kontext eingeben oder die
Fragen einzeln formulieren, gewünschte Paare auswählen und Fragen/Antworten prüfen.
Die gemeinsame Begründung bleibt in der Originalvorschau sichtbar; nur passende
Teile sollten in einzelne Antworten übernommen werden.

Die neuen Kurzantwortkarten bekommen eigene IDs und neue Lernstände. Das Original
bleibt standardmäßig erhalten; Ersetzen ist eine ausdrückliche Auswahl und entfernt
nur die Originalkarte und ihre zugehörigen Kartenstatistiken. Die Änderungen werden
zusammen gespeichert. Bei einem Speicherfehler bleiben Bibliothek und Entwürfe erhalten.

Die [Erstellungsvorlage](flashcard-prompt.md), der
[Promptvergleich](prompt-quality/README.md) und der
[Umsetzungsbericht](task-quality-validation.md) erläutern die Regeln und ihre Prüfung.

## Zahlen, Toleranzen und generierte Aufgaben

Punkt und Komma sind Dezimalzeichen: `3.141` und `3,141` bedeuten denselben Wert. `1.000` ist deshalb 1. Für Tausendergruppen eignen sich `1 000`, geschützte oder schmale geschützte Leerzeichen; vollständige deutsche Gruppen vor einem Dezimalkomma wie `1.234,5` werden ebenfalls erkannt. Weitere Eingaben: `50%`, `1 1/2`, `3·10^2`, `3×10^2`, `3 x 10^2`, `3*10^2` und `3e2`. Im Austauschformat möglichst ungegliederte Zahlen verwenden. Steht in einer Zahlenlücke das `%` schon im Fragetext direkt hinter der Lücke, darf es mit eingegeben werden: `25%` zählt dort wie `25`.

Für `number` darf höchstens eine Prüfregel gesetzt werden.

| Feld | Beispiel | Prüfung |
| --- | --- | --- |
| `tolerance` | `"0.05"` | Absolute Abweichung höchstens 0,05 |
| `relativeTolerance` | `"0.01"` | Abweichung höchstens 1 % des Betrags der Musterlösung. Bei null gilt nur null. |
| `decimals` | `2` | Beide Werte auf 0 bis 15 Nachkommastellen runden |
| `significant` | `3` | Beide Werte auf 1 bis 15 signifikante Stellen runden |

Toleranzen sind nichtnegative Zahlenstrings. Die relative Toleranz wird im Editor
in Prozent eingegeben. Die Rundung erfolgt kaufmännisch, bei genau halben
Schritten von null weg. Bei zwei Nachkommastellen gelten für `3.14159` sowohl
`3,14` als auch `3,14159`. Die Karte speichert den ursprünglichen Wert und zeigt
die gerundete Lösung an.

Numerische Cloze-Lücken unterstützen `tolerance` als nichtnegativen Zahlenstring, z. B. `{"id":"n","kind":"number","answer":"1/3","tolerance":"0.001"}`. Ein leeres Editorfeld entfernt die Toleranz; dann wird exakt verglichen. Textlücken haben keine numerische Toleranz.

Bruchantworten unterstützen `reduced:true`; dann muss die Eingabe ein vollständig gekürzter Bruch sein. Gleichwertige Dezimalzahlen reichen dafür nicht aus.

Rechenaufgaben können `generation` enthalten, beispielsweise:

```json
{"kind":"calculation","answer":{"kind":"number","value":"0"},"generation":{"parameters":{"a":{"min":1,"max":20}},"answer":{"kind":"number","expression":"a/3"}}}
```

In der Frage steht der Parameter als `{a}`. Parameter sind ganzzahlig, auf −1.000.000 bis 1.000.000 begrenzt, mit höchstens zehn Namen. Antworten verwenden `expression` (number), `numerator`/`denominator` (fraction), `expressions` passend zu den Einheitenpaaren (quantity) oder `template` (formula). Die Berechnung verwendet die begrenzte Taschenrechner-Grammatik, kein JavaScript.

Karten erhalten pro Versuch eine Instanz. Lernpfad-Aktivitäten werden einmal beim Installieren mit Seed 1 konkretisiert und bleiben für gespeicherte Entwürfe stabil. Die Validierung prüft 32 Seeds. Zur Laufzeit werden bis zu 20 Ziehungen versucht, danach bis zu 20 mit dem validierten Seed 1; dies ist keine vollständige Prüfung des Parameterraums. Zahlen werden auf zwölf signifikante Stellen gerundet. Die automatische absolute Toleranz beträgt `max(1e-9, abs(Ergebnis) * 5e-12)`; bei quantity gilt das Maximum aller Paare. Eine explizite Prüfregel einschließlich `tolerance: "0"` ersetzt diese Vorgabe.

Das Lernpfad-Schema akzeptiert Version 1 und 2; ausführbare `coding`-Aktivitäten benötigen Version 2. Die Laufzeitvalidierung prüft zusätzlich Beziehungen wie eindeutige IDs, passende Sprachdateien und Mindest-/Höchstwerte von Parameterbereichen.
