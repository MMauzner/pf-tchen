// Pfötchen – Leveldaten
//
// Legende:
//  #  Mauer/Hecke (für alle unpassierbar)
//  .  Boden
//  _  Graben (reinfallen = zurück zum Start). Hund springt 1 Feld weit, Katze 2 Felder.
//  ~  Wasser (Hund schwimmt, Katze mag kein Wasser)
//  L  Niedrige Mauer (nur die Katze springt drüber/drauf)
//  H  Hohe Mauer (nur die Katze, und nur vom Rücken des Hundes aus)
//  C  Katzenklappe (nur die Katze passt durch)
//  D  Zaun mit Loch (nur der Hund buddelt sich durch)
//  B  Kiste (nur der Hund kann schieben, füllt Gräben und Wasser auf)
//  x y w   Druckplatten – öffnen Tore X Y W, solange jemand (oder eine Kiste) drauf steht
//  z       Doppelschalter – alle z gleichzeitig drücken, dann bleibt Tor Z für immer offen
//  E  Ziel-Matte (beide müssen drauf stehen)
//  d  Start Hund, c Start Katze
//  R  Saugroboter (waagerecht), V Saugroboter (senkrecht) – drüberspringen!
//  f  Fisch, b  Knochen (Leckerli zum Sammeln)

window.LEVELS = [
  {
    name: 'Erste Schritte',
    hint: 'Hund: WASD + Leertaste zum Springen. Katze: Pfeiltasten + Enter. Springt über die Gräben und stellt euch beide auf die goldene Matte!',
    map: [
      '########################',
      '#.........#_#..........#',
      '#..d......._........b..#',
      '#.........._...........#',
      '#.........#_#.....__...#',
      '#..........__.....__.EE#',
      '#..c......._......__.EE#',
      '#.........._...........#',
      '#.....f...#_#..........#',
      '########################',
    ],
  },
  {
    name: 'Druckplatten',
    hint: 'Eine Druckplatte hält ihr Tor offen, solange jemand drauf steht. Helft euch gegenseitig durch die Tore!',
    map: [
      '########################',
      '#......#.....#.........#',
      '#..d...#..c..#....y....#',
      '#......#.....X.........#',
      '#..x...#..f..#.........#',
      '#......#######.........#',
      '#......Y...............#',
      '#......#######....w....#',
      '################W#######',
      '##############.......b.#',
      '##############..w..EE..#',
      '########################',
    ],
  },
  {
    name: 'Katzensprung & Hundeloch',
    hint: 'Die Katze springt über niedrige Mauern und passt durch Katzenklappen. Der Hund buddelt sich unter Zäunen durch.',
    map: [
      '########################',
      '#c....L...L...C..x.#...#',
      '#.....L..fL...C....Y...#',
      '#.....L...L...C....#.E.#',
      '####################.E.#',
      '#d....D...._..D....#.y.#',
      '#.....D..b._..D....X...#',
      '#.....D...._..D....#...#',
      '########################',
    ],
  },
  {
    name: 'Kistenschieber',
    hint: 'Nur der Hund ist stark genug, Kisten zu schieben. Eine Kiste im Graben wird zur Brücke, eine Kiste auf der Platte hält das Tor für immer offen.',
    map: [
      '########################',
      '#.......__.......#.....#',
      '#.d.....__.......#..E..#',
      '#...B...__.......X..E..#',
      '#.......__..f....#.....#',
      '#.c.....__..B..x.#..b..#',
      '#.......__.......#.....#',
      '########################',
    ],
  },
  {
    name: 'Nasse Pfoten',
    hint: 'Der Hund kann schwimmen, die Katze nicht. Hund: schwimm zur Insel! Katze: nimm den oberen Gang.',
    map: [
      '########################',
      '#c.....X..f............#',
      '#####################.##',
      '#..~~~~~~~~~~~~~~~#....#',
      '#..~~~~~~~~~~~~~~~#.y..#',
      '#..~~~~...~~~~~~~~#....#',
      '#.d~~~~.x.~~~~~~~~Y.EE.#',
      '#..~~~~...~~~~~~~~#....#',
      '#..~~~~~~~~~~~~~~~#..b.#',
      '########################',
    ],
  },
  {
    name: 'Huckepack',
    hint: 'Hohe Mauern schafft die Katze nur vom Rücken des Hundes: Hund an die Mauer, Katze auf den Hund springen, dann nochmal springen!',
    map: [
      '########################',
      '#......H.......H.......#',
      '#......H..f....H.......#',
      '#..c...H...x...H...y...#',
      '#......X.......Y....EE.#',
      '#..d...H.......H....EE.#',
      '#......H.......H.b.....#',
      '########################',
    ],
  },
  {
    name: 'Saugroboter',
    hint: 'Vorsicht, Saugroboter! Springt drüber. Lila Doppelschalter: beide gleichzeitig drücken, dann bleibt das Tor offen.',
    map: [
      '########################',
      '#.....V...........z#...#',
      '#..................#...#',
      '#.c................#.E.#',
      '#.............V....Z.E.#',
      '#.d................#...#',
      '#.......R..........#.b.#',
      '#..................#...#',
      '#.....f...V.......z#...#',
      '########################',
    ],
  },
  {
    name: 'Floßbau',
    hint: 'Der Fluss ist zu breit für die Katze. Hund: schieb Kisten ins Wasser, bis die Katze rüberspringen kann!',
    map: [
      '########################',
      '#.......~~~......#.....#',
      '#..c....~~~......#..x..#',
      '#.......~~~..f...C.....#',
      '#...B...~~~......#.....#',
      '#.......~~~......#LLLLL#',
      '#...B...~~~......X.....#',
      '#..d....~~~......#..EE.#',
      '#.......~~~....b.#.....#',
      '########################',
    ],
  },
  {
    name: 'Teamwork',
    hint: 'Huckepack, Kisten und Doppelschalter – jetzt alles zusammen!',
    map: [
      '########################',
      '#......H...f.#......#..#',
      '#.c....H.y...#..V...#..#',
      '#......H.....X......Z.E#',
      '#.d....H..B..#....z.#.E#',
      '#......Y.....#......#..#',
      '#......H..x..#.z..V.#.b#',
      '########################',
    ],
  },
  {
    name: 'Das große Finale',
    hint: 'Katze oben, Hund unten – trefft euch in der Mitte. Ganz zum Schluss braucht ihr nochmal Huckepack und den Doppelschalter.',
    map: [
      '########################',
      '#.....#...L....__...x..#',
      '#..c..C...L.R..__......#',
      '#.....#...L....__..f...#',
      '#.....############Y#####',
      '#.....#.......f...zH...#',
      '#.....#..y...V.....H.z.#',
      '#.....#............Z.EE#',
      '#.....############X#####',
      '#.....#.~~~....__......#',
      '#..d..D.~~~..B.__..b...#',
      '#.....#.~~~....__......#',
      '########################',
    ],
  },
];
