// Hand-written GLSL (WebGL2 / GLSL ES 3.0 via three.js ShaderMaterial, glslVersion: GLSL3).
// All lighting is computed in linear space into a half-float target; the
// final composite pass applies exposure, ACES tone mapping, bloom and grain.

export const common = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y); }
// Fractal noise whose octave amplitudes fall as k^(-11/6) — the passive-scalar
// spectrum used by the sand/dust module (here only as an illustrative field).
float fbmK(vec2 p){ float a = 0.5, s = 0.0, n = 0.0; for(int i=0;i<5;i++){ s += a*vnoise(p); n += a; p = p*2.03 + 17.1; a *= 0.3150; } return s/n; }
vec3 srgbToLinear(vec3 c){ return pow(c, vec3(2.2)); }
`;

// ---------------------------------------------------------------- Earth
export const earthVert = /* glsl */ `
out vec3 vNormalW; out vec3 vPosW; out vec2 vUv;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosW = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const earthFrag = /* glsl */ `
precision highp float;
uniform sampler2D uDay; uniform sampler2D uNight; uniform sampler2D uClouds;
uniform vec3 uSun; uniform vec3 uCam; uniform float uCloudShift; uniform float uLights;
in vec3 vNormalW; in vec3 vPosW; in vec2 vUv;
out vec4 fragColor;
${common}
void main(){
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uSun);
  vec3 V = normalize(uCam - vPosW);
  float NdL = dot(N, L);
  vec3 albedo = srgbToLinear(texture(uDay, vUv).rgb);
  vec2 nightS = texture(uNight, vUv).rg;   // r: city lights, g: water mask
  float water = nightS.g;
  // cloud shadow: sample the cloud layer displaced toward the sun
  vec3 east = normalize(cross(vec3(0.0,1.0,0.0), N) + 1e-5);
  vec3 north = cross(N, east);
  vec2 sh = vec2(dot(L, east), dot(L, north)) * 0.0025;
  float cs = texture(uClouds, vUv + vec2(uCloudShift, 0.0) + sh).r;
  float dayMask = smoothstep(-0.08, 0.25, NdL);
  vec3 col = albedo * (1.0 - 0.55*cs) * max(NdL, 0.0) * 3.2;
  // ocean: darker, glossy, with Fresnel and a soft sun glint
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 140.0) * 6.0 + pow(max(dot(N, H), 0.0), 18.0) * 0.18;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  col += water * (spec * vec3(1.0, 0.86, 0.66) * (1.0 - cs) * step(0.0, NdL) + fres * vec3(0.05, 0.11, 0.22) * dayMask);
  // twilight band gets a warm tint
  float twi = exp(-pow((NdL - 0.02) / 0.09, 2.0));
  col += albedo * twi * vec3(0.6, 0.25, 0.08) * 0.35;
  // city lights on the night side, dimmed under clouds
  float night = smoothstep(0.06, -0.18, NdL);
  float lights = nightS.r;
  col += vec3(1.0, 0.72, 0.42) * pow(lights, 1.6) * night * (1.0 - 0.7*cs) * 2.4 * uLights;
  fragColor = vec4(col, 1.0);
}`;

export const cloudFrag = /* glsl */ `
precision highp float;
uniform sampler2D uClouds; uniform vec3 uSun; uniform vec3 uCam; uniform float uCloudShift;
in vec3 vNormalW; in vec3 vPosW; in vec2 vUv;
out vec4 fragColor;
void main(){
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uSun);
  float c = texture(uClouds, vUv + vec2(uCloudShift, 0.0)).r;
  c = smoothstep(0.08, 0.95, c);
  float NdL = dot(N, L);
  float lit = smoothstep(-0.12, 0.35, NdL);
  vec3 sunset = mix(vec3(1.0, 0.55, 0.3), vec3(1.0), smoothstep(0.0, 0.3, NdL));
  vec3 col = sunset * lit * 2.6 + vec3(0.012, 0.016, 0.03);
  float a = c * 0.92;
  fragColor = vec4(col * a, a);
}`;

// Single-scattering atmosphere, ray-marched (Rayleigh + Mie, exponential density).
// Units: Earth radius = 1. Scale heights exaggerated ~2.5x for legibility; the
// scattering coefficients are rescaled so the optical depth stays plausible.
export const atmoVert = /* glsl */ `
out vec3 vPosW;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vPosW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;

export const atmoFrag = /* glsl */ `
precision highp float;
uniform vec3 uSun; uniform vec3 uCam; uniform float uRa; uniform int uSteps; uniform float uIntensity;
in vec3 vPosW;
out vec4 fragColor;
const float Rp = 1.0;
const float HR = 0.0032; const float HM = 0.0011;
const vec3 bR = vec3(14.5, 33.8, 82.6);
const float bM = 42.0; const float g = 0.76;
// Chapman-function approximation of the optical depth toward the sun (Schuler 2012):
// avoids banding from coarsely sampled light rays near the terminator.
float chapman(float X, float h, float cosZ){
  float c = sqrt(X + h);
  if (cosZ >= 0.0) return c / (c * cosZ + 1.0) * exp(-h);
  float x0 = sqrt(1.0 - cosZ * cosZ) * (X + h);
  float c0 = sqrt(x0);
  return 2.0 * c0 * exp(X - x0) - c / (1.0 - c * cosZ) * exp(-h);
}
vec2 sph(vec3 o, vec3 d, float r){ float b = dot(o,d); float c = dot(o,o) - r*r; float h = b*b - c; if(h < 0.0) return vec2(1e9,-1e9); h = sqrt(h); return vec2(-b-h, -b+h); }
void main(){
  vec3 ro = uCam; vec3 rd = normalize(vPosW - uCam);
  vec2 ta = sph(ro, rd, uRa);
  if (ta.x > ta.y) discard;
  vec2 tp = sph(ro, rd, Rp);
  float t0 = max(ta.x, 0.0);
  float t1 = ta.y;
  bool hitPlanet = tp.x > 0.0 && tp.x < tp.y;
  if (hitPlanet) t1 = min(t1, tp.x);
  float seg = (t1 - t0) / float(uSteps);
  vec3 L = normalize(uSun);
  float mu = dot(rd, L);
  float pR = 3.0/(16.0*3.14159265) * (1.0 + mu*mu);
  float pM = 3.0/(8.0*3.14159265) * ((1.0-g*g)*(1.0+mu*mu)) / ((2.0+g*g)*pow(1.0+g*g-2.0*g*mu, 1.5));
  vec3 sumR = vec3(0); vec3 sumM = vec3(0);
  float odR = 0.0, odM = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= uSteps) break;
    vec3 p = ro + rd * (t0 + seg * (float(i) + 0.5));
    float h = length(p) - Rp;
    float dR = exp(-h/HR) * seg; float dM = exp(-h/HM) * seg;
    odR += dR; odM += dM;
    // light ray toward the sun
    vec2 tpl = sph(p, L, Rp);
    if (tpl.x > 0.0 && tpl.x < tpl.y) continue; // in planet shadow
    float r = length(p); float cz = dot(p / r, L);
    float lR = HR * chapman(Rp/HR, h/HR, cz);
    float lM = HM * chapman(Rp/HM, h/HM, cz);
    vec3 tau = bR * (odR + lR) + bM * 1.1 * (odM + lM);
    vec3 att = exp(-tau);
    sumR += dR * att; sumM += dM * att;
  }
  vec3 col = (sumR * bR * pR + sumM * bM * pM) * 22.0 * uIntensity;
  vec3 trans = exp(-(bR * odR + bM * 1.1 * odM));
  float T = hitPlanet ? dot(trans, vec3(0.3333)) : 1.0;
  fragColor = vec4(col, T);
}`;

// ---------------------------------------------------------------- Stars
export const starVert = /* glsl */ `
in float aMag; in vec3 aColor;
uniform float uPix; uniform float uTwinkle; uniform float uTime;
out vec3 vColor; out float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float b = pow(10.0, -0.4 * (aMag - 1.0));          // relative flux
  float tw = 1.0 + uTwinkle * 0.18 * sin(uTime * (2.0 + fract(position.x*91.7)*4.0) + position.y*31.0);
  gl_PointSize = clamp(1.4 + 2.6 * sqrt(b), 1.2, 7.5) * uPix;
  vA = clamp(0.25 + 0.75 * sqrt(b), 0.18, 1.0) * tw;
  vColor = aColor;
}`;
export const starFrag = /* glsl */ `
precision highp float;
in vec3 vColor; in float vA; uniform float uFade;
out vec4 fragColor;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); a *= a; fragColor = vec4(vColor * a * vA * 1.6 * uFade, 1.0); }`;

// ---------------------------------------------------------------- Photo layers
// Each vertex is re-projected along its camera ray to a metric depth derived
// from monocular disparity: Z = 1 / (d (1/Zn - 1/Zf) + 1/Zf).
export const photoVert = /* glsl */ `
uniform sampler2D uDepth; uniform sampler2D uDepthS; uniform float uAmount; uniform float uZn; uniform float uZf; uniform float uZflat;
uniform vec2 uTan; uniform int uChannel;
out vec2 vUv; out float vZ; out float vTear;
float toZ(float d){ return 1.0 / (d * (1.0/uZn - 1.0/uZf) + 1.0/uZf); }
float depthAt(vec2 uv){
  if (uChannel == 3) return texture(uDepthS, uv).r;
  vec3 dd = texture(uDepth, uv).rgb;
  return uChannel == 0 ? dd.r : (uChannel == 1 ? dd.g : dd.b);
}
void main(){
  vUv = uv;
  float Zt = toZ(depthAt(uv));
  if (uChannel == 3) Zt *= 1.04;
  // discontinuity measure: relative depth jump to the neighbours (background layer only)
  vTear = 0.0;
  if (uChannel == 0) {
    vec2 e = vec2(1.6/472.0, 1.6/1013.0);
    float a = toZ(depthAt(uv + vec2(e.x, 0.0))), b = toZ(depthAt(uv - vec2(e.x, 0.0)));
    float c = toZ(depthAt(uv + vec2(0.0, e.y))), d = toZ(depthAt(uv - vec2(0.0, e.y)));
    float mx = max(max(abs(a - Zt), abs(b - Zt)), max(abs(c - Zt), abs(d - Zt)));
    vTear = mx / Zt;
  }
  float Z = mix(uZflat, Zt, uAmount);
  vZ = Z;
  vec3 p = vec3((uv.x - 0.5) * 2.0 * uTan.x * Z, (uv.y - 0.5) * 2.0 * uTan.y * Z, -Z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

export const photoFrag = /* glsl */ `
precision highp float;
uniform sampler2D uColor; uniform sampler2D uMask; uniform int uChannel;
uniform float uTime; uniform int uMode; uniform float uStrength; uniform float uScan; uniform float uDepthView;
uniform float uExposure; uniform float uEdgeFade; uniform float uFlat; uniform float uAmount; uniform vec4 uBand;
in vec2 vUv; in float vZ; in float vTear;
out vec4 fragColor;
${common}
vec3 inferno(float t){ t = clamp(t,0.0,1.0);
  vec3 c0 = vec3(0.0002,0.0016,-0.0194), c1 = vec3(0.1065,0.5639,3.9327), c2 = vec3(11.6025,-3.9729,-15.9424), c3 = vec3(-41.7040,17.4364,44.3541), c4 = vec3(77.1629,-33.4023,-81.8073), c5 = vec3(-71.3194,32.6261,73.2095), c6 = vec3(25.1311,-12.2425,-23.0703);
  return clamp(c0+t*(c1+t*(c2+t*(c3+t*(c4+t*(c5+t*c6))))), 0.0, 1.0); }
vec3 samp(vec2 uv, float lod){ return srgbToLinear(textureLod(uColor, uv, lod).rgb); }
void main(){
  float alpha = 1.0;
  if (uChannel == 0 && vTear * uAmount > 0.18) discard;
  if (uChannel == 1) alpha = texture(uMask, vUv).g;
  if (uChannel == 2) alpha = texture(uMask, vUv).r;
  if (alpha < 0.02) discard;
  vec2 uv = vUv;
  float Z = vZ;
  float s = uStrength;
  vec3 col;
  if (uMode == 2) {
    // heat shimmer: tilt grows with optical path length; blur grows too
    float path = clamp(log(Z) / log(60.0), 0.0, 1.0);
    vec2 w = vec2(fbmK(uv*vec2(9.0,22.0) + vec2(0.0, uTime*1.7)), fbmK(uv*vec2(9.0,22.0) + vec2(5.2, uTime*1.3))) - 0.5;
    uv += w * s * 0.018 * path;
    col = samp(uv, s * path * 2.2);
  } else if (uMode == 4) {
    // translational ego-motion blur: image-space displacement ~ 1/Z
    vec2 dir = vec2(1.0, 0.12) * s * 0.035 * clamp(2.6 / Z, 0.05, 1.4);
    col = vec3(0.0);
    for (int i = 0; i < 13; i++) { float f = float(i)/12.0 - 0.5; col += samp(uv + dir*f, 0.0); }
    col /= 13.0;
  } else if (uMode == 1) {
    // Beer–Lambert extinction with a fractal density field; forward-scatter blur ~ tau^0.6
    float rho = 0.45 + 1.1 * fbmK(uv*vec2(3.0,6.0) + vec2(uTime*0.05, -uTime*0.02));
    float tau = s * 0.16 * rho * Z;
    float t = exp(-tau);
    vec3 J = samp(uv, 2.6 * pow(tau, 0.6));
    vec3 A = srgbToLinear(vec3(0.80, 0.63, 0.44)) * 1.05;
    col = J * t + A * (1.0 - t) + 0.12 * J * (1.0 - t);
  } else if (uMode == 3) {
    col = samp(uv, s * 0.6);
    float t = exp(-s * 0.025 * Z);
    col = col * mix(1.0, 0.82, s * smoothstep(0.55, 0.0, vUv.y)) ; // wet ground darkens
    col = col * t + srgbToLinear(vec3(0.62, 0.66, 0.70)) * (1.0 - t);
    // streak layers at fixed depths: only drawn in front of the surface
    vec2 sc = gl_FragCoord.xy / 900.0;
    float streak = 0.0;
    for (int k = 0; k < 3; k++) {
      float lz = k == 0 ? 1.6 : (k == 1 ? 4.0 : 11.0);
      if (Z > lz) {
        float sz = k == 0 ? 1.0 : (k == 1 ? 1.8 : 3.2);
        vec2 q = sc * vec2(70.0, 9.0) * sz + vec2(0.0, uTime * (k == 0 ? 3.4 : (k == 1 ? 2.6 : 1.9)));
        q.x += q.y * 0.08;
        vec2 id = floor(q); vec2 f = fract(q);
        float rnd = hash12(id + float(k)*13.0);
        float line = smoothstep(0.08, 0.0, abs(f.x - 0.5)) * smoothstep(0.0, 0.35, f.y) * smoothstep(0.75, 0.45, f.y);
        streak += line * step(0.9 - 0.25*s, rnd) * (k == 0 ? 0.55 : (k == 1 ? 0.35 : 0.22));
      }
    }
    col += vec3(0.75, 0.8, 0.88) * streak * s;
  } else {
    col = samp(uv, 0.0);
  }
  // depth visualisation and scanning iso-depth line
  float zn = clamp((log(Z) - log(2.0)) / (log(60.0) - log(2.0)), 0.0, 1.0);
  if (uDepthView > 0.001) col = mix(col, srgbToLinear(inferno(1.0 - zn)), uDepthView);
  col = max(col, vec3(0.0));
  if (uScan > 0.0) {
    float sz = mix(log(2.0), log(62.0), uScan);
    float dz = abs(log(Z) - sz);
    float line = exp(-dz*dz / 0.0009);
    col += vec3(0.45, 0.85, 1.4) * line * 1.6;
    col *= mix(1.0, 0.55, smoothstep(0.0, 0.15, log(Z) - sz) * 0.6 * step(0.001, uScan));
  }
  // soft fade at the frame borders so the photograph floats in space
  vec2 ef = smoothstep(vec2(0.0), vec2(uEdgeFade, uEdgeFade*0.47), vUv) * smoothstep(vec2(0.0), vec2(uEdgeFade, uEdgeFade*0.47), 1.0 - vUv);
  alpha *= ef.x * ef.y;
  // portrait band window (buffer pixels, y up): soft fade at its top and bottom edges
  if (uBand.w > 0.5) { float fy = gl_FragCoord.y; alpha *= smoothstep(uBand.y, uBand.y + uBand.z, fy) * (1.0 - smoothstep(uBand.x - uBand.z, uBand.x, fy)); }
  fragColor = vec4(col * uExposure * alpha, alpha);
}`;

// ---------------------------------------------------------------- Post
export const quadVert = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const brightFrag = /* glsl */ `
precision highp float; uniform sampler2D uSrc; uniform float uThreshold; in vec2 vUv; out vec4 fragColor;
void main(){ vec3 c = texture(uSrc, vUv).rgb; float l = max(max(c.r,c.g),c.b); fragColor = vec4(c * smoothstep(uThreshold, uThreshold*2.5, l), 1.0); }`;

export const blurFrag = /* glsl */ `
precision highp float; uniform sampler2D uSrc; uniform vec2 uDir; in vec2 vUv; out vec4 fragColor;
void main(){
  vec3 c = texture(uSrc, vUv).rgb * 0.2270270270;
  c += texture(uSrc, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture(uSrc, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture(uSrc, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture(uSrc, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  fragColor = vec4(c, 1.0);
}`;

export const compositeFrag = /* glsl */ `
precision highp float;
uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uBloom;
uniform float uMixB; uniform float uFlash; uniform float uExposure; uniform float uBloomK; uniform float uTime; uniform float uDim; uniform vec2 uRes; uniform float uGrain;
in vec2 vUv; out vec4 fragColor;
${common}
vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
void main(){
  vec3 a = texture(uA, vUv).rgb;
  vec3 b = texture(uB, vUv).rgb;
  vec3 c = mix(a, b, uMixB);
  c += texture(uBloom, vUv).rgb * uBloomK;
  c *= uExposure;
  // descent through cloud: luminous, slightly blue-white
  c = mix(c, vec3(1.25, 1.32, 1.45), uFlash);
  c = aces(c);
  c = pow(c, vec3(1.0/2.2));
  // vignette + grain
  vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
  c *= mix(1.0, 0.72, smoothstep(0.35, 1.05, length(q)));
  c += (hash12(vUv * uRes + fract(uTime) * 91.0) - 0.5) * uGrain;
  c *= 1.0 - uDim;
  fragColor = vec4(c, 1.0);
}`;
