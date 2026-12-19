import * as THREE from 'three';

/**
 * Prozedurale HTML5-Canvas-Texturen für „Spielzeug-Leutkirch“.
 * Bewusst matt, ruhig und im Architekturmodell-Stil gehalten.
 */

/**
 * Erzeugt eine dezente Fassaden-Kacheltextur mit stilisierten Fenster-Rechtecken
 * auf einem bestimmten Putzton.
 */
export function createFacadeWindowTexture(wallHex, variant = 0) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Warmer Putz-Grundton
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, size, size);

  // Sehr feine Putz-Körnung (Architekturkarton-Feeling)
  ctx.fillStyle = 'rgba(58, 53, 50, 0.025)';
  for (let i = 0; i < 160; i++) {
    const px = ((i * 73 + variant * 41) % size);
    const py = ((i * 137 + variant * 29) % size);
    ctx.fillRect(px, py, 3, 3);
  }

  // Dezenter Sockelstreifen unten
  ctx.fillStyle = 'rgba(58, 53, 50, 0.09)';
  ctx.fillRect(0, size - 24, size, 24);

  // Fenster-Raster (je nach Variante 3x2 oder 4x2)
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

      // Sanfter Fensterrahmen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);

      // Fensterfläche (ruhiges, gedämpftes Blaugrau)
      ctx.fillStyle = variant === 2 ? '#6E7C87' : '#5F6C77';
      ctx.fillRect(wx, wy, winW, winH);

      // Dezentes Sprossenkreuz
      ctx.fillStyle = 'rgba(244, 241, 234, 0.55)';
      ctx.fillRect(cx - 1, wy, 2, winH);
      ctx.fillRect(wx, cy - 1, winW, 2);

      // Kleine Fensterbank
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
 * Prozedurale Straßen-Textur: dunkles Anthrazit (#4A4E54),
 * helle Randsteine/Bordsteine und gestrichelte Mittellinie.
 */
export function createRoadTexture({ asphaltHex, curbHex, lineHex }) {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Anthrazit-Asphalt
  ctx.fillStyle = asphaltHex;
  ctx.fillRect(0, 0, w, h);

  // Dezente matte Asphalt-Struktur
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 240; i++) {
    const x = (i * 97) % w;
    const y = (i * 53) % h;
    ctx.fillRect(x, y, 2, 4);
  }

  // Helle Bordsteine / Randsteine links & rechts
  const curbPx = 14;
  ctx.fillStyle = curbHex;
  ctx.fillRect(0, 0, curbPx, h);
  ctx.fillRect(w - curbPx, 0, curbPx, h);

  // Feine Fugen in den Bordsteinen
  ctx.fillStyle = 'rgba(58, 53, 50, 0.22)';
  for (let y = 0; y < h; y += 32) {
    ctx.fillRect(0, y, curbPx, 2);
    ctx.fillRect(w - curbPx, y, curbPx, 2);
  }

  // Feine dunkle Kante zwischen Bordstein und Asphalt
  ctx.fillStyle = 'rgba(20, 24, 28, 0.28)';
  ctx.fillRect(curbPx, 0, 2, h);
  ctx.fillRect(w - curbPx - 2, 0, 2, h);

  // Gestrichelte Mittellinie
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
 * Sanfte, freundliche Wiesen-Textur (kein hartes Gitter, nur minimale organische Variation).
 */
export function createGrassTexture(baseHex) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Zarte, spielerische Rasen-Flecken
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
  tex.repeat.set(28, 28);
  return tex;
}

/**
 * Dezente Pflaster-Textur für Plätze (Steinkuh-Platz, Rathaus-Vorplatz).
 */
export function createPlazaTexture(baseHex) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(58, 53, 50, 0.12)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let y = 0; y < size; y += step) {
    const offset = (y / step) % 2 === 0 ? 0 : step / 2;
    for (let x = -step; x < size + step; x += step) {
      ctx.strokeRect(x + offset, y, step, step);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

/**
 * Rathaus-Fassadentextur mit warmem Rotputz und markanten weißen Fensterrahmen.
 */
export function createRathausFacadeTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#B84B3E';
  ctx.fillRect(0, 0, size, size);

  // Helles Steinsockel-Band
  ctx.fillStyle = '#E6DFD3';
  ctx.fillRect(0, size - 40, size, 40);

  // Rundbögen im Erdgeschoss
  ctx.fillStyle = '#5D4E47';
  for (let i = 0; i < 3; i++) {
    const cx = 46 + i * 82;
    ctx.beginPath();
    ctx.arc(cx, size - 22, 16, Math.PI, 0);
    ctx.lineTo(cx + 16, size);
    ctx.lineTo(cx - 16, size);
    ctx.closePath();
    ctx.fill();
  }

  // 2 Reihen markante Rathaus-Fenster
  for (let row = 0; row < 2; row++) {
    const y = 34 + row * 78;
    for (let col = 0; col < 4; col++) {
      const x = 22 + col * 58;
      ctx.fillStyle = '#F7F3EA';
      ctx.fillRect(x - 3, y - 3, 30, 44);
      ctx.fillStyle = '#4A5763';
      ctx.fillRect(x, y, 24, 38);
      ctx.fillStyle = '#F7F3EA';
      ctx.fillRect(x + 11, y, 2, 38);
      ctx.fillRect(x, y + 18, 24, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Vorbereitung für das Autokino: Retro-Standbild auf der Leinwand,
 * solange noch keine THREE.VideoTexture zugewiesen wurde.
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
