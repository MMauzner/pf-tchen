# 🐶 Pfötchen 🐱

Ein Koop-Spiel für zwei Leute an einer Tastatur: Einer spielt den **Hund**, die andere die **Katze**.
Zusammen müsst ihr 10 Level in der Vogelperspektive schaffen – mit Springen, Kisten schieben,
Druckplatten, Saugrobotern und Huckepack.

## Starten

```bash
docker compose up --build
```

Dann im Browser öffnen: <http://localhost:8080>

Ohne Docker geht's auch: einfach `public/index.html` über einen beliebigen Webserver ausliefern
(z. B. `python3 -m http.server -d public 8080`).

## Steuerung

| | Hund 🐶 | Katze 🐱 |
|---|---|---|
| Laufen | `W` `A` `S` `D` | Pfeiltasten |
| Springen | `Leertaste` (oder `F`) | `Enter` (oder rechte `Shift`, `Num 0`) |

`R` Level neu starten · `Esc` Pause · `M` Ton an/aus · Gamepads: Pad 1 = Hund, Pad 2 = Katze.

## Wer kann was?

- **Hund**: schiebt Kisten, schwimmt, buddelt sich unter Zäunen durch, springt 1 Feld weit, dient der Katze als Trittbrett.
- **Katze**: springt 2 Felder weit, springt auf niedrige Mauern und Kisten, passt durch Katzenklappen, mag kein Wasser.
  Über hohe Mauern kommt sie nur vom Rücken des Hundes aus.

Druckplatten öffnen das Tor in ihrer Farbe, solange jemand (oder eine Kiste) drauf steht.
Lila **2×**-Schalter müssen alle gleichzeitig gedrückt werden, dann bleibt das Tor für immer offen.
Ein Level ist geschafft, wenn beide Tiere auf der goldenen Matte stehen.

## Eigene Level

Die Level stehen als Textkarten in [`public/levels.js`](public/levels.js); die Legende steht oben in der Datei.

Zum Testen: `?level=5` startet direkt Level 5, `?all` schaltet alle Level frei.
