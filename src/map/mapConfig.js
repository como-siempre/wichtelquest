/**
 * Zentrale Konfiguration für „Spielzeug-Leutkirch“ (v1.1 – SVG-Grundriss & 8 Hero-Spots).
 * Koordinaten sind direkt aus assets/ref/map.svg (1920x1920, Maßstab 0.21 m/px, Zentrum 960/960)
 * abgeleitet, mit breiten Arcade-Straßen für flüssiges Fahren und Driften.
 */

export const MAP_CONFIG = {
  // --- Parametrisierbare Layout-Knöpfe (einfach anpassbar) ---
  roadWidth: 11.5,              // Breite Arcade-Hauptstraßen (Altstadt-Ring & Marktstraße)
  innerRoadWidth: 9.8,          // Breite für Kornhausstraße / Bachstraße
  spurRoadWidth: 9.5,           // Breite für den Abzweiger zum Autokino
  curbWidth: 0.75,              // Dezente helle Randsteine links & rechts
  houseOffsetFromRoad: 4.0,     // Garantierter Sicherheitsabstand zwischen Straßenrand und Hauswand
  houseDensity: 125,            // Zielanzahl der ausgegrauten SVG-Altstadt- & Randgebäude
  treeCount: 340,               // Anzahl Low-Poly-Bäume (Baumgürtel + Wilhelmshöhe, InstancedMesh)
  seed: 88299,                  // Deterministischer Seed (PLZ Leutkirch)

  // --- Weltgrenzen & Fahrzeug-Startpunkt (inkl. befahrbarer Wilhelmshöhe im Norden!) ---
  worldBounds: {
    minX: -295,
    maxX: 235,
    minZ: -285,
    maxZ: 215
  },
  spawn: {
    // Start auf der westlichen Marktstraße mit Blick auf Gotisches Haus, Gänsbühl, Rathaus & St. Martin
    x: -116,
    z: 2,
    angle: 1.82
  },

  // --- Blaupausen-Modus (Taste B) – nutzt jetzt direkt assets/ref/map.svg ---
  blueprint: {
    url: './assets/ref/map.svg',
    fallbackUrl: './assets/ref/karte.gif',
    width: 403.2,               // 1920 px * 0.21 m/px
    height: 403.2,
    centerX: 0,
    centerZ: 0,
    y: 0.19,
    opacity: 0.62
  },

  // --- Material- & Farbregeln (durchgehend matt, kein Plastikglanz) ---
  materials: {
    roughness: 0.88,
    metalness: 0.05
  },

  colors: {
    skyAndFog: '#D8ECFA',
    hemiSky: '#CBE7FF',
    hemiGround: '#9EA88E',
    sunLight: '#FFF2DC',

    groundGrass: '#9BC472',
    groundHillNear: '#8CB665',
    groundHillFar: '#A0C287',
    wilhelmshoeheGrass: '#7EA959',
    plazaStone: '#DDD7CA',
    gaensbuehlStone: '#E2DCCE',

    roadAsphalt: '#4A4E54',
    roadCurb: '#D9D6CE',
    roadLine: '#F1EFEA',

    stadtbachWater: '#6BAED6',
    stadtbachBank: '#C8C2B4',

    // Kulissen-Häuser: ruhige, entsättigte Putztöne
    houseWalls: ['#F4F1EA', '#EAE4D3', '#E8DFCA', '#DFE5DC', '#EFECE6'],
    // Satteldächer: warmes Terrakotta/Ziegelrot oder helles Schiefergrau
    houseRoofsTerracotta: ['#C86D51', '#B85D43'],
    houseRoofsSlate: ['#6E757C'],

    // Dezente Architekturmodell-Kantenlinien
    edgeLine: '#3A3532',
    edgeOpacity: 0.18,
    edgeThresholdDeg: 28,

    // Bäume
    treeTrunk: '#8A6B52',
    treeFoliageConifer: ['#5E8F54', '#52824A', '#6A9A5B'],
    treeFoliageDeciduous: ['#7EB05B', '#8DBD64', '#6DA152']
  },

  // --- Beleuchtung & Nebel ---
  lighting: {
    hemiIntensity: 1.45,
    sunIntensity: 2.05,
    sunPosition: [155, 128, 135],
    fogNear: 205,
    fogFar: 560
  },

  // --- Leicht ansteigende Topografie am Gänsbühl (1) ---
  gaensbuehlSlope: {
    centerX: -54,
    centerZ: -44,
    halfWidth: 20,      // Breite X (sanft nach außen auslaufend)
    zBottom: -19,       // Anschluss auf Höhe 0 an der Marktstraße
    zTop: -62,          // Oberer Platzbereich Richtung Bockturm
    maxHeight: 1.75,    // Sanfter, gut fahrbarer Anstieg (~3°)
    fadeMargin: 8.5     // Weicher Randübergang ohne Stufen
  },

  // --- Wilhelmshöhe (9): grüner, bewaldeter Berg oberhalb der Altstadt (jetzt per Bergstraße befahrbar!) ---
  wilhelmshoehe: {
    centerX: 78,
    centerZ: -210,
    radiusX: 120,
    radiusZ: 74,
    height: 28,
    treeCount: 115
  },

  // --- Straßen-Splines direkt aus assets/ref/map.svg abgeleitet ---
  roads: {
    // 1. Äußerer Altstadt-Ring (Untere Grabenstraße / Altstadtring)
    ringPoints: [
      [-156, 14],
      [-146, -42],
      [-110, -88],
      [-52, -118],
      [18, -134],
      [96, -136],
      [148, -94],
      [158, -22],
      [142, 46],
      [108, 104],
      [52, 144],
      [-10, 154],
      [-78, 140],
      [-128, 102],
      [-150, 56]
    ],

    // 2. Marktstraße (breite Hauptachse quer durch die Altstadt)
    marktstrassePoints: [
      [-156, 14],
      [-104, 0],
      [-54, -14],
      [12, -18],
      [78, -18],
      [158, -22]
    ],

    // 3. Bachstraße -> Kornhausstraße -> Lindenstraße (breite Innenstadt-Querverbindung)
    kornhausBachPoints: [
      [-150, 52],
      [-92, 46],
      [-40, 42],
      [-16, 68],
      [0, 110],
      [12, 152]
    ],

    // 4. Abzweiger vom westlichen Ring hinaus zum Autokino-Areal am Stadtrand
    autokinoSpurPoints: [
      [-156, 14],
      [-186, 18],
      [-216, 22],
      [-232, 24]
    ],

    // 5. Wilhelmshöhe-Bergstraße: geschwungene Panoramastraße vom Nord-Ring hoch bis zum Gipfel-Pavillon!
    wilhelmshoeheRoadPoints: [
      [18, -134],
      [6, -166],
      [14, -206],
      [44, -234],
      [78, -226],
      [92, -206]
    ]
  },

  // --- Stadtbach entlang der Unteren Grabenstraße (Ost/Südost) ---
  stadtbach: {
    width: 6.8,
    points: [
      [190, -112],
      [180, -34],
      [164, 42],
      [130, 108],
      [76, 158],
      [16, 184],
      [-42, 198]
    ]
  },

  // --- Alle 8 Leutkircher Hero-Spots + Steinkuh-Platz + Autokino (jeweils mit glbPath-Hook!) ---
  heroSpots: {
    // 1 – Gänsbühl (leicht ansteigender Platz + Gänsebrunnen)
    gaensbuehl: {
      id: 'hero_gaensbuehl',
      label: 'Gänsbühl',
      x: -54,
      z: -41,
      rotationY: 0.16,
      keepOutRadius: 19,
      glbPath: null,
      glbScale: 1.0
    },
    // 2 – Historisches Rathaus (Barocker Profanbau, rötlich-terrakotta, Wappen, dunkles Dach)
    rathaus: {
      id: 'hero_rathaus',
      label: 'Historisches Rathaus',
      x: -29,
      z: -39,
      rotationY: 0.18,
      keepOutRadius: 18,
      glbPath: null,
      glbScale: 1.0
    },
    // 3 – Bockgebäude (Spätgotisches Heimatmuseum am Gänsbühl, helle Fassade, steiles rotes Dach)
    bockgebaeude: {
      id: 'hero_bockgebaeude',
      label: 'Bockgebäude',
      x: -82,
      z: -56,
      rotationY: 0.45,
      keepOutRadius: 16,
      glbPath: null,
      glbScale: 1.0
    },
    // 4 – Bockturm (ca. 30 m hoher schlanker weißer Wehrturm mit abgesetztem Obergeschoss & rotem Spitzdach)
    bockturm: {
      id: 'hero_bockturm',
      label: 'Bockturm',
      x: -72,
      z: -77,
      rotationY: 0.35,
      keepOutRadius: 12,
      glbPath: null,
      glbScale: 1.0
    },
    // 5 – Kath. Pfarrkirche St. Martin (Nordost, groß, weiß, rotes Satteldach, barocke Zwiebelhaube)
    stMartin: {
      id: 'hero_st_martin',
      label: 'Kath. Pfarrkirche St. Martin',
      x: 78,
      z: -80,
      rotationY: -0.34,
      keepOutRadius: 25,
      glbPath: null,
      glbScale: 1.0
    },
    // 6 – Evang. Dreifaltigkeitskirche (Südost am Ring, weiß, rotes Dach, sehr schlanker spitzer grauer Turm)
    dreifaltigkeitskirche: {
      id: 'hero_dreifaltigkeitskirche',
      label: 'Evang. Dreifaltigkeitskirche',
      x: 52,
      z: 86,
      rotationY: 0.48,
      keepOutRadius: 23,
      glbPath: null,
      glbScale: 1.0
    },
    // 7 – Kornhaus (Ocker/Beige, markanter Giebel, steiles Ziegeldach, südlich Marktstraße)
    kornhaus: {
      id: 'hero_kornhaus',
      label: 'Kornhaus',
      x: -36,
      z: 14,
      rotationY: 0.16,
      keepOutRadius: 18,
      glbPath: null,
      glbScale: 1.0
    },
    // 8 – Gotisches Haus (Ältestes Haus: heller Sockel, dunkles Fachwerk-Obergeschoss, steiles Dach)
    gotischesHaus: {
      id: 'hero_gotisches_haus',
      label: 'Gotisches Haus',
      x: -102,
      z: -21,
      rotationY: 0.24,
      keepOutRadius: 16,
      glbPath: null,
      glbScale: 1.0
    },
    // --- Weitere markante illustrierte Altstadt-Gebäude aus assets/ref/map.svg ---
    // Altes Kloster & Pfarrhaus (nordwestlich hinter St. Martin, geistliches Viertel)
    altesKloster: {
      id: 'hero_altes_kloster',
      label: 'Altes Kloster & Pfarrhaus',
      x: 52,
      z: -98,
      rotationY: -0.25,
      keepOutRadius: 19,
      glbPath: null,
      glbScale: 1.0
    },
    // Pulverturm (mittelalterlicher Rundturm mit rotem Kegeldach an der Nordost-Mauer)
    pulverturm: {
      id: 'hero_pulverturm',
      label: 'Pulverturm',
      x: 106,
      z: -110,
      rotationY: 0,
      keepOutRadius: 11,
      glbPath: null,
      glbScale: 1.0
    },
    // Gedächtniskirche / Altes Spital (östlich von St. Martin)
    gedaechtniskirche: {
      id: 'hero_gedaechtniskirche',
      label: 'Gedächtniskirche & Altes Spital',
      x: 114,
      z: -68,
      rotationY: -0.28,
      keepOutRadius: 15,
      glbPath: null,
      glbScale: 1.0
    },
    // Großes Doppel-Giebelhaus am östlichen Marktstraßen-Ende
    marktOsthaus: {
      id: 'hero_markt_osthaus',
      label: 'Patrizierhaus Marktstraße Ost',
      x: 102,
      z: -40,
      rotationY: -0.15,
      keepOutRadius: 16,
      glbPath: null,
      glbScale: 1.0
    },
    // Schloss- & Spitalensemble mit Schlossteich im Südwesten der Altstadt
    schlossSued: {
      id: 'hero_schloss_sued',
      label: 'Altes Schloss & Spitalhof',
      x: -52,
      z: 108,
      rotationY: 0.14,
      keepOutRadius: 24,
      glbPath: null,
      glbScale: 1.0
    },
    // Hohes Bürgerhaus westlich neben dem Kornhaus (Paradiesgässle)
    kornhausNachbar: {
      id: 'hero_kornhaus_nachbar',
      label: 'Bürgerhaus am Kornhaus',
      x: -64,
      z: 15,
      rotationY: 0.22,
      keepOutRadius: 15,
      glbPath: null,
      glbScale: 1.0
    },
    // Historisches Treppengiebelhaus an der Lammgasse
    lammgasseHaus: {
      id: 'hero_lammgasse_haus',
      label: 'Treppengiebelhaus Lammgasse',
      x: 24,
      z: 24,
      rotationY: 0.35,
      keepOutRadius: 14,
      glbPath: null,
      glbScale: 1.0
    },
    // Weißes Doppelgiebel-Bürgerhaus direkt östlich neben dem Rathaus
    rathausNachbar: {
      id: 'hero_rathaus_nachbar',
      label: 'Bürgerhaus am Rathaus',
      x: -6,
      z: -39,
      rotationY: 0.08,
      keepOutRadius: 13,
      glbPath: null,
      glbScale: 1.0
    },
    // Steinkuh-Spot (erhalten, freier Platz im Südwesten der Altstadt)
    steinkuhPlatz: {
      id: 'hero_steinkuh',
      label: 'Steinkuh-Platz',
      x: -108,
      z: 82,
      rotationY: 0.28,
      plazaRadius: 16,
      keepOutRadius: 20,
      glbPath: null,
      glbScale: 1.0
    },
    // Autokino-Areal (erhalten, am westlichen Stadtrand mit VideoTexture-Hook)
    autokino: {
      id: 'hero_autokino',
      label: 'Autokino-Areal',
      x: -242,
      z: 24,
      screenX: -268,
      screenZ: 24,
      rotationY: Math.PI / 2,
      plazaWidth: 48,
      plazaDepth: 36,
      keepOutRadius: 34,
      glbPath: null,
      glbScale: 1.0
    }
  },

  // --- Interaktive Minispiel-Stationen auf der verfeinerten Leutkirch-Map ---
  stations: [
    {
      id: 'kuh',
      title: 'Leutkirch: Kuh aus Stein',
      shortLabel: 'Steinkuh-Platz',
      desc: 'Hier entsteht das Physik-Wurfspiel vor der berühmten Leutkircher Kuh aus Stein: Flaschen oder Lasso werfen, Kollisionen treffen und Punkte sammeln!',
      x: -98,
      z: 82,
      radius: 7.5,
      color: 0x38bdf8
    },
    {
      id: 'autokino',
      title: 'Autokino Leutkirch',
      shortLabel: 'Autokino',
      desc: 'Parke direkt vor der großen Leinwand am Stadtrand und schau dir später Familien- und Wichtel-Kurzfilme per VideoTexture an.',
      x: -240,
      z: 24,
      radius: 8.5,
      color: 0xa855f7
    },
    {
      id: 'gaensbuehl',
      title: 'Gänsbühl & Historisches Rathaus',
      shortLabel: 'Gänsbühl',
      desc: 'Das mittelalterliche Herz Leutkirchs – umrahmt von Rathaus (1740/41), Bockgebäude und dem 30 m hohen Bockturm.',
      x: -54,
      z: -30,
      radius: 7.5,
      color: 0xf97316
    },
    {
      id: 'wald',
      title: 'Stadtbach & Wilhelmshöhe-Blick',
      shortLabel: 'Am Stadtbach',
      desc: 'Am grünen Rand der Unteren Grabenstraße warten später Brennholz- und Biber-Abenteuer.',
      x: 142,
      z: 46,
      radius: 7.0,
      color: 0x22c55e
    }
  ]
};
