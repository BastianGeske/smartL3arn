# Lernpfad neu bewerten: Erstlernen

## Befund

Gut: Beispiel vor Übung, neue Prüffälle, Selbstkontrolle (3–4 Aufgaben: alle richtig; 5: vier; 6: fünf), Behalten getrennt von Bestehen, FSRS-Wiederholung.

Lücken, im Code geprüft:
- Die Lektion ist passiv: Erklärung und Beispiel stehen als zwei Textblöcke da (`LearningPathView.vue`).
- Die Vorfrage (`opening`) nimmt keine Antwort an und ist überspringbar.
- `example` ist ein einziger Text, schrittweises Aufdecken geht nicht.
- Übungen lassen sich per „Lösung“ durchwinken, bei Übungssets nach je einem Versuch (`learningPath.ts`, `assist`).
- Übungsfehler erzeugen keine Wissenslücke (`pathEvidence.ts`), und alle bekommen denselben Ablauf.

## 30 Methoden

Eine begründete Auswahl, keine Rangliste: Effekte verschiedener Studien sind nicht direkt vergleichbar. ✓ vorhanden, ◐ teilweise, ✗ fehlt.

**Vorbereiten**
1. ✓ Sichtbares Lernziel
2. ◐ Vorwissen aktivieren
3. ◐ Vorfragen (Pretesting)
4. ◐ Schlüsselbegriffe vorab (Pretraining)

**Verstehen**

5. ◐ Kleine, selbst getaktete Abschnitte
6. ◐ Wichtiges hervorheben (Signaling)
7. ◐ Überflüssiges weglassen (Kohärenz, nur per Autorenprompt)
8. ✗ Text mit passender Grafik (Dual Coding)
9. ✓ Ausgearbeitete Beispiele
10. ◐ Mehrere, verschiedene Beispiele
11. ◐ Beispiele und Gegenbeispiele vergleichen
12. ✗ Fehlerhafte Beispiele untersuchen
13. ◐ Selbsterklärung
14. ◐ Warum-Fragen (Elaboration)
15. ✗ Strukturübersicht / Concept Map

**Angeleitet üben**

16. ◐ Lösungsschritte schrittweise ausblenden (Fading, nur per Autorenprompt)
17. ◐ Vervollständigungsaufgaben
18. ✓ Gestufte Hilfen
19. ✓ Sofortiges, erklärendes Feedback
20. ✓ Fehler korrigieren und erneut versuchen

**Selbst abrufen und festigen**

21. ✓ Aktiver Abruf
22. ✓ Antworten selbst erzeugen
23. ◐ Transfer auf neue Fälle (nur mit `reviewChecks`)
24. ◐ Mastery-Kriterium (nicht in der Übung)
25. ✓ Verteiltes Wiederholen
26. ◐ Successive Relearning (ein später Erfolg gilt schon als bestätigt)
27. ◐ Interleaving verwandter Themen

**Steuern und vertiefen**

28. ✗ Selbsteinschätzung vor dem Prüfen
29. ✗ Hilfe nach Vorwissen anpassen (Expertise Reversal)
30. ✗ Erklären, als ob man lehrt

Zusätzlich für Plan E: Problem vor Erklärung (Productive Failure), nur bedingt für Neulinge geeignet.

## Pläne

**0: Nachweis und Kapitelabschluss (beschlossen, zuerst)**
- Bestehen nur mit selbst erzeugter Antwort: eintippen, rechnen, Reihenfolge bauen, Code, frei erklären mit Selbstbewertung oder KI.
- Neue Pfade (`schemaVersion` 3): Auswahl, Wahr/Falsch und Zuordnung nur noch zum Üben.
- Alte Auswahlfragen: erst frei antworten, dann Optionen.
- Kapitelabschluss: alle Lernziele ohne Hilfe; das nächste Kapitel bleibt bis dahin gesperrt.

**A: Aktive Lektion**
- Ablauf: Vorfrage beantworten, Erklärung in Abschnitten, kurzer Abruf dazwischen, Selbsteinschätzung.
- Methoden 2, 3, 4, 5, 13 (ein kurzes „Erkläre den Schritt“ am Beispiel), 21, 28. Aufwand mittel.
- Umsetzung: Lektionsblock und `revealOpening` in `LearningPathView.vue`, `advance` in `learningPath.ts`, Fortschrittsfelder für Antworten und Selbsteinschätzung.
- Bestehende Pfade profitieren sofort: Vorfrage mit Eingabe, Aufteilung an Absätzen. Zwischenfragen brauchen ein neues optionales Feld.
- Risiko: mehr Klicks; automatische Aufteilung kann unpassend trennen.

**B: Beispiel-Fading**
- Ablauf: volles Beispiel, dann Beispiel mit Lücken, dann Fehlerbeispiel, dann selbst lösen.
- Methoden 9, 10, 11, 12, 16, 17. Aufwand groß.
- Umsetzung: `normalizePath`, `.d.mts`, `docs/learning-path.schema.json`, `docs/learning-path-prompt.md`, neue Schrittansicht für Beispiele.
- Neues optionales Feld für Beispielschritte plus neuer Autorenprompt. Alte Pfade bleiben wie bisher.
- Risiko: Nutzen erst bei neu erzeugten Inhalten.

**C: Adaptiver Pfad**
- Ablauf: kurze Diagnose, dann mehr Anleitung oder Abkürzung.
- Methoden 2, 3, 29. Aufwand groß.
- Umsetzung: optionales Diagnosefeld je Lernziel oder Kapitel, Verzweigung vor der Lektion in `learningPath.ts`.
- Braucht eigene Diagnoseaufgaben, damit keine Prüffälle verbraucht werden.
- Risiko: falsche Einstufung; wenige Fragen messen ungenau.

**D: Mastery über mehrere Tage**
- Ablauf: Übungskriterium statt Durchwinken, Lücken aus Übungsfehlern, Behalten erst nach mehreren späteren Erfolgen.
- Methoden 20, 24, 25, 26, 27. Aufwand mittel.
- Umsetzung: `assist`, `graded`, `advance` (`learningPath.ts`), `recordAttempt` (`pathEvidence.ts`), `gradeReview` und `gradeCodingReview` (`pathReview.ts`).
- „Behalten“ ändert seine Bedeutung: Bereits bestätigte Ziele bleiben bestätigt, die strengere Regel gilt nur für neue Nachweise. `docs/learning-policy.md` wird angepasst.
- Wirkt auf alle bestehenden Pfade, kein neues Inhaltsfeld.
- Risiko: strenger, kann frustrieren.

**E: Problem zuerst**
- Ablauf: Leitproblem pro Kapitel versuchen, Erklärung, Problem erneut lösen.
- Methoden 3, 22, 23 und Productive Failure. Aufwand mittel.
- Umsetzung: optionales Kapitelfeld und ein Schritt vor dem ersten Lernziel.
- Risiko: Bei Neulingen und komplexem Stoff spricht mehr für Beispiele zuerst; nur abschaltbar anbieten.

**F: KI-Lerndialog**
- Ablauf: selbst erklären oder „lehren“, KI fragt nach.
- Methoden 13, 14, 30. Aufwand groß.
- Umsetzung: auf `usePathAi.ts` aufbauen, mit einem vollständigen Weg ohne KI.
- Optional, der Pfad muss ohne KI vollständig nutzbar bleiben.
- Risiko: Fehlurteile der KI, Kosten, Antworten gehen an OpenRouter.

## Empfehlung

Erst **A**, dann **D**, dann **B**. A und D verbessern vorhandene Pfade direkt; B lohnt sich, sobald neue Inhalte entstehen. C, E und F vorerst zurückstellen. Die Methoden 6, 7, 8 und 15 (Gestaltung, Grafik, Concept Map) sind in keinem Plan und bewusst zurückgestellt.

## Nachgezogen nach dem Umbau

- 7: Selbsteinschätzung neben dem Ergebnis der Selbstkontrolle.
- 8: Vor der Nachholaufgabe kommt eine andere Übung.
- 9: Kapitelabschluss nimmt bis zu zwei ältere Lernziele dazu.
- 10: Abkürzung „Kann ich schon“ direkt zur Selbstkontrolle (statt eigener Diagnoseaufgaben aus Plan C).
- 11: Kernpunkte zum Abhaken nach dem eigenen Erklären (`keyPoints`, nur neue Inhalte).

## Für jeden Umbau

- Alte Pfade, Fortschritte, Backups und Entwürfe laden weiter; neue Felder sind optional.
- Neue Inhaltsfelder müssen in Normalisierung (sonst werden sie verworfen), Typen, Schema, Autorenprompt, Beispiele, Übersetzungen und Tests.
- Neue Fortschrittsfelder brauchen die Progress-Normalisierung; Felder des aktuellen Schritts auch `snapshotStep` und `moveToStep`, sonst gehen sie beim Themenwechsel verloren oder bleiben hängen.
- Prüfung: Domänentests, `LearningPathView.test.ts`, `npm run build:web`. Das belegt Funktion, nicht Lernwirkung.

## Quellen

- [Dunlosky et al. 2013](https://acs.ist.psu.edu/ist521/dunloskyRMNW13.pdf): Lerntechniken im Vergleich
- [Barbieri et al. 2023](https://doi.org/10.1007/s10648-023-09745-1): ausgearbeitete Beispiele (Mathematik)
- [Renkl et al.](https://escholarship.org/content/qt81b9j9hs/qt81b9j9hs.pdf): Fading
- [Sinha & Kapur 2021](https://journals.sagepub.com/doi/10.3102/00346543211019105): Problem vor Erklärung
- [St. Hilaire et al. 2024](https://pubmed.ncbi.nlm.nih.gov/37640836/): Vorfragen
- [Rawson & Dunlosky 2022](https://journals.sagepub.com/doi/10.1177/09637214221100484): Successive Relearning
- [Brunmair & Richter 2019](https://www.psychologie.uni-wuerzburg.de/fileadmin/06020400/2019/Brunmair_Richter_in_press__2019_META-ANALYSIS_OF_INTERLEAVED_LEARNING.pdf): Interleaving
- [Projektabgleich vom 10.11.2026](/Users/bastiangeske/Desktop/Cargoboard/Projekte/smartL3arn/docs/lernstrategien-abgleich-2026-11-10.md): weitere Belege
- Gelesen wurden Suchzusammenfassungen und der Projektabgleich, nicht die Volltexte.

## Deine Entscheidung

Entschieden: 0, dann A, D, B.
