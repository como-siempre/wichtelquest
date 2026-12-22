/**
 * Zentrale Feinjustierung für Gebäude-Kollisionsboxen in Spielzeug-Leutkirch.
 *
 * carPhysics.radius beträgt 1.55 m (unverändert in index.html), die halbe Breite des
 * VW Caddy liegt bei ~0.95 m. Ein Wand-Rücksprung von 0.65 m pro Seite senkt den
 * effektiven Abstand zwischen Fahrzeugmitte und Fassade auf 0.90 m:
 *   - Passierbare Lücken ab ~1.90 m bleiben frei befahrbar (kein unsichtbares Luftpolster!)
 *   - Zu schmale Spalten (< ~1.85 m) und echte Hauswände stoppen weiterhin solide.
 */
export const COLLIDER_WALL_INSET = 0.65;

/**
 * Verkleinert eine bestehende AABB-Kollisionsbox nach innen um `inset` je Seite.
 */
export function insetColliderDimensions(bw, bd, inset = COLLIDER_WALL_INSET, minSize = 0.7) {
  return {
    w: Math.max(minSize, bw - inset * 2),
    d: Math.max(minSize, bd - inset * 2)
  };
}

/**
 * Zerlegt ein (auch gedrehtes) Gebäude-Rechteck in 1..6 enge achsenparallele
 * Innen-Collider ohne diagonale Überhänge in benachbarte Gassen oder Zwischenräume.
 */
export function buildTightRotatedColliders({
  centerX,
  centerZ,
  width,
  depth,
  rotY = 0,
  inset = COLLIDER_WALL_INSET
}) {
  const effW = Math.max(0.8, width - inset * 2);
  const effD = Math.max(0.8, depth - inset * 2);
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));

  // Nahezu achsenparallel (0°, 90°, 180°, 270°) -> exakte Einzelbox
  if (Math.abs(Math.sin(2 * rotY)) < 0.14) {
    const swapped = s > c;
    return [
      {
        cx: centerX,
        cz: centerZ,
        w: swapped ? effD : effW,
        d: swapped ? effW : effD
      }
    ];
  }

  // Diagonal gedreht -> Kette aus überlappenden Innenquadraten entlang der Hauptachse
  const majorAlongX = effW >= effD;
  const rMajor = Math.max(effW, effD) * 0.5;
  const rMinor = Math.min(effW, effD) * 0.5;
  const halfSq = Math.max(0.45, rMinor / (c + s));
  const sqSize = halfSq * 2;
  const span = Math.max(0, rMajor - rMinor);

  // Three.js rotation.y: lokales (x, z) -> Welt (x*cos + z*sin, -x*sin + z*cos)
  const dirX = majorAlongX ? Math.cos(rotY) : Math.sin(rotY);
  const dirZ = majorAlongX ? -Math.sin(rotY) : Math.cos(rotY);

  const count = span < 0.35
    ? 1
    : Math.min(6, Math.max(2, Math.ceil((span * 2) / Math.max(1.0, halfSq * 1.15)) + 1));

  const out = [];
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : -span + (2 * span * i) / (count - 1);
    out.push({
      cx: centerX + dirX * u,
      cz: centerZ + dirZ * u,
      w: sqSize,
      d: sqSize
    });
  }
  return out;
}
