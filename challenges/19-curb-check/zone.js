// Is a point inside Communauto's Toronto FLEX Zone? The boundary often runs down the
// middle of a street, so anything right beside it is "edge": only the driver can say.
const M_LAT = 111320;
const EDGE = 25; // metres

export function zoneAt([lon, lat], polygons) {
  const mLon = M_LAT * Math.cos((lat * Math.PI) / 180);
  let inside = false, nearest = Infinity;
  for (const rings of polygons) for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const ax = (ring[j][0] - lon) * mLon, ay = (ring[j][1] - lat) * M_LAT;
      const bx = (ring[i][0] - lon) * mLon, by = (ring[i][1] - lat) * M_LAT;
      if ((ay > 0) !== (by > 0) && 0 < ((bx - ax) * -ay) / (by - ay) + ax) inside = !inside; // holes flip it back
      const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      nearest = Math.min(nearest, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return nearest < EDGE ? 'edge' : inside ? 'in' : 'out';
}

// Everything outside the zone, for greying out the map.
export const outside = (polygons) => ({
  type: 'Feature', properties: {},
  geometry: {
    type: 'MultiPolygon',
    coordinates: [
      [[[-82, 42], [-77, 42], [-77, 46], [-82, 46], [-82, 42]], ...polygons.map((rings) => rings[0])],
      ...polygons.flatMap((rings) => rings.slice(1).map((hole) => [hole])),
    ],
  },
});
