// Low-precision solar position and sidereal time (Astronomical Almanac / NOAA
// approximations, ~0.01° — ample for lighting a globe).
const D2R = Math.PI / 180;

export function julian(date: Date) { return date.getTime() / 86400000 + 2440587.5; }

export function sunAndSidereal(date: Date) {
  const n = julian(date) - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * D2R;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  const eps = (23.439 - 0.0000004 * n) * D2R;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / D2R;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)) / D2R;
  const gmst = ((280.46061837 + 360.98564736629 * n) % 360 + 360) % 360;
  let lon = ((ra - gmst) % 360 + 540) % 360 - 180;
  return { decl: dec, subsolarLon: lon, gmst };
}

/** Earth-fixed unit vector (Y = north pole, +X = lon 0, -Z = lon +90°E). */
export function dirLatLon(lat: number, lon: number, out: { x: number; y: number; z: number }) {
  const la = lat * D2R, lo = lon * D2R;
  out.x = Math.cos(la) * Math.cos(lo);
  out.y = Math.sin(la);
  out.z = -Math.cos(la) * Math.sin(lo);
  return out;
}

/** B–V colour index -> approximate linear RGB of a blackbody (Ballesteros 2012 + Planck fit). */
export function bvToRgb(bv: number): [number, number, number] {
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  // Tanner Helland's blackbody approximation (sRGB), then to linear
  const t = T / 100;
  let r: number, g: number, b: number;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  const c = (v: number) => Math.pow(Math.min(255, Math.max(0, v)) / 255, 2.2);
  return [c(r), c(g), c(b)];
}
