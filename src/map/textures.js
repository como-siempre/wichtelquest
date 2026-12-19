import * as THREE from 'three';

/**
 * Prozedurale HTML5-Canvas-Texturen für „Spielzeug-Leutkirch“ (v1.1).
 * Durchgehend matt, ruhig und im Architekturmodell-Stil gehalten –
 * inklusive spezieller historischer Fassadentexturen für die Leutkircher Wahrzeichen.
 */

/**
 * Dezente Fassaden-Kacheltextur mit stilisierten Fenster-Rechtecken
 * für prozedurale Kulissen-Häuser.
 */
export function createFacadeWindowTexture(wallHex, variant = 0) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, size, size);

  // Feine Putz-Struktur
  ctx.fillStyle = 'rgba(58, 53, 50, 0.025)';
  for (let i = 0; i < 160; i++) {
    const px = (i * 73 + variant * 41) % size;
    const py = (i * 137 + variant * 29) % size;
    ctx.fillRect(px, py, 3, 3);
  }

  // Dezenter Sockelstreifen
  ctx.fillStyle = 'rgba(58, 53, 50, 0.09)';
  ctx.fillRect(0, size - 24, size, 24);

  const cols = variant % 2 === 0 ? 3 : 4;
  const rows = 2;
  const marginX = 24;
  const topY = 26;
  const bottomY = size - 44;
  const cellW = (size - marginX * 2) / cols;
  const cellH = (bottomY - topY) / rows;

  const winW = Math.min(28, cellW * 0.48);
  const winH = Math.min(44, cellH * 0.56);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = marginX + cellW * (c + 0.5);
      const cy = topY + cellH * (r + 0.5);
      const wx = cx - winW / 2;
      const wy = cy - winH / 2;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);

      ctx.fillStyle = variant === 2 ? '#6E7C87' : '#5F6C77';
      ctx.fillRect(wx, wy, winW, winH);

      ctx.fillStyle = 'rgba(244, 241, 234, 0.55)';
      ctx.fillRect(cx - 1, wy, 2, winH);
      ctx.fillRect(wx, cy - 1, winW, 2);

      ctx.fillStyle = 'rgba(58, 53, 50, 0.22)';
      ctx.fillRect(wx - 3, wy + winH + 1, winW + 6, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Straßen-Textur: dunkles Anthrazit (#4A4E54), helle Randsteine & gestrichelte Mittellinie.
 */
export function createRoadTexture({ asphaltHex, curbHex, lineHex }) {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = asphaltHex;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 240; i++) {
    ctx.fillRect((i * 97) % w, (i * 53) % h, 2, 4);
  }

  const curbPx = 14;
  ctx.fillStyle = curbHex;
  ctx.fillRect(0, 0, curbPx, h);
  ctx.fillRect(w - curbPx, 0, curbPx, h);

  ctx.fillStyle = 'rgba(58, 53, 50, 0.22)';
  for (let y = 0; y < h; y += 32) {
    ctx.fillRect(0, y, curbPx, 2);
    ctx.fillRect(w - curbPx, y, curbPx, 2);
  }

  ctx.fillStyle = 'rgba(20, 24, 28, 0.28)';
  ctx.fillRect(curbPx, 0, 2, h);
  ctx.fillRect(w - curbPx - 2, 0, 2, h);

  ctx.fillStyle = lineHex;
  ctx.globalAlpha = 0.82;
  ctx.fillRect(w / 2 - 3, 28, 6, 92);
  ctx.fillRect(w / 2 - 3, 156, 6, 92);
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Sanfte, freundliche Wiesen-Textur.
 */
export function createGrassTexture(baseHex) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = (i * 83) % size;
    const y = (i * 149) % size;
    const r = 8 + (i % 14);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(62, 102, 42, 0.045)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  return tex;
}

/**
 * Dezente Altstadt-Pflaster-Textur (Gänsbühl & Steinkuh-Platz).
 */
export function createPlazaTexture(baseHex, repeatCount = 5) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(58, 53, 50, 0.14)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let y = 0; y < size; y += step) {
    const offset = (y / step) % 2 === 0 ? 0 : step / 2;
    for (let x = -step; x < size + step; x += step) {
      ctx.fillStyle = ((x + y) % 64 === 0) ? 'rgba(255,255,255,0.06)' : 'rgba(58,53,50,0.03)';
      ctx.fillRect(x + offset + 1, y + 1, step - 2, step - 2);
      ctx.strokeRect(x + offset, y, step, step);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatCount, repeatCount);
  return tex;
}

/**
 * 2 – Historisches Rathaus: Barocker Profanbau mit rötlich-terrakottafarbener Fassade,
 * 5 Erdgeschoss-Arkaden, 2 symmetrischen Fensterreihen, Blumenkästen und Reichsstadt-Wappen.
 */
export function createRathausFacadeTexture() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Markanter rötlich-terrakottafarbener Barockputz
  ctx.fillStyle = '#B54B43';
  ctx.fillRect(0, 0, w, h);

  // Dezente helle barocke Gesimsbänder
  ctx.fillStyle = '#EFE9DD';
  ctx.fillRect(0, 0, w, 10);
  ctx.fillRect(0, 92, w, 5);
  ctx.fillRect(0, 174, w, 7);

  // Helle Eck-Lisenen
  ctx.fillStyle = '#ECE5D8';
  ctx.fillRect(0, 0, 14, h);
  ctx.fillRect(w - 14, 0, 14, h);

  // 5 Rundbogen-Arkaden im Erdgeschoss (wie beim echten Leutkircher Rathaus)
  const archCount = 5;
  const archSpan = (w - 56) / archCount;
  for (let i = 0; i < archCount; i++) {
    const cx = 28 + archSpan * (i + 0.5);
    // Helle Bogen-Umrahmung
    ctx.fillStyle = '#EFE9DD';
    ctx.beginPath();
    ctx.arc(cx, 214, 27, Math.PI, 0);
    ctx.lineTo(cx + 27, h);
    ctx.lineTo(cx - 27, h);
    ctx.closePath();
    ctx.fill();

    // Schatten der Arkade
    ctx.fillStyle = '#4B3E3B';
    ctx.beginPath();
    ctx.arc(cx, 215, 22, Math.PI, 0);
    ctx.lineTo(cx + 22, h);
    ctx.lineTo(cx - 22, h);
    ctx.closePath();
    ctx.fill();
  }

  // 2 symmetrische Reihen barocker Fenster (5 Spalten)
  const rowsY = [24, 108];
  for (let r = 0; r < rowsY.length; r++) {
    const y = rowsY[r];
    for (let c = 0; c < 5; c++) {
      const cx = 28 + archSpan * (c + 0.5);
      const wx = cx - 18;
      // Weiße Barock-Faschierungen & Verdachung
      ctx.fillStyle = '#F6F1E7';
      ctx.fillRect(wx - 4, y - 5, 44, 58);
      ctx.fillRect(wx - 7, y - 8, 50, 5);

      // Fensterfläche
      ctx.fillStyle = '#44525E';
      ctx.fillRect(wx, y, 36, 48);

      // Sprossenkreuz
      ctx.fillStyle = '#F6F1E7';
      ctx.fillRect(cx - 1.5, y, 3, 48);
      ctx.fillRect(wx, y + 22, 36, 3);

      // Grüne Blumenkästen im 1. OG (charmantes Detail aus Foto 2)
      if (r === 1) {
        ctx.fillStyle = '#5B8C45';
        ctx.fillRect(wx - 3, y + 46, 42, 8);
        ctx.fillStyle = '#DC2626';
        for (let f = 0; f < 4; f++) {
          ctx.fillRect(wx + 2 + f * 9, y + 44, 4, 4);
        }
      }
    }
  }

  // Kleines Wappen-Detail (Kirche & Doppeladler der Freien Reichsstadt) mittig
  const wCx = w / 2;
  const wCy = 95;
  ctx.fillStyle = '#F5E6B8';
  ctx.beginPath();
  ctx.moveTo(wCx - 16, wCy - 14);
  ctx.lineTo(wCx + 16, wCy - 14);
  ctx.lineTo(wCx + 14, wCy + 4);
  ctx.lineTo(wCx, wCy + 16);
  ctx.lineTo(wCx - 14, wCy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#292524';
  ctx.fillRect(wCx - 5, wCy - 7, 10, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 3 – Bockgebäude: Spätgotische helle Putzfassade mit grüngrauen Fensterläden.
 */
export function createBockgebaeudeTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#F1EEE7';
  ctx.fillRect(0, 0, size, size);

  // Sockel
  ctx.fillStyle = '#D6D0C4';
  ctx.fillRect(0, size - 26, size, 26);

  // 3 Geschosse mit spätgotischen Fenstern + Fensterläden
  const rows = [26, 98, 172];
  const cols = [42, 104, 166, 220];
  rows.forEach((y, rIdx) => {
    cols.forEach((cx, cIdx) => {
      // Unten links ein kleines Rundbogenportal
      if (rIdx === 2 && cIdx === 1) {
        ctx.fillStyle = '#6B584B';
        ctx.beginPath();
        ctx.arc(cx, y + 24, 16, Math.PI, 0);
        ctx.lineTo(cx + 16, size);
        ctx.lineTo(cx - 16, size);
        ctx.closePath();
        ctx.fill();
        return;
      }
      const wx = cx - 12;
      // Dezente Fensterläden
      ctx.fillStyle = '#8FA095';
      ctx.fillRect(wx - 9, y, 8, 36);
      ctx.fillRect(wx + 25, y, 8, 36);
      // Fenster
      ctx.fillStyle = '#4B5964';
      ctx.fillRect(wx, y, 24, 36);
      ctx.fillStyle = '#F8F6F0';
      ctx.fillRect(cx - 1, y, 2, 36);
      ctx.fillRect(wx, y + 17, 24, 2);
    });
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 7 – Kornhaus: Repräsentative Fassade in hellem Ocker/Beige mit Bogentoren & Fensterläden.
 */
export function createKornhausFacadeTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Warmes helles Ocker / Beige
  ctx.fillStyle = '#DEC99D';
  ctx.fillRect(0, 0, size, size);

  // Heller Natursteinsockel
  ctx.fillStyle = '#CFC5B1';
  ctx.fillRect(0, size - 48, size, 48);

  // 2 historische Rundbogentore im Erdgeschoss
  [78, 178].forEach((cx) => {
    ctx.fillStyle = '#756658';
    ctx.beginPath();
    ctx.arc(cx, size - 24, 20, Math.PI, 0);
    ctx.lineTo(cx + 20, size);
    ctx.lineTo(cx - 20, size);
    ctx.closePath();
    ctx.fill();
  });

  // 2 Reihen markante Kornhaus-Fenster mit dunklen Holzläden
  const rows = [34, 118];
  const cols = [44, 128, 212];
  rows.forEach((y) => {
    cols.forEach((cx) => {
      const wx = cx - 15;
      ctx.fillStyle = '#6E5B4B';
      ctx.fillRect(wx - 11, y, 10, 46);
      ctx.fillRect(wx + 31, y, 10, 46);

      ctx.fillStyle = '#F5EFE2';
      ctx.fillRect(wx - 2, y - 2, 34, 50);
      ctx.fillStyle = '#4B5761';
      ctx.fillRect(wx, y, 30, 46);
      ctx.fillStyle = '#F5EFE2';
      ctx.fillRect(cx - 1, y, 2, 46);
      ctx.fillRect(wx, y + 22, 30, 2);
    });
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 8 – Gotisches Haus: Dunkles historisches Fachwerk- & Holz-Obergeschoss
 * (orientiert am echten Foto 8: dunkle Holzschalung + markante Fachwerkbalken & Sprossenfenster).
 */
export function createGotischesFachwerkTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Warmes dunkles Altholz / Fachwerk-Obergeschoss
  ctx.fillStyle = '#644634';
  ctx.fillRect(0, 0, size, size);

  // Feine Holzbretter-Struktur
  ctx.fillStyle = 'rgba(30, 18, 12, 0.18)';
  for (let x = 0; x < size; x += 12) {
    ctx.fillRect(x, 0, 2, size);
  }

  // Markante dunkle Fachwerk-Ständer, Riegel & Streben
  ctx.strokeStyle = '#3C271C';
  ctx.lineWidth = 10;
  // Waagerechte Riegel
  [12, 128, 244].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  });
  // Senkrechte Ständer
  [12, 88, 168, 244].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  });
  // Diagonale Fachwerk-Streben
  ctx.lineWidth = 7;
  [
    [12, 128, 52, 12],
    [244, 128, 204, 12],
    [12, 244, 52, 128],
    [244, 244, 204, 128]
  ].forEach(([x1, y1, x2, y2]) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  });

  // Charakteristische helle Sprossenfenster-Bänder
  const winRows = [46, 162];
  winRows.forEach((y) => {
    [48, 128, 208].forEach((cx) => {
      const wx = cx - 18;
      ctx.fillStyle = '#EFE9DD';
      ctx.fillRect(wx - 3, y - 3, 42, 42);
      ctx.fillStyle = '#3B4854';
      ctx.fillRect(wx, y, 36, 36);
      ctx.fillStyle = '#EFE9DD';
      ctx.fillRect(cx - 1.5, y, 3, 36);
      ctx.fillRect(wx, y + 17, 36, 2);
    });
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Autokino-Standbild (wird durch THREE.VideoTexture ersetzt, sobald ein Film läuft).
 */
export function createAutokinoStandbyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#1E293B');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 228);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 36px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AUTOKINO LEUTKIRCH', 256, 112);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText('Bereit für THREE.VideoTexture', 256, 154);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
