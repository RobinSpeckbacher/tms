---
sidebar_position: 7
---

# Routenplanung

Unter **Routing Map** planst du die Touren der LKWs aus dem Dashboard: Reihenfolge, Zeitplan, Lenkzeit, Maut und Kosten.

## Eine Tour planen

1. Öffne **Routing Map**. Die Liste zeigt alle LKWs mit ihren Sendungen, nach Ladetag sortiert.
2. Wähle einen LKW. Du kommst auch direkt aus dem Dashboard hierher: über **Route planen** in den Details des LKWs oder über das Routensymbol auf seiner Karte.
3. Prüfe den Ablauf und klicke auf **Speichern**.

Oben im Panel stehen Abfahrt und Ankunft. Das Band darunter zeigt, wann der Fahrer fährt, pausiert, lädt oder wartet. Ein roter Strich markiert Fahrten während eines Fahrverbots.

Das Dashboard rechnet danach mit der geplanten Route: Kilometer, Fahrzeit, Kosten und Marge in den Details des LKWs.

## Ablauf ändern

- **Reihenfolge:** Ziehe die Nummer eines Stopps. Mit der Tastatur: Leertaste, Pfeiltasten, Leertaste. Entladen vor dem Laden ist nicht möglich.
- **Optimieren:** **Reihenfolge optimieren** schlägt eine bessere Reihenfolge vor. Sie gilt erst, wenn du sie übernimmst.
- **Zeitfenster und Standzeit:** Klappe einen Stopp auf.
- **Position:** Ziehe den Marker auf der Karte.
- **Umweg:** Ziehe die blaue Linie an die gewünschte Stelle. Dort entsteht ein Zwischenziel. Ein Rechtsklick auf die Karte setzt Start, Zwischenziel oder Ziel.

Wenn du mit der Maus auf einen Marker zeigst, siehst du Ankunft, Kunde, Ware und was danach an Bord ist. Unter jedem Stopp steht die Auslastung des LKWs. Rot heißt: mehr als beim LKW eingetragen.

## Sendungen auswählen

Im Reiter **Sendungen** entscheidest du, was in die Route kommt.

- Ohne Haken bleibt die Sendung am LKW, fehlt aber in der Route.
- **Zuladen** weist dem LKW eine offene Sendung fest zu, auch im Dashboard.

Ändern sich die Sendungen später im Dashboard, wird die Route als **Veraltet** markiert.

## Freie Route

**Freie Route** plant ohne LKW. Tippe Start und Ziel ein und wähle einen Vorschlag, oder klicke auf die Karte. Gibt es mehrere Wege, stehen Fahrzeit, Kilometer und Maut nebeneinander.

## Hinweise

Der Reiter prüft fünf Themen. Was Aufmerksamkeit braucht, steht oben.

| Thema | Inhalt | Quelle |
| --- | --- | --- |
| Fahrverbote | Wochenende, Feiertage, Ferienreiseverordnung, Nachtfahrt in Österreich | § 42 StVO (AT), § 30 StVO und FerReiseV (DE) |
| Verkehr | Staus, Sperren, zu schmale Baustellen | Autobahn GmbH, nur Deutschland |
| Pausen und Parken | Fällige Lenkpausen und Parkplätze davor | Autobahn GmbH, OpenStreetMap |
| Auf die Schiene | Rollende Landstraße mit nächstem Zug, Terminals für den kombinierten Verkehr | Rail Cargo Group, BMIMI |
| Wetter bei Ankunft | Vorhersage für jeden Stopp, etwa 9 Tage voraus | MET Norway |

## Pausen planen

Ist eine Lenkpause fällig, steht sie im Ablauf und auf der Karte. Öffne sie und wähle einen Parkplatz, in der Liste oder auf der Karte. Der Zeitplan rechnet dann mit dieser Pause.

## Tour abspielen

Der Knopf unter der Karte lässt den LKW die Tour nach Zeitplan abfahren. Darunter siehst du das Höhenprofil. **3D** zeigt das Gelände.

## Lenkzeit

Der Zeitplan enthält nach 4,5 Stunden Fahrt 45 Minuten Pause. Ab 9 Stunden Lenkzeit erscheint eine Warnung, über 10 Stunden ein Fehler. Grundlage ist die Verordnung (EG) Nr. 561/2006, vereinfacht. Tagesruhezeiten werden nicht eingeplant.

## Kosten und Maut

`Kilometer × Preis pro km + Fixkosten + Maut`

Fehlt ein Wert, steht dort **offen**. Die Maut wird für Österreich und Deutschland geschätzt, für einen LKW mit 40 t, 5 Achsen und Euro VI zum Tagtarif. Ein eigener Betrag ersetzt die Schätzung. Für andere Länder musst du die Maut selbst eintragen.

## Grenzen

- Die Strecken stammen aus einem PKW-Profil. Höhen- und Gewichtsbeschränkungen werden nicht geprüft.
- Ausnahmen von Fahrverboten sind nicht berücksichtigt, andere Länder nicht geprüft.
- Ob ein Parkplatz frei ist, zeigen die Daten nicht. In Österreich fehlt auch die Zahl der LKW-Stellplätze.
- Bei der Rollenden Landstraße sind nur Regelzüge hinterlegt (Fahrplan ab 13.12.2026, Preise 2027). Prüfe Zug und Preis vor der Buchung.
- Gespeicherte Routen liegen nur im eigenen Browser. Kollegen sehen sie nicht.
- Ohne Straße in der Sendung liegt ein Stopp in der Ortsmitte.
