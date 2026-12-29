# Design-Audit nach Impeccable – 23. Dezember 2026

**Nachprüfung nach Umsetzung:** Alle sechs bestätigten Befunde sind im geprüften Umfang behoben. Der ursprüngliche Audit bleibt unten als Vorher-Beleg erhalten; Ergebnisse und Einschränkungen stehen im Abschnitt „Nachprüfung nach Umsetzung“ am Ende.

## Ergebnis

Die Oberfläche verwendet ein zusammenhängendes, produktspezifisches System für Bibliothek, Lernkarten, Smart Study und Lernpfade. Navigation, Flächen, Typografie, Formelanzeige und Bewertungsfarben sind wiedererkennbar. Das Integritätsurteil lautet **bestanden mit gezielten Korrekturen**. Ein Austausch des vorhandenen Designs ist durch die Befunde nicht begründet.

Die manuelle Impeccable-Rubrik ergibt **14/20: gute Grundlage, Schwachstellen beheben**. Sechs bestätigte Befunde: **P0: 0 · P1: 3 · P2: 3 · P3: 0**. Die Punktzahl beschreibt den unten genannten Prüfumfang und ist keine Konformitätsbescheinigung.

| Dimension | Punkte | Begründung |
| --- | ---: | --- |
| Barrierefreiheit | 2/4 | Beschriftete Hauptcontrols und funktionierende Tastaturbedienung; Lücken bei Kontrast, globalen Zeichenkürzeln und Zustandsinformationen. |
| Performance | 3/4 | Lokale Laufzeitstichprobe unauffällig, MathLive wird nachgeladen; größere Editor-Bundles und keine Messung auf schwachen Endgeräten. |
| Theming | 3/4 | Gemeinsame Tokens und funktionierende Hell-/Dunkelvarianten; der helle Muted-Token passt nicht zu allen Sekundärflächen. |
| Responsive Verhalten | 3/4 | Kein festgestellter horizontaler Überlauf in den geprüften Breiten und Zoomstufen; physische Geräte und Touchgesten nicht geprüft. |
| Integrität der Umsetzung | 3/4 | Kohärente visuelle Umsetzung; einzelne wiederkehrende Abweichungen zwischen sichtbarem Zustand und zugänglicher Semantik. |
| **Gesamt** | **14/20** | **Gezielt korrigieren, bestehendes Design bewahren.** |

## Prüfumfang und Methode

- Modus: **Operate**. Im Mittelpunkt stehen Aufgabenerledigung, Lesbarkeit und verlässliche Rückmeldungen.
- Produktionsergebnis aus `web-dist`, aktueller Arbeitsstand einschließlich der Formelkorrekturen. Anwendungscode wurde während dieses Audits nicht verändert.
- Electron mit isolierten temporären Profilen, synthetischen Beispielen und blockierten HTTP-/HTTPS-Anfragen; keine persönliche Lerndatenbank oder echten KI-Anfragen.
- Hauptansichten: Bibliothek, Stapelansicht, Lernkonfiguration, Einstellungen, Verbrauch, Karten-/Stapeleditor, Standard Study, Smart Study, Fehler-, Abschluss- und Leerzustände sowie Formeltastatur mit Benachrichtigung.
- Hauptansichten bei 1280 × 900 und 320 × 568 sowie 200 % und 400 % Zoom. Lernpfade bei 1280 × 900 und 375 × 667. Aufgaben bei 1100 × 820 und 390 × 820. Diese Werte beschreiben Layout-Viewports, keine realen Geräte.
- Lernpfade: 29 Szenarien einschließlich Lektion, Timer, Übung, falscher/richtiger Antwort, Erklärung, Selbstprüfung, Wiederholung und Codeaufgabe. Aufgaben: 11 Beispiele mit Schwerpunkt Formel-/Bruchprüfung, Frage, Rückmeldung und Editor.
- Hell-/Dunkelvarianten, DOM-Geometrie, sichtbare Hauptcontrols, Namen, Farbberechnung aus gerenderten CSS-Werten und mehrere visuell geprüfte Screenshots. Bilder, Verläufe und zusammengesetzte Transparenzen wurden vom automatischen Textkontrastvergleich ausgenommen.
- Gezielte echte Electron-Tastaturereignisse bei fokussiertem Fenster und ein Chromium-Accessibility-Baum für die Antwortformat-Umschaltung.
- Der native Impeccable-Helfer war nicht zwischengespeichert und konnte in dieser Sitzung nicht geladen werden. Deshalb liefen weder sein gebündelter Detektor noch seine Report-Ablage. Die Rubrik wurde manuell mit den oben beschriebenen Prüfmitteln angewendet. `PRODUCT.md` und `DESIGN.md` waren nicht vorhanden; vorhandene Komponenten und Projektdokumentation lieferten den Kontext.
- Kein vollständiger Screenreader-Test, kein physischer Touchtest und kein umfassender Performance-Benchmark. Aus den Stichproben folgt keine allgemeine Barrierefreiheitsfreigabe.

## P1 – Vor Veröffentlichung beheben

### 1. Globale Zeichenkürzel können eine unbeabsichtigte Bewertung speichern

**Ort:** [SmartStudyView.vue](../src/views/SmartStudyView.vue), Zeilen 131–134. Verwandte globale Behandlung in [StudyView.vue](../src/views/StudyView.vue), Zeilen 85–87.

**Kategorie:** Barrierefreiheit / Bedienung.

**Beleg:** In Smart Study befand sich die letzte Karte im Zustand `reviewing`. Bei Fokus auf dem Theme-Schalter führte sowohl `2` als auch `Ctrl+2` zu `index: 0 → 1` und `isDone: false → true`. Das Fenster hatte dabei tatsächlich Fokus. Der Handler schließt Eingabefelder aus, begrenzt Ziffernkürzel aber nicht auf die Bewertungsgruppe und prüft hier auch keine Modifikatortasten. Für Standard Study wurde der verwandte Handler im Quellcode festgestellt; die Interaktionsprobe belegt unmittelbar Smart Study.

**Auswirkung:** Eine fremde Zeichenaktion kann eine Bewertung auslösen, Lernfortschritt verändern und die aktuelle Karte verlassen. Das ist besonders für Sprachbedienung und alternative Eingaben problematisch.

**Standard:** [WCAG 2.1.4 – Character Key Shortcuts](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts). Reine Zeichenkürzel brauchen eine Abschalt-/Umbelegungsmöglichkeit oder müssen auf den Fokus der betreffenden Komponente beschränkt sein.

**Empfehlung:** Die vorhandenen Ziffernkürzel auf die fokussierte Bewertungsgruppe beschränken und fremde Modifikatorkombinationen ignorieren. Eine neue globale Konfiguration ist für diesen Ansatz nicht nötig.

**Befehl:** `$impeccable harden`.

### 2. Kleine Sekundärtexte unterschreiten 4,5:1

**Ort:** [style.css](../style.css), Muted-Token Zeile 11, Segmenttexte Zeile 1791, Zählerfläche Zeile 2844 und Themenstatus Zeile 3653.

**Kategorie:** Barrierefreiheit / Theming.

**Beleg:** Der gerenderte Text verwendet `#706b82`. Auf `#f0edf8` ergeben sich **4,42:1**, auf `#e8e2f3` **4,04:1** und auf `#eee7fc` **4,25:1**. Betroffen sind unter anderem inaktive, aber bedienbare Navigationseinträge, die Sicherheitsauswahl „Unsicher / Vielleicht / Sicher“, der kleine Stapelzähler und „In Bearbeitung“ im Themenverzeichnis. Auch das Badge „Lokal geprüft“ verwendet eine zu schwache Kombination. Die Texte erfüllen nicht die Größenbedingungen für die Ausnahme großer Schrift.

**Auswirkung:** Die nachrangigen, aber funktionalen Informationen sind für Menschen mit eingeschränktem Kontrastsehen schwerer lesbar. Die geringe Abweichung einzelner Werte hebt den Grenzwert nicht auf.

**Standard:** [WCAG 1.4.3 – Contrast Minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), mindestens 4,5:1 für diese Texte. Deaktivierte Controls und dekorative Inhalte wurden nicht als Belege herangezogen.

**Empfehlung:** Den hellen Muted-Token beziehungsweise seine Kombination mit Sekundärflächen anhand des dunkelsten verwendeten hellen Hintergrunds auslegen. Alle drei genannten Flächen erneut messen; die vorhandene Hierarchie beibehalten.

**Befehl:** `$impeccable colorize`.

### 3. Der globale Fokusring verliert durch Transparenz zu viel Kontrast

**Ort:** [style.css](../style.css), Zeilen 139–142.

**Kategorie:** Barrierefreiheit.

**Beleg:** Bei echter Tab-Navigation ist `:focus-visible` aktiv. Die zweite `outline`-Deklaration überschreibt die volle Fokusfarbe mit nur 58 % Deckkraft. Aus `#7048dc` wird auf Weiß ungefähr `#ac95eb` mit **2,54:1**, auf der Seitenleistenfläche `#f0edf8` ungefähr `#a68de8` mit **2,39:1**. Der Screenshot `probe/keyboard-focus-navigation.png` zeigt den betroffenen Ring an „Smart Study“. Speziell später definierte Eingabefokusse verwenden teilweise bereits volle Farben und sind hiervon nicht pauschal betroffen.

**Auswirkung:** Tastaturnutzende mit eingeschränktem Sehvermögen können ihre Position auf der Oberfläche leichter verlieren.

**Standard:** [WCAG 1.4.11 – Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast), mindestens 3:1 für die vom Autor gestaltete Fokusinformation gegenüber angrenzenden Farben.

**Empfehlung:** Die bereits vorhandene volle `var(--focus)`-Outline verwenden und die transparente Überschreibung entfernen beziehungsweise auf einen nachgemessenen Wert ändern. Navigation, Theme-Schalter und Buttons in beiden Modi prüfen.

**Befehl:** `$impeccable colorize`.

## P2 – Im nächsten Korrekturdurchgang beheben

### 4. Aktives Antwortformat wird nur visuell markiert

**Ort:** [TaskResponse.vue](../src/components/TaskResponse.vue), Zeile 75.

**Kategorie:** Barrierefreiheit / Integrität der Umsetzung.

**Beleg:** „Bruch“ trägt `is-selected`, „Dezimalzahl“ nicht. Beide gerenderten Buttons haben weder `aria-pressed` noch einen anderen Auswahlzustand. Der Chromium-Accessibility-Baum bestätigt zwei gewöhnliche Buttons mit Namen und Fokusierbarkeit, aber ohne Information zum aktiven Format.

**Auswirkung:** Die sichtbare Auswahl lässt sich über assistive Technik nicht gleichwertig ablesen; der Modus muss aus den anschließend dargestellten Feldern erschlossen werden.

**Standardbezug:** [WCAG 4.1.2 – Name, Role, Value](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html), zugängliche Zustandsinformationen.

**Empfehlung:** Den vorhandenen Moduszustand als `aria-pressed` abbilden, entsprechend der bereits umgesetzten Auswahl in `MathInput.vue`. Keine neue Komponente erforderlich.

**Befehl:** `$impeccable harden`.

### 5. Auslöser und Popup melden unterschiedliche Rollen

**Ort:** [AppMenu.vue](../src/components/AppMenu.vue), Zeilen 106 und 112.

**Kategorie:** Barrierefreiheit / Integrität der Umsetzung.

**Beleg:** „Import / Export“ hat im geöffneten Zustand `aria-haspopup="true"`, `aria-expanded="true"` und ein korrektes `aria-controls`. Der zugehörige Inhalt hat jedoch `role="group"` und enthält gewöhnliche Buttons. `aria-haspopup="true"` kündigt semantisch ein Menü an.

**Auswirkung:** Assistive Technik erhält eine andere Interaktionsstruktur als die tatsächlich ausgezeichnete. Die vorhandene Benennung, Öffnungsinformation und Fokusführung sind bereits nützlich, passen aber nicht vollständig zusammen.

**Standardbezug:** [WAI-ARIA `aria-haspopup`](https://www.w3.org/TR/wai-aria-1.2/#aria-haspopup) und [APG Disclosure Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/).

**Empfehlung:** Für die bestehende einfache Gruppe die Disclosure-Semantik mit `aria-expanded` und `aria-controls` konsistent verwenden und die unpassende Menüankündigung entfernen. Ein vollständiges neues Menü-Widget ist hierfür nicht nötig.

**Befehl:** `$impeccable harden`.

### 6. Nach der letzten Bewertung fällt der Fokus auf BODY

**Ort:** [SmartStudyView.vue](../src/views/SmartStudyView.vue), Zeilen 138–149; [StudyCompletion.vue](../src/components/StudyCompletion.vue), Zeilen 10–13.

**Kategorie:** Barrierefreiheit / Bedienung.

**Beleg:** Die letzte Karte wurde mit Fokus auf dem Bewertungsbutton per Ziffer bewertet. Vorher: Button „Nochmal“, `reviewing`, `isDone: false`. Danach: `document.activeElement.tagName === 'BODY'`, `isDone: true`, sichtbare Überschrift „1 Karte wiederholt“. Das Fenster behielt Fokus. `focusCurrentInput()` findet auf dem Abschlussschirm kein Ziel. Die Abschlussüberschrift besitzt bereits `tabindex="-1"`, wird aber nicht fokussiert.

**Auswirkung:** Nach dem Kontextwechsel fehlt ein sinnvoller Ausgangspunkt zum Weiterlesen und zur nächsten Aktion. Dies ist ein reproduzierbares Orientierungsproblem; ein vollständiger Screenreader-Test wurde nicht durchgeführt.

**Empfehlung:** Nach dem Wechsel zum Abschluss die vorhandene Überschrift fokussieren. Den Pausenwechsel anschließend separat prüfen; er ist hier nicht als zusätzlicher bestätigter Befund gezählt.

**Befehl:** `$impeccable harden`.

## Positive Befunde und verworfene Kandidaten

- In den geprüften Hauptansichten wurden keine horizontalen Seiten-/Modalüberläufe und keine auch nach Scrollen unerreichbaren Bedienelemente festgestellt. Lernpfad- und Aufgabenprüfungen meldeten ebenfalls keine horizontalen Überläufe.
- Die schmale Formelbewertung stellt eigene Antwort und Musterantwort getrennt, lesbar und mit klar benannter Bewertung dar. Die Bewertungsbuttons bleiben erreichbar.
- Formeleditor, virtuelle Tastatur und Fehlermeldung konnten im 320-px-Szenario gleichzeitig ohne die vom bestehenden Test ausgeschlossenen Überdeckungen dargestellt werden.
- Gemeinsame Farb-Tokens, sichtbare Zustände, native Eingabefelder und zahlreiche explizite Beschriftungen sind vorhanden. In der DOM-Stichprobe wurden keine unbenannten sichtbaren Hauptcontrols gefunden; dies ist keine vollständige Prüfung aller Shadow-DOM-Inhalte.
- Die scheinbar sehr schwachen Dunkelmodus-Buttons in der ersten Messung stammten aus laufenden Farbtransitionen. Nach mindestens 220 ms Wartezeit verschwanden diese Befunde. Sie sind ausdrücklich **keine** gezählten Theme-Fehler.
- Controls unter 44 px wurden nicht pauschal als AA-Verstoß gezählt. [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) verwendet 24 px mit Ausnahmen, unter anderem für Abstand und Inline-Inhalte. Kandidaten an festen Navigationsflächen sind ohne zusätzliche Treffer-/Erreichbarkeitsprüfung kein eigener Befund.
- Die globale Reduced-Motion-Regel verkürzt Animationen stark. Ein dadurch verlorenes notwendiges Zustandsfeedback wurde in dieser Stichprobe nicht belegt; deshalb kein zusätzlicher Befund allein aufgrund dieses CSS-Musters.

## Performance-Stichprobe

Eine einzelne lokale Electron-Messung mit neuem temporären Profil, Produktionsdateien und deaktivierter Hardwarebeschleunigung ergab:

| Messung | Beobachtung |
| --- | --- |
| Bibliothek bis sichtbarem Stapel | 154,2 ms ab `loadFile` |
| Anfänglich geladene JavaScript-Dateien | 774.284 Bytes unkomprimiert laut ResourceTree und Dateigrößen |
| Erstmaliger Formeleditor-Aufruf | 102,0 ms einschließlich einer bewusst eingebauten Szenario-Wartezeit von 60 ms |
| Zusätzlich geladene MathLive-Datei | 800.096 Bytes; nicht im anfänglichen Bibliotheksaufruf |
| Während des Formeleditor-Wechsels | 5 Layouts, insgesamt ungefähr 7,1 ms Layout- und 2,4 ms Style-Zeit |

Dies ist eine Funktions-/Laufzeitstichprobe auf dem lokalen Rechner mit vorhandenem Dateicache, kein Netzwerk-, Low-End-Geräte- oder FPS-Benchmark. Die anfänglichen CDP-Zeitakkumulatoren wurden erst nach dem Bibliotheksstart eingeschaltet; sie werden deshalb nicht als CPU-Kosten dieses Starts ausgegeben. Der JavaScript-Coding-Worker ist als Datei rund 3,58 MB groß; seine Größe allein belegt weder eine anfängliche Ladebelastung noch ein Performance-Problem. Es wurde kein zusätzlicher schwerer Performance-Fehler aus bloßen Bundle-Größen abgeleitet.

## Muster und priorisierte Folgearbeiten

Die wichtigsten Muster sind ein zentraler Kontrastkonflikt zwischen Tokens, fehlende Fokusziele für Endzustände und einzelne sichtbare Zustände ohne passende Semantik. Die vorhandene Struktur kann erhalten bleiben.

1. **P1 – `$impeccable harden`**: Bewertungskürzel auf den richtigen Fokusbereich begrenzen; fremde Modifikatoren berücksichtigen.
2. **P1 – `$impeccable colorize`**: Muted-Text und globale Fokusoutline gegen ihre tatsächlichen hellen Hintergründe nachmessen und korrigieren.
3. **P2 – `$impeccable harden`**: Antwortformat-Zustand, Popup-Semantik und Abschlussfokus korrigieren.
4. **Abschluss – `$impeccable polish`**: Die betroffenen Ansichten und Übergänge in Hell/Dunkel und schmalen Breiten prüfen.

Die Schritte können einzeln, gemeinsam oder in gewünschter Reihenfolge beauftragt werden. Nach den Korrekturen `$impeccable audit` erneut ausführen und die Befunde gegen denselben Prüfumfang vergleichen.

## Evidenz

Lokale Screenshots und Messdaten liegen unter `design-evidence/impeccable-2026-12-23/`. Dieses Verzeichnis ist bereits durch die bestehende Git-Konfiguration ignoriert. Für eine Weitergabe des Berichts müssen die gewünschten Evidenzdateien gesondert beigefügt werden.

- `measurements-views.jsonl`: Hauptansichten, Hell/Dunkel und Zoom.
- `measurements-paths.jsonl`: stabile Lernpfad-Farben nach Abwarten der Transitionen.
- `measurements-tasks.jsonl`: Aufgaben- und Formelansichten.
- `probe/interaction-probes.json`: fokussierte Tastatur- und Interaktionsnachweise.
- `probe/fraction-accessibility.json`: Accessibility-Baum für Bruch/Dezimal.
- `performance.json`: unveränderte lokale Performance-Messwerte und Methodik.
- `probe/keyboard-focus-navigation.png`, `probe/fraction-mode.png`, `probe/complete-focus-loss.png`: zentrale Nachweise.
- `tasks/390-compact-root-feedback.png` und `paths/17-iphone-se-2022-lesson-dark.png`: visuell geprüfte Mobilansichten.

`measurements-paths-transition-samples.jsonl` und `keyboard-focus.json` aus dem ersten, nicht durchgehend fokussierten Durchlauf sind Rohdaten verworfener Messansätze. Für die Schlussfolgerungen gelten die stabilen Lernpfaddaten und `probe/interaction-probes.json` des gezielten fokussierten Durchlaufs.

## Nachprüfung nach Umsetzung

Die Umsetzung folgt den eingegrenzten Impeccable-Abläufen **harden → colorize → harden → polish → audit**. Das vorhandene Design, die Bewertungslogik, Eingabeentwürfe und öffentlichen Komponenten-Schnittstellen bleiben erhalten. Es wurden keine Dependencies oder Einstellungen ergänzt. Die Zahlenkürzel sind entsprechend der Nutzerentscheidung auf die fokussierte Bewertungsgruppe beschränkt.

### Status der ursprünglichen Befunde

| Befund | Nachher-Nachweis | Status |
| --- | --- | --- |
| P1: globale Bewertungskürzel | Ziffern am Theme-Schalter und im Erklärungsfeld bewerten nicht. Auch `Ctrl+Ziffer` innerhalb der Gruppe bleibt ohne Bewertung. Ohne Modifikator bewertet die fokussierte Gruppe genau einmal. Mit echten Electron-Tastaturereignissen in Standard Study und Smart Study geprüft. | Behoben |
| P1: Sekundärtext-Kontrast | Heller `--text-muted` jetzt `#686277`: 5,05:1 auf `#f0edf8`, 4,61:1 auf `#e8e2f3`, 4,85:1 auf `#eee7fc`. Die vollständige Nachmessung zeigte zusätzlich den separaten Lernplan-Token mit 4,45:1. Dieser wurde auf `#745f8c` angepasst und erreicht gerendert 4,65:1. | Behoben |
| P1: Fokuskontrast | Volle vorhandene Fokusfarbe für allgemeinen Fokus, programmatischen Fokus und Checkbox-/Switch-Fokus. Tatsächlicher Tastaturfokus gemessen und visuell geprüft: ungefähr 4,98:1 auf der hellen Seitenleiste und 5,75:1 auf Weiß. | Behoben |
| P2: Antwortformat-Zustand | Bruch/Dezimal meldet `aria-pressed=true/false`; nach Umschaltung wechseln die Zustände. Der Chromium-Accessibility-Baum bestätigt den Zustand. Entwürfe bleiben erhalten. | Behoben |
| P2: Popup-Semantik | Die unpassende Menüankündigung wurde entfernt. Benannte Gruppe, `aria-expanded` und `aria-controls` bleiben erhalten. Bestehende Öffnungs-, Pfeiltasten-, Escape-, Auswahl- und Außenklickprüfungen sind grün. | Behoben |
| P2: Abschlussfokus | Nach letzter Tastaturbewertung erhält in beiden Lernmodi die vorhandene H1 sichtbar Fokus. Smart Study wurde vorher über 2.200 px beziehungsweise mit englischer Mobilansicht über 4.700 px gescrollt; Standard Study über 360 px. Auch die Pausenüberschrift wird einmalig sichtbar fokussiert; spätere Pausenupdates stehlen den Fokus nicht zurück. | Behoben |

Die gemeinsame Bewertungskomponente behandelt die lokalen Kürzel und ignoriert deaktivierte Controls, Modifikatoren, IME-Eingaben, Wiederholungsereignisse und bereits behandelte Ereignisse. Eine neue Tabstation wurde nicht eingeführt. Die Studienanleitung beschreibt den Fokusbereich der Kürzel nun ausdrücklich.

### Verifikation

- **53 gezielte Tests** für Bewertungskomponente, Aufgabenfelder, Popups und beide Lernansichten bestanden. Bewertungskomponenten sind in den Integrationstests echt eingebunden; die Abschlussüberschriften werden ebenfalls real geprüft.
- **996 Vitest-Tests und 90 Electron-/Node-Tests** bestanden, ohne unbehandelte Testfehler.
- **`npm run build:web` einschließlich Typecheck** bestanden; nach der abschließenden Lernplan-Farbkorrektur erneut erfolgreich gebaut.
- **`npm run test:ui-review -- --quick`** bestanden: 222 Screenshots, keine gemeldeten Befunde, keine fehlenden Ansichten oder vorgesehenen Ansicht-/Viewport-Kombinationen. Dieser Gesamtdurchlauf war vor der letzten, ausschließlich farblichen Lernplan-Nachkorrektur; deren betroffene Zustände wurden anschließend gezielt nachgemessen.
- **Zusätzlicher Layout-/Theme-Durchlauf:** 112 Hauptansicht-Szenarien mit Hell-/Dunkelvarianten bei Desktopbreite, 320 px und 200/400 % Zoom; keine gemeldeten Überläufe, unerreichbaren Controls oder Renderer-Fehler. Dazu 29 Lernpfad-Szenarien mit beiden Themes auf Desktop- und Telefonbreite ohne Textkontrastbefund in der gemessenen Stichprobe.
- **Letzte Lernplan-Korrektur:** Acht gerenderte Kombinationen aus vier Breiten-/Zoomprofilen und beiden Themes bestanden: 4,65:1 im hellen und 6,78:1 im dunklen Modus. Die 22 wiederholten 4,45:1-Beobachtungen derselben Farbe im vorausgegangenen Hauptansichts-Durchlauf dokumentieren den Zwischenstand vor dieser Nachkorrektur, keine offenen Befunde des Endstands.
- **Deutsch und Englisch:** Die fokussierten Interaktionsprüfungen einschließlich Accessibility-Baum, Umschaltung, beiden Lernmodi und Pausen-/Abschlussfokus bestanden; Englisch zusätzlich bei schmaler Telefonbreite. Reale Geräte und ein vollständiger Screenreader-Durchlauf sind weiterhin nicht abgedeckt.
- **Unabhängige Advisor-Gegenprüfung:** Im isolierten Implementierungsdiff keine konkrete neue Regression gefunden. Die empfohlenen gerenderten Nachweise für beide Lernmodi und sichtbaren Fokus nach tiefem Scrollen wurden anschließend erbracht.

### Manuelle Neubewertung

| Dimension | Vorher | Nachher | Einordnung |
| --- | ---: | ---: | --- |
| Barrierefreiheit | 2/4 | 3/4 | Bestätigte Tastatur-, Fokus-, Kontrast- und Zustandsfehler geschlossen; keine vollständige AT-/WCAG-Konformitätsprüfung. |
| Performance | 3/4 | 3/4 | Bedarfsgeladenes MathLive erhalten; lokale Einzelmessungen ersetzen keinen reproduzierten Geräte-/Netzwerkbenchmark. |
| Theming | 3/4 | 4/4 | Beanstandete Kombinationen in Hell/Dunkel nachgemessen und korrigiert; bestehende Rollen und Markenfarben bewahrt. |
| Responsive Verhalten | 3/4 | 3/4 | Kein festgestellter Layout-Rückschritt im geprüften Umfang; physische Touchgeräte weiterhin ungeprüft. |
| Integrität der Umsetzung | 3/4 | 4/4 | Gemeinsames Kürzelverhalten und Abschlussfokus; sichtbare Auswahl und zugängliche Zustände stimmen überein. |
| **Gesamt** | **14/20** | **17/20** | **Alle sechs ursprünglichen Befunde geschlossen; Prüfumfang und Grenzen bleiben ausdrücklich benannt.** |

Im nachgeprüften Umfang bleiben **0 P0, 0 P1, 0 P2 und 0 P3** aus diesem Audit offen. Das ist eine manuelle Bewertung, keine Ausgabe des nativen Impeccable-Detektors und keine allgemeine Barrierefreiheitsfreigabe.

### Lokaler Performance-Vergleich

| Einzelmessung | Vorher | Nachher |
| --- | ---: | ---: |
| Bibliothek einschließlich Erfassung der Startdiagnose | 154,2 ms | 250,9 ms |
| Anfängliche JavaScript-Dateien, unkomprimiert | 774.284 Bytes | 774.601 Bytes |
| Erster Formeleditor einschließlich 60 ms Szenario-Wartezeit | 102,0 ms | 115,8 ms |
| Bedarfsgeladene MathLive-Datei | 800.096 Bytes | 800.096 Bytes |

Die erhöhten Zeitwerte werden unverändert dokumentiert. Aus zwei lokalen Einzelmessungen mit vorhandenem Dateicache und ohne kontrollierte Geräte-/Lastbedingungen lässt sich weder eine belastbare Verbesserung noch eine gesicherte Laufzeitregression ableiten. Es wurde deshalb kein pauschaler Performance-Umbau vorgenommen. MathLive gehört weiterhin nicht zum anfänglichen Bibliotheksaufruf.

### Getrennte Nachher-Evidenz

Die ursprünglichen Dateien unter `design-evidence/impeccable-2026-12-23/` wurden nicht überschrieben. Nachher-Belege liegen unter **`design-evidence/impeccable-2026-12-23-after/`**:

- `probe/interaction-probes.json` und `probe-en/interaction-probes.json`: vollständig bestandene fokussierte Interaktionsproben, einschließlich sichtbarem Abschluss-/Pausenfokus.
- `probe/fraction-accessibility.json` und das englische Gegenstück: bestätigter aktiver Format-Zustand im Accessibility-Baum.
- `probe/plan-contrast.json`: abschließende acht Messungen nach Korrektur des separaten Lernplan-Tokens.
- `measurements-views.jsonl`: vollständiger Hauptansichts-Durchlauf vor der letzten Lernplan-Nachkorrektur; die verbleibenden 4,45:1-Zeilen werden durch die genannten finalen Messungen ersetzt.
- `measurements-paths.jsonl`: Lernpfad-Nachmessung ohne Kontrastbefund in der gemessenen Stichprobe.
- `probe/keyboard-focus-navigation.png`, `probe-en/rating-plain.png`, `probe/pause-focus.png`: visuell geprüfte Fokusnachweise.
- `performance.json`: unveränderte lokale Nachher-Messwerte.
- `audit-scores-after.json`: manuelle Neubewertung und Abschlussstatus.

Die allgemeinen UI-Review-Belege liegen zusätzlich unter `design-evidence/ui-review/2026-12-23T13-25-58-428Z/`. Generierte Evidenz bleibt durch die bestehende Git-Konfiguration ignoriert. Rohdaten enthalten auch abgebrochene Prüfharness-Anläufe; für den Interaktionsabschluss gelten die vollständig bestandenen `interaction-probes.json`-Ergebnisse. Der native Impeccable-Helfer wurde nicht installiert. Bestehende vorgemerkte Arbeitsstandsänderungen wurden nicht zurückgesetzt oder neu vorgemerkt; ein Commit oder Release wurde nicht erstellt.
