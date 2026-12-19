/**
 * Zentrale Konfiguration für „Spielzeug-Leutkirch“.
 * Alle Farben, Materialien, Straßenbreiten, Bebauungsdichte, Baumzahl
 * sowie die 5 Hero-Spots inkl. späterer .glb-Austausch-Pfade werden hier gesteuert.
 */

export const MAP_CONFIG = {
  // --- Parametrisierbare Layout-Knöpfe (per Spec direkt anpassbar) ---
  roadWidth: 11.5,              // Breite Arcade-Straßen (~4+ Fahrzeugbreiten)
  spurRoadWidth: 9.5,           // Breite für den Abzweiger zum Autokino
  curbWidth: 0.75,              // Dezente helle Randsteine links & rechts
  houseOffsetFromRoad: 4.5,     // Garantierter Sicherheitsabstand zwischen Straßenrand und Hauswand
  houseDensity: 54,             // Zielanzahl prozeduraler Kulissen-Häuser (45–60)
  treeCount: 280,               // Anzahl Low-Poly-Bäume im grünen Baumgürtel (InstancedMesh)
  seed: 88299,                  // Deterministischer Seed (Postleitzahl Leutkirch!)

  // --- Weltgrenzen & Fahrzeug-Startpunkt ---
  worldBounds: {
    minX: -270,
    maxX: 215,
    minZ: -185,
    maxZ: 185
  },
  spawn: {
    x: -72,
    z: -10,
    // Blickrichtung entlang der Marktstraße Richtung Osten / Historisches Rathaus
    angle: 1.81
  },

  // --- Blaupausen-Modus (Taste B) ---
  blueprint: {
    url: './assets/ref/karte.gif',
    width: 420,
    height: 300,
    centerX: -45,
    centerZ: 0,
    y: 0.09,
    opacity: 0.62
  },

  // --- Material- & Farbregeln (matt, kein Plastikglanz) ---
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
    groundHillNear: '#8EB867',
    groundHillFar: '#A3C48A',
    plazaStone: '#D9D4C7',

    roadAsphalt: '#4A4E54',
    roadCurb: '#D9D6CE',
    roadLine: '#F1EFEA',

    stadtbachWater: '#6BAED6',
    stadtbachBank: '#C8C2B4',

    // Kulissen-Häuser: ruhige, entsättigte Putztöne
    houseWalls: ['#F4F1EA', '#EAE4D3', '#E8DFCA', '#DFE5DC', '#EFECE6'],
    // Satteldächer: Terrakotta/Ziegelrot oder helles Schiefergrau
    houseRoofsTerracotta: ['#C86D51', '#B85D43'],
    houseRoofsSlate: ['#6E757C'],

    // Architekturmodell-Kantenlinien
    edgeLine: '#3A3532',
    edgeOpacity: 0.18,
    edgeThresholdDeg: 28,

    // Bäume
    treeTrunk: '#8A6B52',
    treeFoliageConifer: ['#629457', '#55864D', '#6E9E5E'],
    treeFoliageDeciduous: ['#7EB05B', '#8DBD64', '#6FA353']
  },

  // --- Beleuchtung & Nebel ---
  lighting: {
    hemiIntensity: 1.45,
    sunIntensity: 2.05,
    sunPosition: [145, 118, 125], // Tiefstehende, warme Nachmittagssonne
    fogNear: 180,
    fogFar: 490
  },

  // --- Straßen-Splines (grob orientiert an Leutkirchs Altstadt-Ring / karte.gif) ---
  roads: {
    // Geschlossener, leicht D-förmiger Altstadt-Ring (Untere Grabenstraße / Graben / Altstadtring)
    ringPoints: [
      [-124, 8],
      [-114, -42],
      [-74, -74],
      [-22, -92],
      [40, -106],
      [96, -102],
      [130, -68],
      [132, -8],
      [114, 48],
      [78, 92],
      [22, 114],
      [-48, 112],
      [-98, 86],
      [-118, 48]
    ],

    // Marktstraße: breite Querverbindung mitten durch den Altstadt-Ring
    marktstrassePoints: [
      [-124, 8],
      [-74, -10],
      [-16, -24],
      [44, -24],
      [98, -20],
      [132, -8]
    ],

    // Abzweiger vom westlichen Ring hinaus zum Autokino-Areal am Stadtrand
    autokinoSpurPoints: [
      [-124, 8],
      [-154, 15],
      [-182, 22],
      [-206, 26]
    ]
  },

  // --- Stadtbach entlang der Unteren Grabenstraße (Ost/Südost) ---
  stadtbach: {
    width: 6.8,
    points: [
      [172, -118],
      [162, -58],
      [152, 4],
      [134, 62],
      [102, 110],
      [54, 142],
      [-4, 162],
      [-64, 174]
    ]
  },

  // --- 5 Markante Hero-Spots (jeweils mit glbPath-Hook für späteren 1:1-Tausch) ---
  heroSpots: {
    rathaus: {
      id: 'rathaus',
      label: 'Historisches Rathaus',
      x: -14,
      z: -44,
      rotationY: 0.14,
      keepOutRadius: 19,
      glbPath: null,      // z. B. './assets/models/rathaus.glb'
      glbScale: 1.0
    },
    stMartin: {
      id: 'stMartin',
      label: 'St. Martin Kirche',
      x: 78,
      z: -68,
      rotationY: -0.35,
      keepOutRadius: 24,
      glbPath: null,      // z. B. './assets/models/st-martin.glb'
      glbScale: 1.0
    },
    dreifaltigkeitskirche: {
      id: 'dreifaltigkeitskirche',
      label: 'Dreifaltigkeitskirche',
      x: 56,
      z: 62,
      rotationY: 0.52,
      keepOutRadius: 21,
      glbPath: null,      // z. B. './assets/models/dreifaltigkeit.glb'
      glbScale: 1.0
    },
    steinkuhPlatz: {
      id: 'steinkuhPlatz',
      label: 'Steinkuh-Platz',
      x: -44,
      z: 44,
      rotationY: 0.25,
      plazaRadius: 17,
      keepOutRadius: 21,
      glbPath: null,      // z. B. './assets/models/steinkuh.glb'
      glbScale: 1.0
    },
    autokino: {
      id: 'autokino',
      label: 'Autokino-Areal',
      x: -216,
      z: 28,
      screenX: -242,
      screenZ: 28,
      rotationY: Math.PI / 2,
      plazaWidth: 48,
      plazaDepth: 36,
      keepOutRadius: 34,
      glbPath: null,      // z. B. './assets/models/autokino.glb'
      glbScale: 1.0
    }
  },

  // --- Interaktive Minispiel-Stationen auf der Leutkirch-Map ---
  stations: [
    {
      id: 'kuh',
      title: 'Leutkirch: Kuh aus Stein',
      shortLabel: 'Steinkuh-Platz',
      desc: 'Hier entsteht das Physik-Wurfspiel vor der berühmten Leutkircher Kuh aus Stein: Flaschen oder Lasso werfen, Kollisionen treffen und Punkte sammeln!',
      x: -36,
      z: 44,
      radius: 7.5,
      color: 0x38bdf8
    },
    {
      id: 'autokino',
      title: 'Autokino Leutkirch',
      shortLabel: 'Autokino',
      desc: 'Parke direkt vor der großen Leinwand am Stadtrand und schau dir später Familien- und Wichtel-Kurzfilme per VideoTexture an.',
      x: -214,
      z: 28,
      radius: 8.5,
      color: 0xa855f7
    },
    {
      id: 'rathaus',
      title: 'Historisches Rathaus & Marktstraße',
      shortLabel: 'Rathausplatz',
      desc: 'Das Herz der Leutkircher Altstadt. Perfekter Treffpunkt für Stadtrallyes, Zeitrennen und spätere Minispiele.',
      x: -14,
      z: -32,
      radius: 7.0,
      color: 0xf97316
    },
    {
      id: 'wald',
      title: 'Stadtbach & Baumgürtel',
      shortLabel: 'Am Stadtbach',
      desc: 'Am grünen Rand der Unteren Grabenstraße warten später Brennholz- und Biber-Abenteuer.',
      x: 112,
      z: 48,
      radius: 7.0,
      color: 0x22c55e
    }
  ]
};
