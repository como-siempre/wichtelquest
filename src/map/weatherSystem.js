import * as THREE from 'three';

/**
 * Wetter- & Tageszeiten-System für „Spielzeug-Leutkirch“:
 * - 4 Wettermodi: clear (Klar), snow (Schneefall + Bodenschnee), rain (Regen + nasse Straßen), fog (Nebelschwaden)
 * - 4 Tageszeiten: morning (Morgen), noon (Mittag), sunset (Abend), night (Nacht mit Sternenhimmel & Mond)
 * - Frei kombinierbar + weiche Übergänge + warme Altstadt-Akzentlichter an den Wahrzeichen
 */

export const WEATHER_MODES = {
  clear: {
    id: 'clear',
    label: 'Klar',
    icon: '☀️',
    snowGround: 0,
    rainWet: 0,
    sunFactor: 1.0,
    hemiFactor: 1.0,
    fogNear: 780,
    fogFar: 2550,
    skyBlendHex: null,
    skyBlend: 0,
    cloudHex: '#FFFFFF',
    waterHex: '#5AA9D6',
    headlightBoost: 0
  },
  snow: {
    id: 'snow',
    label: 'Schnee',
    icon: '❄️',
    snowGround: 0.78,
    rainWet: 0,
    sunFactor: 0.58,
    hemiFactor: 0.96,
    fogNear: 95,
    fogFar: 620,
    skyBlendHex: '#D8E3EE',
    skyBlend: 0.58,
    cloudHex: '#E5ECF4',
    waterHex: '#7A9CB2',
    headlightBoost: 0.25
  },
  rain: {
    id: 'rain',
    label: 'Regen',
    icon: '🌧️',
    snowGround: 0,
    rainWet: 1.0,
    sunFactor: 0.45,
    hemiFactor: 0.80,
    fogNear: 110,
    fogFar: 680,
    skyBlendHex: '#637180',
    skyBlend: 0.65,
    cloudHex: '#7A8796',
    waterHex: '#3D6278',
    headlightBoost: 0.40
  },
  fog: {
    id: 'fog',
    label: 'Nebel',
    icon: '🌫️',
    snowGround: 0,
    rainWet: 0.22,
    sunFactor: 0.38,
    hemiFactor: 0.88,
    fogNear: 18,
    fogFar: 150,
    skyBlendHex: '#C7D0D8',
    skyBlend: 0.78,
    cloudHex: '#CDD5DC',
    waterHex: '#5A7B8C',
    headlightBoost: 0.55
  }
};

export const TIME_MODES = {
  morning: {
    id: 'morning',
    label: 'Morgen',
    icon: '🌅',
    skyHex: '#C2DCF4',
    hemiSkyHex: '#D8E8FA',
    hemiGroundHex: '#8FA086',
    hemiIntensity: 1.28,
    sunHex: '#FFD4A3',
    sunIntensity: 1.75,
    sunPos: [320, 95, -80],
    headlightFactor: 0.15,
    landmarkLightIntensity: 0.2,
    discHex: '#FFE4B8',
    discOpacity: 0.55,
    starOpacity: 0
  },
  noon: {
    id: 'noon',
    label: 'Mittag',
    icon: '☀️',
    skyHex: '#D8ECFA',
    hemiSkyHex: '#CBE7FF',
    hemiGroundHex: '#9EA88E',
    hemiIntensity: 1.48,
    sunHex: '#FFF2DC',
    sunIntensity: 2.08,
    sunPos: [260, 240, 210],
    headlightFactor: 0,
    landmarkLightIntensity: 0,
    discHex: '#FFF8DC',
    discOpacity: 0.0,
    starOpacity: 0
  },
  sunset: {
    id: 'sunset',
    label: 'Abend',
    icon: '🌇',
    skyHex: '#DF936C',
    hemiSkyHex: '#F5A47D',
    hemiGroundHex: '#55445E',
    hemiIntensity: 1.12,
    sunHex: '#FF964F',
    sunIntensity: 1.72,
    sunPos: [-330, 66, 115],
    headlightFactor: 0.55,
    landmarkLightIntensity: 1.6,
    discHex: '#FFB26B',
    discOpacity: 0.92,
    starOpacity: 0.18
  },
  night: {
    id: 'night',
    label: 'Nacht',
    icon: '🌙',
    skyHex: '#0D1729',
    hemiSkyHex: '#2A4068',
    hemiGroundHex: '#131B2A',
    hemiIntensity: 0.58,
    sunHex: '#9AB8E8',
    sunIntensity: 0.62,
    sunPos: [-180, 225, -140],
    headlightFactor: 1.0,
    landmarkLightIntensity: 3.2,
    discHex: '#DCE8FF',
    discOpacity: 0.95,
    starOpacity: 1.0
  }
};

function createSoftCircleTexture(size = 64, innerAlpha = 0.95, midStop = 0.45) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(255,255,255,${innerAlpha})`);
  grad.addColorStop(midStop, `rgba(240,247,255,${innerAlpha * 0.48})`);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWeatherSystem({
  scene,
  hemiLight,
  dirLight,
  config,
  getWeatherTargets,
  getFollowPosition
}) {
  const rng = mulberry32(20261227);
  let activeWeather = 'clear';
  let activeTime = 'noon';

  const baseSkyColor = new THREE.Color(config?.colors?.skyAndFog || '#D8ECFA');
  const curSkyColor = baseSkyColor.clone();
  const targetSkyColor = new THREE.Color();
  const curHemiSky = new THREE.Color(config?.colors?.hemiSky || '#CBE7FF');
  const curHemiGround = new THREE.Color(config?.colors?.hemiGround || '#9EA88E');
  const curSunColor = new THREE.Color(config?.colors?.sunLight || '#FFF2DC');
  const curSunPos = new THREE.Vector3(...(config?.lighting?.sunPosition || [260, 240, 210]));
  const targetSunPos = curSunPos.clone();
  const tmpColor = new THREE.Color();
  const tmpColor2 = new THREE.Color();

  let curFogNear = config?.lighting?.fogNear || 780;
  let curFogFar = config?.lighting?.fogFar || 2550;
  let curSnow = 0;
  let curRain = 0;
  let curFogPuffs = 0;
  let curHeadlight = 0;
  let curLandmarkIntensity = 0;
  let curStarOpacity = 0;
  let curDiscOpacity = 0;
  let lastAppliedSnow = -1;
  let lastAppliedRain = -1;

  // Snapshot-Referenzen auf die Welt-Materialien (lazy beim ersten Zugriff nach buildWorld)
  let baseHillNearHex = null;
  let baseHillFarHex = null;
  let baseFoliageEmissive = new THREE.Color('#000000');
  let landmarkHeightsApplied = false;

  const weatherGroup = new THREE.Group();
  weatherGroup.name = 'LeutkirchWeatherSystem';
  scene.add(weatherGroup);

  // -------------------------------------------------------------------------
  // 1. SCHNEEFALL (2400 weiche Flocken im 160 × 70 × 160 m Wrap-Volumen)
  // -------------------------------------------------------------------------
  const SNOW_COUNT = 2400;
  const SNOW_SPAN = 160;
  const SNOW_H = 70;
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSpeeds = new Float32Array(SNOW_COUNT);
  const snowPhases = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPos[i * 3] = (rng() - 0.5) * SNOW_SPAN;
    snowPos[i * 3 + 1] = rng() * SNOW_H;
    snowPos[i * 3 + 2] = (rng() - 0.5) * SNOW_SPAN;
    snowSpeeds[i] = 2.4 + rng() * 2.2;
    snowPhases[i] = rng() * Math.PI * 2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    map: createSoftCircleTexture(64, 0.96, 0.42),
    color: '#FFFFFF',
    size: 0.72,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  weatherGroup.add(snowPoints);

  // -------------------------------------------------------------------------
  // 2. REGEN (1400 schräge Tropfen-Linien in 1 Draw Call)
  // -------------------------------------------------------------------------
  const RAIN_COUNT = 1400;
  const RAIN_SPAN = 120;
  const RAIN_H = 60;
  const RAIN_STREAK_LEN = 1.65;
  const RAIN_SLANT_X = 0.24;
  const RAIN_SLANT_Z = 0.14;
  const rainBase = new Float32Array(RAIN_COUNT * 3);
  const rainSpeeds = new Float32Array(RAIN_COUNT);
  const rainVerts = new Float32Array(RAIN_COUNT * 6);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainBase[i * 3] = (rng() - 0.5) * RAIN_SPAN;
    rainBase[i * 3 + 1] = rng() * RAIN_H;
    rainBase[i * 3 + 2] = (rng() - 0.5) * RAIN_SPAN;
    rainSpeeds[i] = 32 + rng() * 14;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainVerts, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: '#B8D4EA',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  weatherGroup.add(rainLines);

  // -------------------------------------------------------------------------
  // 3. ALLGÄU-BODENNEBEL (260 große weiche Nebelschwaden)
  // -------------------------------------------------------------------------
  const MIST_COUNT = 260;
  const MIST_SPAN = 220;
  const MIST_H = 22;
  const mistPos = new Float32Array(MIST_COUNT * 3);
  const mistSpeeds = new Float32Array(MIST_COUNT);
  for (let i = 0; i < MIST_COUNT; i++) {
    mistPos[i * 3] = (rng() - 0.5) * MIST_SPAN;
    mistPos[i * 3 + 1] = rng() * MIST_H - 1.5;
    mistPos[i * 3 + 2] = (rng() - 0.5) * MIST_SPAN;
    mistSpeeds[i] = 1.4 + rng() * 2.2;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistMat = new THREE.PointsMaterial({
    map: createSoftCircleTexture(96, 0.36, 0.35),
    color: '#E3E9EE',
    size: 28,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.frustumCulled = false;
  mistPoints.visible = false;
  weatherGroup.add(mistPoints);

  // -------------------------------------------------------------------------
  // 4. STERNENHIMMEL (900 Sterne innerhalb Kamera-Far-Plane 780 m) & SONNE/MOND
  // -------------------------------------------------------------------------
  const STAR_COUNT = 900;
  const starPos = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(0.12 + rng() * 0.88); // nur obere Himmelshälfte
    const r = 520 + rng() * 90;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#EEF4FF',
    size: 2.8,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.visible = false;
  weatherGroup.add(stars);

  const discMat = new THREE.MeshBasicMaterial({
    color: '#FFF4CE',
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false
  });
  const celDisc = new THREE.Mesh(new THREE.CircleGeometry(24, 24), discMat);
  celDisc.visible = false;
  weatherGroup.add(celDisc);

  // -------------------------------------------------------------------------
  // 5. WARME ALTSTADT-Wahrzeichen-LICHTER (blenden bei Abend & Nacht sanft ein)
  // -------------------------------------------------------------------------
  const LANDMARK_SPOTS = [
    { x: 174, yOff: 14, z: -168 }, // Rathaus / Gänsbühl
    { x: 142, yOff: 12, z: -40 },  // Marktstraße Zentrum
    { x: 208, yOff: 16, z: -46 },  // St. Martin
    { x: 13, yOff: 14, z: -89 },   // Dreifaltigkeitskirche
    { x: 110, yOff: 13, z: -175 }  // Kornhaus
  ];
  const landmarkLights = LANDMARK_SPOTS.map((spot) => {
    const pt = new THREE.PointLight(0xffbe6b, 0, 82, 1.6);
    pt.position.set(spot.x, spot.yOff, spot.z);
    pt.castShadow = false;
    pt.visible = false;
    weatherGroup.add(pt);
    return { light: pt, ...spot };
  });

  function setWeather(mode) {
    if (!WEATHER_MODES[mode]) return false;
    activeWeather = mode;
    return true;
  }

  function setTimeOfDay(mode) {
    if (!TIME_MODES[mode]) return false;
    activeTime = mode;
    return true;
  }

  function setPreset(weather, timeOfDay) {
    if (weather && WEATHER_MODES[weather]) activeWeather = weather;
    if (timeOfDay && TIME_MODES[timeOfDay]) activeTime = timeOfDay;
  }

  function getState() {
    return {
      weather: activeWeather,
      timeOfDay: activeTime,
      headlightFactor: curHeadlight
    };
  }

  function wrapCoord(val, center, span) {
    const half = span * 0.5;
    let d = val - center;
    if (d > half) d -= span * Math.ceil((d - half) / span);
    else if (d < -half) d += span * Math.ceil((-half - d) / span);
    return center + d;
  }

  function update(dt, elapsed = 0) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
    const k = 1 - Math.exp(-safeDt * 3.5);
    const wCfg = WEATHER_MODES[activeWeather] || WEATHER_MODES.clear;
    const tCfg = TIME_MODES[activeTime] || TIME_MODES.noon;

    // 1. Himmel, Licht & Nebel weich überblenden
    targetSkyColor.set(tCfg.skyHex);
    if (wCfg.skyBlendHex && wCfg.skyBlend > 0) {
      tmpColor.set(wCfg.skyBlendHex);
      // Bei Nacht soll Nebel/Regen den Himmel nicht taghell machen
      if (activeTime === 'night') tmpColor.multiplyScalar(0.18);
      else if (activeTime === 'sunset') tmpColor.multiplyScalar(0.72);
      targetSkyColor.lerp(tmpColor, wCfg.skyBlend);
    }
    curSkyColor.lerp(targetSkyColor, k);

    if (scene.background && scene.background.isColor) {
      scene.background.copy(curSkyColor);
    } else {
      scene.background = curSkyColor.clone();
    }

    const tFogNear = activeTime === 'night' && activeWeather === 'clear' ? 280 : wCfg.fogNear;
    const tFogFar = activeTime === 'night' && activeWeather === 'clear' ? 1150 : wCfg.fogFar;
    curFogNear = THREE.MathUtils.lerp(curFogNear, tFogNear, k);
    curFogFar = THREE.MathUtils.lerp(curFogFar, tFogFar, k);
    if (scene.fog) {
      scene.fog.color.copy(curSkyColor);
      scene.fog.near = curFogNear;
      scene.fog.far = curFogFar;
    }

    if (hemiLight) {
      curHemiSky.lerp(tmpColor.set(tCfg.hemiSkyHex), k);
      curHemiGround.lerp(tmpColor2.set(tCfg.hemiGroundHex), k);
      hemiLight.color.copy(curHemiSky);
      hemiLight.groundColor.copy(curHemiGround);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, tCfg.hemiIntensity * wCfg.hemiFactor, k);
    }

    if (dirLight) {
      curSunColor.lerp(tmpColor.set(tCfg.sunHex), k);
      dirLight.color.copy(curSunColor);
      dirLight.intensity = THREE.MathUtils.lerp(dirLight.intensity, tCfg.sunIntensity * wCfg.sunFactor, k);
      targetSunPos.set(tCfg.sunPos[0], tCfg.sunPos[1], tCfg.sunPos[2]);
      curSunPos.lerp(targetSunPos, k);
      dirLight.position.copy(curSunPos);
    }

    curSnow = THREE.MathUtils.lerp(curSnow, wCfg.snowGround, k);
    if (Math.abs(curSnow - wCfg.snowGround) < 0.002) curSnow = wCfg.snowGround;
    curRain = THREE.MathUtils.lerp(curRain, wCfg.rainWet, k);
    if (Math.abs(curRain - wCfg.rainWet) < 0.002) curRain = wCfg.rainWet;
    curFogPuffs = THREE.MathUtils.lerp(curFogPuffs, activeWeather === 'fog' ? 1.0 : 0.0, k);

    const targetHeadlight = Math.min(1, tCfg.headlightFactor + wCfg.headlightBoost);
    curHeadlight = THREE.MathUtils.lerp(curHeadlight, targetHeadlight, k);

    curLandmarkIntensity = THREE.MathUtils.lerp(curLandmarkIntensity, tCfg.landmarkLightIntensity, k);
    for (let i = 0; i < landmarkLights.length; i++) {
      const lm = landmarkLights[i];
      lm.light.intensity = curLandmarkIntensity;
      lm.light.visible = curLandmarkIntensity > 0.04;
    }

    // 2. Material- & Bodenschnee-Effekte auf der Karte
    const targets = typeof getWeatherTargets === 'function' ? getWeatherTargets() : null;
    if (targets) {
      if (!landmarkHeightsApplied && typeof targets.getTerrainHeight === 'function') {
        landmarkHeightsApplied = true;
        landmarkLights.forEach((lm) => {
          lm.light.position.y = targets.getTerrainHeight(lm.x, lm.z) + lm.yOff;
        });
      }

      if (targets.terrain && typeof targets.terrain.setSnowAmount === 'function') {
        if (Math.abs(curSnow - lastAppliedSnow) > 0.015 || (curSnow === wCfg.snowGround && lastAppliedSnow !== curSnow)) {
          lastAppliedSnow = curSnow;
          targets.terrain.setSnowAmount(curSnow);
        }
      }

      if (targets.roadNetwork && typeof targets.roadNetwork.setWeatherVisuals === 'function') {
        if (Math.abs(curRain - lastAppliedRain) > 0.01 || Math.abs(curSnow - lastAppliedSnow) < 0.02) {
          lastAppliedRain = curRain;
          targets.roadNetwork.setWeatherVisuals({
            rain: curRain,
            snow: curSnow,
            waterHex: activeTime === 'night' ? '#1E3447' : wCfg.waterHex
          });
        }
      }

      const pavingMat = typeof targets.getAltstadtPavingMat === 'function' ? targets.getAltstadtPavingMat() : null;
      if (pavingMat) {
        pavingMat.roughness = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(config?.materials?.roughness || 0.88, 0.34, curRain),
          0.92,
          curSnow
        );
        pavingMat.metalness = THREE.MathUtils.lerp(config?.materials?.metalness || 0.05, 0.18, curRain) * (1 - curSnow * 0.7);
        tmpColor.set('#FFFFFF').lerp(tmpColor2.set('#AEB6BE'), curRain * 0.85).lerp(tmpColor2.set('#EEF4FA'), curSnow * 0.85);
        pavingMat.color.copy(tmpColor);
        if (pavingMat.emissive) {
          pavingMat.emissive.set('#D8E4F0');
          pavingMat.emissiveIntensity = curSnow * (activeTime === 'night' ? 0.05 : 0.16);
        }
      }

      if (targets.hillMatNear && targets.hillMatFar) {
        if (baseHillNearHex === null) {
          baseHillNearHex = targets.hillMatNear.color.getHex();
          baseHillFarHex = targets.hillMatFar.color.getHex();
        }
        targets.hillMatNear.color.setHex(baseHillNearHex).lerp(tmpColor.set('#E2EBF4'), curSnow * 0.85);
        targets.hillMatFar.color.setHex(baseHillFarHex).lerp(tmpColor.set('#D6E1EC'), curSnow * 0.82);
      }

      if (targets.cloudMat) {
        targets.cloudMat.color.lerp(
          tmpColor.set(wCfg.cloudHex).multiplyScalar(activeTime === 'night' ? 0.24 : (activeTime === 'sunset' ? 0.92 : 1.0)),
          k
        );
      }

      if (targets.foliageMat && targets.foliageMat.emissive) {
        targets.foliageMat.emissive.copy(baseFoliageEmissive).lerp(tmpColor.set('#9DB3C7'), curSnow);
        targets.foliageMat.emissiveIntensity = curSnow * (activeTime === 'night' ? 0.08 : 0.26);
      }

      if (targets.lakeWaterMat) {
        targets.lakeWaterMat.color.lerp(
          tmpColor.set(activeTime === 'night' ? '#1E3447' : wCfg.waterHex),
          k
        );
      }
    }

    // 3. Partikel & Himmelsobjekte am Spieler / an der Editor-Kamera zentrieren
    const follow = typeof getFollowPosition === 'function' ? getFollowPosition() : null;
    const fx = follow ? follow.x : 0;
    const fy = follow ? follow.y : 0;
    const fz = follow ? follow.z : 0;

    // Sterne (funkeln nachts dezent)
    const targetStars = wCfg.fogFar < 260 ? 0 : tCfg.starOpacity;
    curStarOpacity = THREE.MathUtils.lerp(curStarOpacity, targetStars, k);
    stars.visible = curStarOpacity > 0.01;
    if (stars.visible) {
      stars.position.set(fx, Math.max(0, fy * 0.2), fz);
      starMat.opacity = curStarOpacity * (0.85 + 0.15 * Math.sin(elapsed * 2.1));
    }

    // Sonnen- / Mondscheibe auf der Lichtrichtung (Distance 540 < far 780)
    const targetDisc = activeWeather === 'fog' || activeWeather === 'rain' ? 0 : tCfg.discOpacity;
    curDiscOpacity = THREE.MathUtils.lerp(curDiscOpacity, targetDisc, k);
    celDisc.visible = curDiscOpacity > 0.02;
    if (celDisc.visible) {
      const dir = curSunPos.clone().normalize();
      celDisc.position.set(fx + dir.x * 540, Math.max(20, fy + dir.y * 540), fz + dir.z * 540);
      celDisc.lookAt(fx, fy, fz);
      discMat.color.set(tCfg.discHex);
      discMat.opacity = curDiscOpacity;
    }

    // Schneefall
    const targetSnowPts = activeWeather === 'snow' ? 0.92 : 0;
    snowMat.opacity = THREE.MathUtils.lerp(snowMat.opacity, targetSnowPts, k);
    snowPoints.visible = snowMat.opacity > 0.02;
    if (snowPoints.visible) {
      const pos = snowGeo.attributes.position;
      const arr = pos.array;
      const minY = fy - 12;
      const windX = 1.65;
      for (let i = 0; i < SNOW_COUNT; i++) {
        const i3 = i * 3;
        arr[i3 + 1] -= snowSpeeds[i] * safeDt;
        arr[i3] += (windX + Math.sin(elapsed * 0.9 + snowPhases[i]) * 1.1) * safeDt;
        arr[i3 + 2] += Math.cos(elapsed * 0.7 + snowPhases[i]) * 0.75 * safeDt;
        if (arr[i3 + 1] < minY) {
          arr[i3 + 1] += SNOW_H;
        } else if (arr[i3 + 1] > minY + SNOW_H) {
          arr[i3 + 1] -= SNOW_H;
        }
        arr[i3] = wrapCoord(arr[i3], fx, SNOW_SPAN);
        arr[i3 + 2] = wrapCoord(arr[i3 + 2], fz, SNOW_SPAN);
      }
      pos.needsUpdate = true;
    }

    // Regen
    const targetRainOp = activeWeather === 'rain' ? 0.42 : 0;
    rainMat.opacity = THREE.MathUtils.lerp(rainMat.opacity, targetRainOp, k);
    rainLines.visible = rainMat.opacity > 0.02;
    if (rainLines.visible) {
      const pos = rainGeo.attributes.position;
      const arr = pos.array;
      const minY = fy - 8;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const b3 = i * 3;
        rainBase[b3 + 1] -= rainSpeeds[i] * safeDt;
        rainBase[b3] += rainSpeeds[i] * RAIN_SLANT_X * safeDt;
        rainBase[b3 + 2] += rainSpeeds[i] * RAIN_SLANT_Z * safeDt;
        if (rainBase[b3 + 1] < minY) {
          rainBase[b3 + 1] += RAIN_H;
        } else if (rainBase[b3 + 1] > minY + RAIN_H) {
          rainBase[b3 + 1] -= RAIN_H;
        }
        rainBase[b3] = wrapCoord(rainBase[b3], fx, RAIN_SPAN);
        rainBase[b3 + 2] = wrapCoord(rainBase[b3 + 2], fz, RAIN_SPAN);

        const v6 = i * 6;
        const bx = rainBase[b3];
        const by = rainBase[b3 + 1];
        const bz = rainBase[b3 + 2];
        arr[v6] = bx;
        arr[v6 + 1] = by;
        arr[v6 + 2] = bz;
        arr[v6 + 3] = bx - RAIN_STREAK_LEN * RAIN_SLANT_X;
        arr[v6 + 4] = by + RAIN_STREAK_LEN;
        arr[v6 + 5] = bz - RAIN_STREAK_LEN * RAIN_SLANT_Z;
      }
      pos.needsUpdate = true;
    }

    // Nebelschwaden
    mistMat.opacity = THREE.MathUtils.lerp(mistMat.opacity, curFogPuffs * (activeTime === 'night' ? 0.25 : 0.45), k);
    mistPoints.visible = mistMat.opacity > 0.02;
    if (mistPoints.visible) {
      const pos = mistGeo.attributes.position;
      const arr = pos.array;
      for (let i = 0; i < MIST_COUNT; i++) {
        const i3 = i * 3;
        arr[i3] += mistSpeeds[i] * safeDt;
        arr[i3] = wrapCoord(arr[i3], fx, MIST_SPAN);
        arr[i3 + 2] = wrapCoord(arr[i3 + 2], fz, MIST_SPAN);
      }
      pos.needsUpdate = true;
    }
  }

  return {
    group: weatherGroup,
    setWeather,
    setTimeOfDay,
    setPreset,
    getState,
    update
  };
}
