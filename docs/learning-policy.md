# Lern- und Wiederholungsregeln

Diese Regeln beschreiben das Produktverhalten:

- Lokale freie Textantworten verwenden Selbstbewertung anhand der Musterlösung. Auch identischer Wortlaut ist kein automatisches fachliches Richtigkeitsurteil. Strukturierte Aufgaben und die optionale KI liefern weiterhin Inhaltsbewertungen.
- Die Sicherheitsanzeige stellt die gewählte Sicherheit einem vorhandenen Prüfergebnis neutral gegenüber. Bei Selbstbewertung erscheint nur die gewählte Sicherheit; es gibt keine Einzelfall-Kalibrationsnote.
- FSRS-5 berücksichtigt Wiederholungen am selben Kalendertag, gedämpfte Schwierigkeitsänderungen und begrenzte Vergessensstabilität. Gewichte und 90 % Zielbehalten bleiben erhalten. Bestehende Intervalle werden erst bei einer regulären Bewertung aktualisiert.
- Beide Modi beachten nach Nochmal/Schwer zehn Minuten Abstand, auch nach Neustart oder Moduswechsel. Andere verfügbare Karten können währenddessen bearbeitet werden. Ist keine verfügbar, endet die Sitzung mit dem nächsten Übungszeitpunkt. Nochmal erlaubt maximal zwei Zusatzversuche und Schwer einen innerhalb der Sitzung.
- Die Deckmischung heißt „Stapel mischen“. Die Oberfläche empfiehlt verwandte Themen oder Aufgabentypen und erklärt den Fall eines einzelnen Stapels.

## Kartenreihenfolge in Standard und Smart Study

Beim Start einer Sitzung werden verfügbare überfällige, heute fällige, neue und als „braucht Übung“ markierte Karten gemeinsam zufällig gemischt. Es gibt keinen festen Vorrang für überfällige Karten oder Wiederholungskarten. Karten mit weniger bisherigen Durchläufen haben eine höhere Chance auf einen frühen Platz; auch häufig bearbeitete Karten können zuerst erscheinen. Die Gewichtung verwendet `1 / (1 + cardStats.reviews)`; fehlende Statistik zählt als null Durchläufe. Schwierigkeit und Fehlerquote bestimmen die Reihenfolge nicht mehr.

Die Mischung erfolgt innerhalb jedes Stapels. In Smart Study steuert „Stapel mischen“ zusätzlich den Wechsel zwischen den ausgewählten Stapeln. Gibt es in keinem ausgewählten Stapel verfügbare fällige, neue oder vorgemerkte Karten, werden die übrigen verfügbaren Karten zum freiwilligen Üben angeboten. Übungspausen werden weiterhin beachtet. Die Reihenfolge wird beim nächsten Sitzungsstart neu erzeugt; laufende Sitzungen werden durch die Änderung nicht neu sortiert. Die Gewichtung verändert keine FSRS-Fälligkeiten.

## Daten und Kompatibilität

`cardStats.practiceAvailableAt` ist ein optionaler Unix-Zeitstempel in Millisekunden. Speicherung und JSON-Import/-Export erhalten ihn. Fehlende Werte in alten Backups bedeuten sofortige Verfügbarkeit. Veraltete `smartBlockedUntil`-/`smartSkipUntilSession`-Felder begründen keine neue Sperre.

Reguläre Wiederholungen und vorgemerkte Lernschritte aktualisieren FSRS. Freiwilliges Zusatzüben erhält sämtliche Scheduler-Felder und bestehende Vormerkungen; die Sitzung wird in den Statistiken mit `practice: true` gekennzeichnet. Fehler beim Zusatzüben können den nächsten freiwilligen Versuch verzögern, erzeugen aber keine reguläre Lernvormerkung.

Der Zehn-Minuten-Abstand ist ein Produktstandard, kein behauptetes universelles Forschungsoptimum. Karten-IDs, bestehende Lernstände und manuelle Lernbewertungen bleiben erhalten. Neue Telemetrie oder externe Anfragen entstehen nicht.

## Prüfung

- `npm test` für die aktuelle Node-/Vitest-Suite; Testzahlen aus älteren Berichten sind Momentaufnahmen.
- Typecheck und Produktionsbuild über `npm run build:web`.
- Isolierter Electron-Test mit Beispieldaten und simulierter KI: zwölf Aufgabenformate in Desktop- und Mobilbreite, einschließlich Zusatzüben, Sperrfrist und Moduswechsel; keine externen Asset-Anfragen.
- Native KI-Journal-Prüfung mit `scripts/check-ios-ai-journal.swift`; sie ersetzt keinen vollständigen nativen Build oder Gerätetest.

Die historischen Reproduktionen im Forschungsabgleich beschreiben den Zustand vor diesen Änderungen. Die neuen Regressionstests prüfen insbesondere das falsche Quadrat-Beispiel, Paraphrasen, FSRS-Referenzwerte, Kalendergrenzen, gespeicherte Sperrfristen, begrenzte Zusatzversuche, Speicherfehler und Sitzungszeitlimits.

## Erstlernen im Lernpfad

Ein Lernziel beginnt mit einer aktiven Lektion: Vorfrage mit eigener Vermutung, Erklärung und Beispiel schrittweise, dann Erklären des entscheidenden Schritts aus dem Gedächtnis mit Selbsteinschätzung. Eine Übung, die nur mit aufgedeckter Lösung beendet wurde, kommt vor der Selbstkontrolle erneut und muss ohne Lösung gelingen. Nach einer nicht bestandenen Selbstkontrollrunde bleibt der Kontakt mit Prüfaufgaben gespeichert; die nächste Runde bevorzugt ungesehene Fälle.

Als Nachweis zählt eine selbst erzeugte Antwort. Pfade mit `schemaVersion: 3` erlauben in Selbstkontrolle und Wiederholung keine Auswahl-, Wahr/Falsch- oder Zuordnungsaufgaben. Erklärungen (`long_text` mit `written`) werden anhand der Kriterien selbst bewertet oder von der KI geprüft; die Antwort ist fest, bevor die Musterantwort erscheint. Selbstbewertung kann zu milde ausfallen. Ältere Auswahlaufgaben verlangen zuerst eine freie Antwort, belegen aber weiterhin nur Wiedererkennen.

Vor der ersten Prüfaufgabe eines Lernziels mit Selbstkontrollrunde kann man die Lektion mit „Kann ich schon“ überspringen; die Runde ist dann der Nachweis, nach einem Fehlschlag folgt die Lektion. Der Kapitelabschluss nimmt bis zu zwei Lernziele aus früheren Kapiteln dazu; Fehler darin werden vorgemerkt und sperren nichts. Die Selbsteinschätzung wird bei Selbstkontrollrunden neben dem Ergebnis gezeigt, ohne Note.

Sind alle Lernziele eines Kapitels bestanden, prüft der Kapitelabschluss jedes noch einmal gemischt und ohne Hilfe. Erst danach öffnet sich das nächste Kapitel. Er ändert weder FSRS-Werte noch den Behaltensstatus. Eine am selben Tag fällige Wiederholung eines dort geprüften Lernziels verschiebt sich auf den Folgetag, weil sie sonst als beeinflusst gälte. Code-Ziele, die nur per KI bestehbar sind oder deren Laufzeit auf dem Gerät nicht startet, sperren nicht. Fortschritt aus der Zeit vor der Sperre bleibt zugänglich.

„Behalten“ verlangt selbstständige Erfolge an zwei getrennten späteren Tagen; bereits bestätigte Ziele bleiben bestätigt, ein Fehler setzt die Zählung zurück. Diese Regeln sind Produktentscheidungen und kein Wirksamkeitsnachweis der App.

## Nachweise, Lernkontakte und Codeprüfung

Lernkontakte werden pro Lernziel mit lokalem Tag, Zeitstempel und Art gespeichert. Erklärung, aufgedeckte Lösungen und freiwilliges Üben zählen auch vor Beginn einer Wiederholung und für spätere Einträge einer gespeicherten Warteschlange. Ein beeinflusster Versuch verlängert das FSRS-Intervall nicht; die nächste reguläre Prüfung folgt frühestens am Folgetag. Das ist eine Produktregel, kein universelles Forschungsoptimum.

Erstes Bestehen und später bestätigtes Behalten sind getrennt. Selbstständige Abrufe an zwei getrennten späteren lokalen Tagen bestätigen Behalten; ein Fehler oder Hilfe markiert „Erneut festigen“ und setzt die Zählung zurück, ohne alte Abschlüsse zu löschen. Historisch unbekannte Kontakte erzeugen keinen rückwirkenden Nachweis. Versuchshistorie und abgeschlossene Fehlrunden bleiben im persönlichen Backup erhalten. Kompetenzgruppen steuern gezielte Korrektur, Kontrastgruppen die Mischung bei gleicher Fälligkeit. Ohne Metadaten bleibt die Fallrotation verfügbar.

Bei falschen Übungsantworten werden weder nicht gewählte richtige Optionen noch Autorenfeedback mit möglichen Lösungen automatisch angezeigt. Markierungen beziehen sich auf die eigene Antwort. Vollständiges Feedback und Musterlösung erscheinen nach bewusster Freigabe oder einer richtigen Antwort. Das gilt auch für freiwilliges Zusatzüben.

`requiredEvidence:"code"` verlangt einen eigenen Code-Nachweis. Die lokalen Aufgaben prüfen Grundlagen und bestätigen bei solchen Zielen auch in späteren Wiederholungen nur diese Grundlagen. Sie bestätigen kein Behalten der Programmierleistung. Alte Inhalte und bereits erreichte Ziele bleiben kompatibel.

Die KI-Codeprüfung führt keine Programme aus. Vor einem bewerteten Codeversuch startet der Lernende ausdrücklich drei zusätzliche Anfragen mit der hinterlegten Alternativlösung, Teilantwort und Fehlvorstellung. Eine richtige positive und zwei eindeutig negative Bewertungen geben die Variante für den aktuellen Inhalt und das konfigurierte Modell frei. Das ist eine begrenzte Plausibilitätsprüfung, keine Zuverlässigkeitsgarantie. Bei fehlerhaften Gegenproben gibt es nur Übungsfeedback; bei Ausfall bleibt der Code gespeichert. Änderungen an Inhalt, Kriterien oder Modell machen die Freigabe ungültig. Es wird keine neue externe Infrastruktur verwendet.

Korrekte Antworten ohne anrechenbaren selbstständigen Abruf (z. B. mit Hilfe, am selben Tag oder ohne geforderten Code-Nachweis) werden weiterhin mit „Again“ eingeplant. Richtigkeit und Behaltensnachweis sind getrennt. Retry-Versuche planen nicht erneut.
