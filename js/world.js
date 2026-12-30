// Procedural old-city roofscape. Everything here is real geometry: no photo backdrops.
import * as THREE from 'three';
import { HAND } from './hand.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const FL = 3.15;                                   // floor height, metres
export const SPOTS = [{ x: 0, z: 0, f: 4, w: 9.4, d: 8.2 }, { x: -37, z: 15, f: 5, w: 9, d: 8 }, { x: 33, z: -20, f: 4, w: 8.6, d: 9 }];
export const shared = { uHazeT: { value: null }, uFog: { value: .0016 }, uTime: { value: 0 }, uSunV: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uNight: { value: 0 }, uWind: { value: new THREE.Vector4(0, -7, .4, 0) } };   // uWind = (wx, wz, gust, metres travelled)

/** The same travelling gust field the kites feel, so trees, cloth and water move with the gust you fly in. */
const WIND = `uniform vec4 uWind;
vec2 wdir(){ return normalize(uWind.xy+vec2(1e-4,0.)); }
float gustAt(vec3 p){ vec2 d=wdir(); float s=dot(p.xz,d)-uWind.w, c=-p.x*d.y+p.z*d.x; return clamp(.5+.34*sin(s*.052+1.3*sin(c*.023+1.1))+.26*sin(s*.021+c*.017+2.),0.,1.); }
float blow(vec3 p){ return length(uWind.xy)/8.*(.35+gustAt(p)); }
`;
// cloth hanging L metres below its line: swings up downwind, then ripples
const STREAM = `{ float k=blow(wp), a=min(1.38,k*k*1.05+k*.22), t=uTime*(5.+4.*k)+wp.x*1.7+wp.z*1.3; a+=.10*sin(t*.43)*k; vec2 d=wdir(); vec3 n=vec3(d.x*cos(a),sin(a),d.y*cos(a)); wOff=vec3(d.x*sin(a)*L,L*(1.-cos(a)),d.y*sin(a)*L)+(n*sin(t-L*6.)*.075+vec3(-d.y,0.,d.x)*cos(t*.8-L*4.)*.05)*L*min(k,1.3); }`;

export function rng(s) { s = (s * 2654435761) >>> 0 || 1; const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; f(); f(); f.r = (a, b) => a + (b - a) * f(); f.p = a => a[Math.floor(f() * a.length)]; return f; }

const lampAt = s => [s.x + s.w / 2 - 3.35, s.f * FL + 2.35, s.z + s.d / 2 - 3.35];
// After dark: a warm bulb on each playable terrace and the glow of the lanes below, without real lights to pay for.
const NIGHT = `if(uNight>.5){ vec3 wp=cameraPosition+vVP*mat3(viewMatrix), wn=normal*mat3(viewMatrix); vec3 li=vec3(1.,.5,.2)*exp(-max(wp.y-1.,0.)/5.5)*(.10+.22*max(0.,.4-wn.y*.6))*smoothstep(400.,40.,length(vVP));
  ${SPOTS.map(s => `{ vec3 l=vec3(${lampAt(s).map(v => v.toFixed(2)).join(',')})-wp; float d2=dot(l,l); li+=vec3(1.,.70,.42)*2.5*max(0.,dot(wn,l*inversesqrt(d2))*.8+.2)/(1.2+d2)*smoothstep(260.,60.,d2); }`).join('')} outgoingLight+=diffuseColor.rgb*li; }\n`;
/** Aerial perspective: distant surfaces fade into the real baked sky colour in that direction. */
export function patch(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, o.uniforms || {});
    s.vertexShader = 'varying vec3 vVP; uniform float uTime;\n' + WIND + (o.vHead || '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vBegin || '')).replace('#include <uv_vertex>', '#include <uv_vertex>\n' + (o.vUv || '')).replace('#include <project_vertex>', o.vWorld ? `vec4 wp4=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wp4=instanceMatrix*wp4;
      #endif
      vec3 wp=(modelMatrix*wp4).xyz, wOff=vec3(0.); ${o.vWorld} vec4 mvPosition=viewMatrix*vec4(wp+wOff,1.); gl_Position=projectionMatrix*mvPosition; vVP=mvPosition.xyz;` : '#include <project_vertex>\n vVP=mvPosition.xyz;');
    s.fragmentShader = 'varying vec3 vVP; uniform sampler2D uHazeT; uniform float uFog,uTime,uNight; uniform vec3 uSunV,uSunC;\n' + (o.fHead || '') + '\n' + s.fragmentShader
      .replace('#include <normal_fragment_maps>', o.orm ? `vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.; mapN.xy*=normalScale; mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN);` : '#include <normal_fragment_maps>')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.macro ? 'diffuseColor.rgb*=mix(vec3(1.),.55+.62*texture2D(map,vMapUv*.117+.31).rgb,.85)*(.80+.28*texture2D(map,vMapUv.yx*.043).g);' : ''))
      .replace('#include <roughnessmap_fragment>', o.orm ? 'float roughnessFactor=roughness*texture2D(normalMap,vNormalMapUv).b;' : '#include <roughnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.fEmis || ''))
      .replace('#include <opaque_fragment>', (o.fOut || '') + (o.noLamp ? '' : NIGHT) + '\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', `{ vec3 wd=normalize(vVP*mat3(viewMatrix)); float ds=length(vVP); vec3 hd=normalize(vec3(wd.x,max(wd.y,.035),wd.z));
        vec3 hz=textureLod(uHazeT,vec2(atan(hd.z,hd.x)/6.2831853+.5,asin(hd.y)/3.14159265+.5),0.).rgb; float f=1.-exp(-pow(ds*uFog,1.12)); gl_FragColor.rgb=mix(gl_FragColor.rgb,hz,f${o.noFogA ? '*.8' : ''}); }`);
  };
  m.customProgramCacheKey = () => JSON.stringify([o.orm, o.macro, o.vWorld, o.noLamp, o.vHead, o.vBegin, o.vUv, o.fHead, o.fEmis, o.fOut, o.noFogA]);
  return m;
}

class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, uv, cb, ct = cb) { const k = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let q = 0; q < 4; q++) this.n.push(...n); this.u.push(...uv); this.c.push(...cb, ...cb, ...ct, ...ct); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  // axis box; faces textured in world metres (s = metres per tile); cb/ct = colour at bottom/top
  box(x0, y0, z0, x1, y1, z1, s, cb, ct = cb, o = {}) {
    const h0 = y0 / s, h1 = y1 / s, r = o.r || 0;
    const X = (x, n) => this.quad([x, y0, n > 0 ? z1 : z0], [x, y0, n > 0 ? z0 : z1], [x, y1, n > 0 ? z0 : z1], [x, y1, n > 0 ? z1 : z0], [n, 0, 0], [r + z0 / s, h0, r + z1 / s, h0, r + z1 / s, h1, r + z0 / s, h1], cb, ct);
    const Z = (z, n) => this.quad([n > 0 ? x0 : x1, y0, z], [n > 0 ? x1 : x0, y0, z], [n > 0 ? x1 : x0, y1, z], [n > 0 ? x0 : x1, y1, z], [0, 0, n], [r + x0 / s, h0, r + x1 / s, h0, r + x1 / s, h1, r + x0 / s, h1], cb, ct);
    if (o.inv) { X(x0, 1); X(x1, -1); Z(z0, 1); Z(z1, -1); return; }
    X(x1, 1); X(x0, -1); Z(z1, 1); Z(z0, -1);
    if (!o.noTop) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0 / s, z1 / s, x1 / s, z1 / s, x1 / s, z0 / s, x0 / s, z0 / s], ct);
    if (o.bot) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0 / s, z0 / s, x1 / s, z0 / s, x1 / s, z1 / s, x0 / s, z1 / s], cb);
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const cl01 = x => Math.min(1, Math.max(0, x));
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

// merge simple three.js primitives into one vertex-coloured geometry
export function merge(parts) {
  const p = [], n = [], u = [], c = [], ix = []; const v = V(), nm = new THREE.Matrix3();
  for (const [g, m, col, bot] of parts) { const k = p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; nm.getNormalMatrix(m); const C = Array.isArray(col) ? col : lin(col);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); n.push(v.x, v.y, v.z); u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); c.push(...C); }
    if (g.index) for (let i = 0; i < g.index.count; i++) ix.push(k + g.index.getX(i)); else for (let i = 0; i < P.count; i++) ix.push(k + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
}
export const T = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, s = 14, o = false) => new THREE.CylinderGeometry(a, b, h, s, 1, o), sph = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
function limb(a, b, r0, r1, col, seg = 7) { const d = b.clone().sub(a), l = d.length(); if (seg < 5) return [new THREE.CylinderGeometry(r1 * 1.05, r0 * 1.05, l + r1, 4, 1, true), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)), col]; const g = new THREE.CapsuleGeometry(1, 1, 2, seg); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), t = y > 0 ? 1 : 0, r = t ? r1 : r0; P.setXYZ(i, P.getX(i) * r, (y - (t ? .5 : -.5)) * r + (t ? l : 0), P.getZ(i) * r); } g.computeVertexNormals();
  return [g, new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)), col]; }

function person(pose, shirt, pant, skin, long, lo) {    // y=0 at the feet, faces -Z
  const P = [], s = lin(skin), hair = '#17120f', hipY = .90, sh = 1.40, sg = lo ? 4 : 7, L = (...a) => P.push(limb(...a, sg));
  const cloth = mul(lin(shirt), .82), legs = long ? mul(lin(shirt), .6) : lin(pant);
  for (const q of [-1, 1]) { const h = V(q * .095, hipY, 0), k = V(q * .12, .5, -.04 - .04 * q), f = V(q * .13, .09, .05 * q); L(h, k, .088, .062, legs); L(k, f, .060, .043, legs); if (!lo) P.push([new THREE.SphereGeometry(.06, 6, 5), T(q * .13, .035, .05 * q - .06, 0, 0, 0, .8, .62, 2.1), '#2a211c']);
    let el, ha; if (pose === 0) { el = V(q * .29, 1.20, -.16); ha = q > 0 ? V(.10, 1.40, -.42) : V(-.07, 1.24, -.42); } else if (pose === 1) { el = V(q * .33, 1.60, -.06); ha = V(q * .24, 1.87, -.1); } else if (pose === 2) { el = q > 0 ? V(.36, 1.52, -.12) : V(-.26, 1.15, .03); ha = q > 0 ? V(.44, 1.76, -.30) : V(-.23, .92, -.08); } else { el = V(q * .24, 1.15, .03); ha = V(q * .17, .95, -.16); }
    const so = V(q * .175, sh - .02, 0); L(so, el, .060, .046, cloth); L(el, ha, .036, .028, s); if (!lo) P.push([sph(.04, 6, 5), T(ha.x, ha.y, ha.z), s]); }
  const up = pose < 2 ? -.35 : 0;
  if (lo) P.push([new THREE.CylinderGeometry(.20, .155, .56, 6, 1), T(0, 1.18, 0, 0, 0, 0, 1, 1, .62), cloth], [new THREE.IcosahedronGeometry(.115, 1), T(0, 1.63, -.02, up, 0, 0, .9, 1.15, 1), s], [new THREE.SphereGeometry(.125, 6, 3, 0, 6.3, 0, 1.7), T(0, 1.655, .01, .42), hair]);
  else { const pr = [[0, .86], [.150, .87], [.158, .98], [.150, 1.08], [.172, 1.24], [.190, 1.36], [.150, 1.445], [.066, 1.475], [.0, 1.48]].map(([x, y]) => new THREE.Vector2(x, y)); P.push([new THREE.LatheGeometry(pr, 12), T(0, 0, 0, 0, 0, 0, 1.12, 1, .66), cloth], [cyl(.047, .055, .13, 8), T(0, 1.51, -.005), s], [sph(.10, 12, 9), T(0, 1.635, -.02, up, 0, 0, .88, 1.18, 1), s], [new THREE.SphereGeometry(.110, 12, 7, 0, 6.3, 0, 1.75), T(0, 1.655, .008, .42, 0, 0, .93, 1.13, 1.02), hair]); }
  if (long) { P.push([new THREE.CylinderGeometry(.16, .27, .86, lo ? 6 : 12, 1, true), T(0, .52, 0, 0, 0, 0, 1.05, 1, .8), mul(lin(shirt), .9)]); if (!lo) P.push([sph(.06, 8, 6), T(0, 1.50, .10, 0, 0, 0, 1, 2, .7), hair]); }
  return merge(P);
}

function facadeTex(emis) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = rng(5); g.fillStyle = emis ? '#000' : '#cfc8bb'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = i * 64, y = j * 64; if (emis) { if (r() < .42) { g.fillStyle = r.p(['#ffb060', '#ffd9a0', '#fff0d0', '#cfe2ff']); g.globalAlpha = .35 + .65 * r(); g.fillRect(x + 13, y + 14, 38, 32); g.globalAlpha = 1; } continue; }
    g.fillStyle = '#b3aca0'; g.fillRect(x, y + 58, 64, 6); g.fillStyle = '#77716a'; g.fillRect(x, y + 62, 64, 2); const f = 26 + r() * 40; g.fillStyle = `rgb(${f},${f + 9},${f + 18})`; g.fillRect(x + 13, y + 14, 38, 32); g.fillStyle = '#8d867b'; g.fillRect(x + 10, y + 9, 44, 5); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + 13, y + 14, 38, 7); g.fillStyle = '#9b948a'; g.fillRect(x + 31, y + 14, 2, 32); if (r() < .4) { g.fillStyle = 'rgba(235,225,205,.55)'; g.fillRect(x + 14, y + 20, 14, 26); } if (r() < .22) { g.fillStyle = '#ddd8cf'; g.fillRect(x + 36, y + 47, 15, 10); g.fillStyle = '#555'; g.fillRect(x + 39, y + 49, 8, 6); } }
  if (!emis) for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(50,44,38,${.04 + .1 * r()})`; g.fillRect(r() * 512, r() * 400, 2 + r() * 9, 60 + r() * 200); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class World {
  constructor(renderer, q) { this.r = renderer; this.q = q; this.group = new THREE.Group(); this.tex = {}; this.roofs = []; this.key = null; }
  async load(onP) {
    this.kt = (await import('./kite.js')).kiteTexture;   // loaded late: kite.js itself imports this file
    const L = new THREE.TextureLoader(), an = Math.min(this.q.aniso, this.r.capabilities.getMaxAnisotropy()); let n = 0; const list = ['plaster', 'brick', 'roof', 'mosaic', 'street', 'metal', 'win']; const all = [...list, ...list.map(x => x + '_n'), 'win_e', 'leaf', 'water_n'];
    await Promise.all(all.map(async k => { const t = await L.loadAsync(new URL(`../tex/${k}.webp`, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; if (!k.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace; this.tex[k] = t; onP(++n / all.length); }));
    const t = this.tex, S = (k, o = {}, p = {}) => patch(new THREE.MeshStandardMaterial({ map: t[k], normalMap: t[k + '_n'], vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(.9, .9), ...o }), { orm: true, ...p });
    this.fac = facadeTex(false); this.facE = facadeTex(true);
    this.mat = { plaster: S('plaster', {}, { macro: 1 }), brick: S('brick', {}, { macro: 1 }), roof: S('roof', {}, { macro: 1 }), mosaic: S('mosaic', { envMapIntensity: 1.1 }), street: S('street', {}, { macro: 1 }), metal: S('metal', { metalness: .35 }),
      prop: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 })), shiny: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34 })),
      cloth: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), { vWorld: 'float L=max(0.,1.905-position.y);' + STREAM, fOut: 'outgoingLight+=diffuseColor.rgb*uSunC*.18*(1.-uNight);' }),
      bunt: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }), { vWorld: 'float L=max(0.,(1.-uv.y)/1.2);' + STREAM, fOut: 'outgoingLight+=diffuseColor.rgb*uSunC*.18*(1.-uNight);' }),
      facade: patch(new THREE.MeshStandardMaterial({ map: this.fac, emissiveMap: this.facE, emissive: 0xffffff, vertexColors: true, roughness: .8 }), { fEmis: 'totalEmissiveRadiance*=uNight*vec3(1.,.72,.45)*.85;' }),
      win: patch(new THREE.MeshStandardMaterial({ map: t.win, normalMap: t.win_n, emissiveMap: t.win_e, emissive: 0xffffff, roughness: 1, normalScale: new THREE.Vector2(.8, .8) }), { orm: true, vHead: 'attribute vec4 aW; varying vec2 vLit;', vUv: 'vLit=aW.zw; vec2 tu=(uv*vec2(.25,.5))+aW.xy; vMapUv=tu; vNormalMapUv=tu; vEmissiveMapUv=tu;', fHead: 'varying vec2 vLit;', fEmis: 'totalEmissiveRadiance*=uNight*vLit.x*mix(vec3(1.,.42,.12),vec3(1.,.66,.36),vLit.y)*(.45+.75*fract(vLit.y*7.));' }),
      leaf: patch(new THREE.MeshStandardMaterial({ map: t.leaf, alphaTest: .42, side: THREE.DoubleSide, roughness: .75, vertexColors: true }), { vWorld: 'float k=blow(wp), h=clamp((position.y+1.)*.55,0.,1.4), t=uTime*(2.2+2.6*k)+position.x*3.1+instanceMatrix[3].x; vec2 d=wdir(); wOff=vec3(d.x,-.16,d.y)*h*h*(k*.95+.16*k*sin(uTime*1.7+instanceMatrix[3].z)); wOff+=vec3(sin(t+position.z*5.),sin(t*1.31+position.x*7.)*.7,cos(t*.9+position.y*6.))*.085*k*(.4+length(position)*.8);', fOut: 'outgoingLight+=diffuseColor.rgb*uSunC*pow(max(0.,dot(normalize(vVP),uSunV)),3.)*1.1*(1.-uNight);' }),
      water: patch(new THREE.MeshStandardMaterial({ color: 0x24322f, roughness: .09, metalness: 0, normalMap: t.water_n, normalScale: new THREE.Vector2(.55, .55) }), { vUv: 'vec2 rd=wdir()*uWind.w*.16; vNormalMapUv=uv*vec2(60.,14.)+vec2(-rd.x*.025,rd.y*.098)+vec2(0.,uTime*.006);' }) };
    this.people = []; this.peopleLo = []; const sk = ['#8d5b3d', '#a56f4b', '#75482f', '#b98360'], sh = ['#c93a2e', '#f0ece0', '#1f6fb5', '#e0a21b', '#2f8a57', '#b8317a', '#2a2f3d', '#e8743a'], pa = ['#2b3a55', '#1c1c20', '#6b5a45', '#3c4a63'], r = rng(9);
    for (let i = 0; i < 10; i++) { const a = [i % 4, sh[i % 8], r.p(pa), sk[i % 4], i % 3 === 2]; this.people.push(person(...a)); this.peopleLo.push(person(...a, true)); }
  }
  dispose() { this.group.traverse(o => { if (o.geometry && !this.people.includes(o.geometry) && !this.peopleLo.includes(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.group.clear(); }

  /** kind: 'pol' | 'temple' | 'river' | 'modern' */
  build(kind) {
    if (this.key === kind) return; this.key = kind; this.dispose(); this.roofs = [];
    const r = rng({ pol: 11, temple: 23, river: 37, modern: 53 }[kind]), G = {}, chunk = (m, x, z) => { const near = Math.hypot(x, z) < 95, k = m + '|' + (near ? 'n' : Math.floor((x + 400) / 150) + '_' + Math.floor((z + 500) / 150)); return G[k] || (G[k] = Object.assign(new Geo(), { near, m })); };
    const pal = kind === 'modern' ? ['#e9e2d2', '#d8cfc0', '#efe9df', '#cdb79b', '#b9c4c9', '#e6d3bd', '#d4a98a'] : ['#efe5cf', '#8fc0bd', '#e2a9a0', '#dcb365', '#93b7d6', '#aac79a', '#f2eee4', '#c9775a', '#e8cf8f', '#7fa7c4', '#d9c3b0', '#e7dcc6'];
    const wins = [], I = { tank: [], tankW: [], dish: [], solar: [], cloth: [], pot: [], spk: [], ac: [] }, ppl = this.people.map(() => []), trees = [], wires = [], lights = [];
    const clearSpot = (x0, z0, x1, z1) => SPOTS.some(s => x0 < s.x + s.w / 2 + .1 && x1 > s.x - s.w / 2 - .1 && z0 < s.z + s.d / 2 + .1 && z1 > s.z - s.d / 2 - .1);
    const river = kind === 'river' ? [-205, -62] : null;

    const roofStuff = (x0, z0, x1, z1, y, dist, base) => {
      const w = x1 - x0, d = z1 - z0; this.roofs.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y, w, d });
      const px = () => r.r(x0 + .9, x1 - .9), pz = () => r.r(z0 + .9, z1 - .9);
      if (w > 4.5 && d > 4.5 && r() < .55) { const bx = r() < .5 ? x0 + .25 : x1 - 2.75, bz = r() < .5 ? z0 + .25 : z1 - 2.95, g = chunk(r() < .3 ? 'brick' : 'plaster', x0, z0); g.box(bx, y, bz, bx + 2.5, y + 2.35, bz + 2.7, 4, mul(base, .72), base, { r: r() }); chunk('roof', x0, z0).box(bx - .2, y + 2.35, bz - .2, bx + 2.7, y + 2.5, bz + 2.9, 6, [.8, .78, .75], undefined, { bot: true });
        if (r() < .75) (r() < .65 ? I.tank : I.tankW).push(T(bx + 1.25, y + 2.5, bz + 1.35, 0, r() * 6, 0, r.r(.85, 1.1))); if (dist < 170) wins.push([bx + 1.25, y + 1.05, bz - .03, Math.PI, .72, 7, 0], [bx + 1.25, y + 1.05, bz + 2.73, 0, .72, 7, 0]); }
      else if (r() < .55) (r() < .6 ? I.tank : I.tankW).push(T(px(), y, pz(), 0, r() * 6, 0, r.r(.8, 1.05)));
      if (dist > 260) return;
      if (r() < .32) I.dish.push(T(px(), y, pz(), 0, r.r(-.5, .5) + 2.4, 0, r.r(.8, 1.1))); if (r() < .16) I.solar.push(T(px(), y, pz(), 0, r.r(-.2, .2), 0));
      if (r() < .13) I.cloth.push(T(px(), y, pz(), 0, r.p([0, 1.57]) + r.r(-.1, .1), 0)); for (let i = r() < .3 ? 1 + r() * 4 | 0 : 0; i--;) I.pot.push(T(r() < .5 ? x0 + .5 : x1 - .5, y, pz(), 0, r() * 6, 0, r.r(.7, 1.3)));
      if (r() < .10) I.spk.push(T(px(), y, z0 + .8, 0, r.r(-.4, .4), 0));
      if (dist > 11 && dist < 210) { const n = r() < (dist < 80 ? .55 : .3) ? 1 + (r() * (dist < 80 ? 4 : 2.6) | 0) : 0; for (let i = 0; i < n; i++) { const k = r() * 10 | 0; ppl[k].push(T(px(), y, r() < .5 ? z0 + r.r(.5, 1.4) : pz(), 0, r.r(-.9, .9), 0, r.r(.86, 1.05))); } }
    };
    const facade = (x0, z0, x1, z1, y0, f, dist, seed) => {        // windows only on walls that can be seen
      if (dist > (river && z1 < river[0] && z1 > river[0] - 24 ? 300 : 200) * Math.min(1, this.q.city / 340)) return; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = rng(seed), ty = [R() * 7 | 0, R() * 7 | 0]; const W = [[0, 1, cz < 6, x0, x1, z1], [0, -1, cz > -30, x0, x1, z0], [1, 0, cx < 8, z0, z1, x1], [-1, 0, cx > -8, z0, z1, x0]];
      for (const [nx, nz, vis, a, b, k] of W) { if (!vis) continue; const L = b - a, n = Math.max(1, Math.floor(L / R.r(2.3, 3))), st = L / n; for (let i = 0; i < n; i++) for (let j = 0; j < f; j++) { if (R() < .16) continue; const s = a + st * (i + .5), y = y0 + j * FL + (j ? 1.72 : 1.4), rot = nz ? (nz > 0 ? 0 : Math.PI) : nx * Math.PI / 2; const t = j ? ty[R() * 2 | 0] : (R() < .5 ? 7 : ty[0]); const e = .03;
        wins.push([nz ? s : k + nx * e, y, nz ? k + nz * e : s, rot, R.r(.9, 1.12), t, R() < .5 ? 1 : 0, R()]); if (dist < 120 && R() < .13) I.ac.push(T((nz ? s + .95 : k + nx * .2), y - .75, (nz ? k + nz * .2 : s + .95), 0, rot, 0)); } }
    };
    const building = (x0, z0, x1, z1) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dist = Math.hypot(cx, cz); if (river && z1 > river[0] - 4 && z0 < river[1] + 4) return; if (clearSpot(x0, z0, x1, z1)) return;
      if (dist > 14 && r() < .055) { trees.push([cx, cz, r.r(3.2, 5.2), r.r(6.5, 10.5)]); return; }
      let f; const front = cz < 22 && dist < 75; if (kind === 'modern') f = dist < 80 ? r.p([2, 3, 3]) : r() < .3 ? 6 + (r() * 9 | 0) : r.p([3, 4, 4, 5]); else f = front ? r.p([2, 2, 3, 3]) : r.p([2, 3, 3, 4, 4, 5]); if (river && z0 < -14) f = z0 < river[0] ? r.p([1, 2, 2, 3, 3, 4]) : r.p([1, 2, 2, 2, 3]); if (dist < 13) f = Math.min(f, 3);
      const y0 = r.r(0, .5), H = y0 + f * FL, base = mul(lin(r.p(pal)), r.r(.82, 1)), b = mul(base, .34), tw = f > 5;
      const mk = tw ? 'facade' : r() < (kind === 'modern' ? .08 : .17) ? 'brick' : 'plaster', col = mk === 'brick' ? [.95, .93, .9] : base, cb = mk === 'brick' ? [.36, .34, .32] : b, s = mk === 'brick' ? 2.4 : tw ? FL * 8 / 1.3 : 4, g = chunk(mk, cx, cz), ph = tw ? 1 : r.r(.75, 1), th = .16;
      g.box(x0, 0, z0, x1, H + ph, z1, s, cb, col, { noTop: true, r: tw ? 0 : r() });
      const gp = tw ? chunk('plaster', cx, cz) : g; gp.box(x0 + th, H, z0 + th, x1 - th, H + ph, z1 - th, tw ? 4 : s, mul(col, .62), mul(col, .95), { inv: true });
      const y = H + ph, top = mul(col, .98); for (const [a, c, e, h] of [[x0, z0, x1, z0 + th], [x0, z1 - th, x1, z1], [x0, z0 + th, x0 + th, z1 - th], [x1 - th, z0 + th, x1, z1 - th]]) gp.quad([a, y, h], [e, y, h], [e, y, c], [a, y, c], [0, 1, 0], [a / 4, h / 4, e / 4, h / 4, e / 4, c / 4, a / 4, c / 4], top);
      chunk(r() < .3 && dist < 120 ? 'mosaic' : 'roof', cx, cz).quad([x0 + th, H, z1 - th], [x1 - th, H, z1 - th], [x1 - th, H, z0 + th], [x0 + th, H, z0 + th], [0, 1, 0], [x0 / 6, z1 / 6, x1 / 6, z1 / 6, x1 / 6, z0 / 6, x0 / 6, z0 / 6], mul([1, .98, .95], r.r(.75, 1.05)));
      if (!tw) { if (dist < 200) for (let j = 1; j <= f; j++) if (r() < .7) chunk('plaster', cx, cz).box(x0 - .08, y0 + j * FL - .14, z0 - .08, x1 + .08, y0 + j * FL, z1 + .08, 4, mul(col, .7), mul(col, .95), { bot: true }); facade(x0, z0, x1, z1, y0, f, dist, r() * 1e6 | 0); }
      roofStuff(x0 + th, z0 + th, x1 - th, z1 - th, H, dist, col); if (dist < 90 && r() < .3) wires.push([V(cx, H + 1.6, cz), V(cx + r.r(-26, 26), H + r.r(1, 3), cz + r.r(-26, 26))]);
      if (dist < 110) lights.push([x0, z0, x1, z1, H + ph]);
    };
    const lots = (x0, z0, x1, z1, dep) => {
      const w = x1 - x0, d = z1 - z0, big = kind === 'modern' ? 12.5 : 9.2; if (w < big && d < big) { const j = () => r() < .55 ? 0 : r.r(0, .5); building(x0 + j(), z0 + j(), x1 - j(), z1 - j()); return; }
      const gap = w * d > 9000 ? (kind === 'modern' ? 13 : 8) : w * d > 1600 ? r.r(3.4, 5) : r() < .3 ? r.r(1.4, 2.2) : 0, k = r.r(.4, .6); if (w > d) { const m = x0 + w * k; lots(x0, z0, m - gap / 2, z1); lots(m + gap / 2, z0, x1, z1); } else { const m = z0 + d * k; lots(x0, z0, x1, m - gap / 2); lots(x0, m + gap / 2, x1, z1); }
    };
    const E = this.q.city; lots(-E * .62, -E, E * .62, 70);
    // distant ring: simple blocks that melt into the haze
    for (let i = 0; i < 1500; i++) { const a = r.r(-2.1, 2.1), R = 235 + 1300 * Math.pow(r(), .8), x = Math.sin(a) * R, z = -Math.cos(a) * R; if (x > -E * .62 && x < E * .62 && z > -E && z < 70) continue; if (river && z < river[1] + 20 && z > river[0] - 20) continue; const tall = r() < (kind === 'modern' ? .3 : .05), w = r.r(9, 24), d = r.r(9, 22), h = tall ? r.r(26, 72) : r.r(7, 17), c = mul(lin(r.p(pal)), r.r(.7, .95)); const g = G[(tall ? 'facade' : 'plaster') + '|far'] || (G[(tall ? 'facade' : 'plaster') + '|far'] = Object.assign(new Geo(), { m: tall ? 'facade' : 'plaster' })); g.box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, tall ? 20 : 5, mul(c, .5), c); if (r() < .3 && !tall) trees.push([x + w, z, r.r(4, 7), r.r(6, 10)]); }
    { const g = G['street|g'] = Object.assign(new Geo(), { m: 'street' }), k = 3000, ds = .55; if (river) { for (const [a, b] of [[-k, river[0]], [river[1], k]]) g.quad([-k, 0, b], [k, 0, b], [k, 0, a], [-k, 0, a], [0, 1, 0], [-k / 8, b / 8, k / 8, b / 8, k / 8, a / 8, -k / 8, a / 8], [ds, ds, ds]); } else g.quad([-k, 0, k], [k, 0, k], [k, 0, -k], [-k, 0, -k], [0, 1, 0], [-k / 8, k / 8, k / 8, k / 8, k / 8, -k / 8, -k / 8, -k / 8], [ds, ds, ds]); }
    SPOTS.forEach((s, i) => this.terrace(G, s, i, r, I, trees, wins, kind));
    if (river) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, river[1] - river[0]), this.mat.water); m.rotation.x = -Math.PI / 2; m.position.set(0, -.6, (river[0] + river[1]) / 2); m.receiveShadow = true; this.group.add(m); const g = chunk('roof', 0, river[1]); for (const z of river) g.box(-1200, -2, z - .8, 1200, 1.1, z + .8, 6, [.4, .38, .35], [.9, .87, .8]);
      const br = chunk('plaster', 120, -140); br.box(66, 7, river[0] - 30, 76, 8.2, river[1] + 30, 4, [.55, .5, .44], [.8, .75, .66], { bot: true }); for (let z = river[0]; z < river[1] + 10; z += 15) br.box(68, -2, z, 74, 7, z + 2.4, 4, [.3, .28, .25], [.7, .65, .58]); for (let z = river[0] - 30; z < river[1] + 30; z += 2.2) { br.box(66.1, 8.2, z, 66.4, 9.2, z + .3, 4, [.7, .65, .58]); } br.box(66, 9.2, river[0] - 30, 66.5, 9.4, river[1] + 30, 4, [.8, .75, .66]); }
    if (kind === 'temple' || kind === 'pol') this.temple(kind === 'temple' ? [-26, -78, 1.25] : [70, -165, 1.1], r); if (kind === 'temple' || kind === 'river') this.minarets(kind === 'river' ? [-86, -238] : [92, -140]);

    for (const k in G) { const g = G[k], m = new THREE.Mesh(g.build(), this.mat[g.m]); m.castShadow = !!g.near || k.startsWith('t_'); m.receiveShadow = true; this.group.add(m); }
    this.windows(wins); this.props(I); ppl.forEach((l, i) => this.lod(this.people[i], null, this.mat.prop, l, 40, 40)); for (let i = 0; i < 4; i++) this.lod(this.people[i], this.peopleLo[i === 1 ? 5 : i], this.mat.prop, [...ppl[i], ...ppl[i + 4], ...(ppl[i + 8] || [])].filter(t => !SPOTS.some(s => Math.hypot(t.elements[12] - s.x, t.elements[14] - s.z) < 40 * Math.min(1, this.q.city / 380))), 0, 165); this.trees(trees, r); this.wires(wires); this.fairy(lights, r); this.wisp(r);
  }
  /** two detail levels by distance from the nearest rooftop you can stand on */
  lod(hi, lo, m, list, dn, df, cast = true) { const k = Math.min(1, this.q.city / 380); dn *= k; df *= k; const a = [], b = []; for (const t of list) { const e = t.elements; let d = 1e9; for (const s of SPOTS) d = Math.min(d, Math.hypot(e[12] - s.x, e[14] - s.z)); if (d < dn) a.push(t); else if (d < df) b.push(t); } if (a.length) this.inst(hi, m, a, cast); if (b.length && lo) this.sectors(lo, m, b, cast); }
  /** split by direction so everything outside the view is skipped by the GPU */
  sectors(g, m, l, cast) { const S = [[], [], [], []]; for (const t of l) { const x = t.elements[12], z = t.elements[14]; S[z > 8 ? 3 : x < z * .45 - 4 ? 0 : x > -z * .45 + 4 ? 2 : 1].push(t); } for (const q of S) if (q.length) this.inst(g, m, q, cast).frustumCulled = true; }
  inst(g, m, list, cast) { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((t, i) => o.setMatrixAt(i, t)); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; this.group.add(o); return o; }
  windows(w) {
    const g = new THREE.BufferGeometry(), P = [], N = [], U = [], ix = []; const q = (a, b, c, d, n, uv) => { const k = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) N.push(...n); U.push(...uv); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const x = .72, y = .78; q([-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1]); const e = [.02, .97, .98, .97, .98, .99, .02, .99], X = .86, z = .42, Y = y + .06, h = .08;
    q([-X, Y, z], [X, Y, z], [X, Y + h, z], [-X, Y + h, z], [0, 0, 1], e); q([-X, Y + h, z], [X, Y + h, z], [X, Y + h + .05, 0], [-X, Y + h + .05, 0], [0, .99, .12], e); q([-X, Y, 0], [X, Y, 0], [X, Y, z], [-X, Y, z], [0, -1, 0], e); q([-x, -y - .07, .12], [x, -y - .07, .12], [x, -y, .12], [-x, -y, .12], [0, 0, 1], e); q([-x, -y, .12], [x, -y, .12], [x, -y, 0], [-x, -y, 0], [0, 1, 0], e);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(ix);
    const A = new Float32Array(w.length * 4), L = w.map(([X_, Y_, Z_, rot, s, t, lit, k], i) => { A.set([(t % 4) * .25, t < 4 ? .5 : 0, lit || 0, k || 0], i * 4); return T(X_, Y_, Z_, 0, rot, 0, s, t === 7 && s < .8 ? 1.25 : s, 1); }); g.setAttribute('aW', new THREE.InstancedBufferAttribute(A, 4)); this.inst(g, this.mat.win, L, true);
  }
  props(I) {
    const m = this.mat, bl = '#15161a', add = (k, g, mt, lo, dn = 45, df = 400, c = true) => I[k].length && this.lod(g, lo, mt, I[k], dn, df, c);
    const tankLo = (c, d) => merge([[cyl(.62, .66, 1.25, 9, true), T(0, .68, 0), c], [new THREE.SphereGeometry(.62, 9, 3, 0, 6.3, 0, 1.57), T(0, 1.3, 0, 0, 0, 0, 1, .42, 1), c], [cyl(.71, .71, .05, 9, true), T(0, .55, 0), d], [cyl(.71, .71, .05, 9, true), T(0, 1.0, 0), d]]); const tank = (c, d) => { const p = [[cyl(.62, .66, 1.25, 20), T(0, .68, 0), c], [new THREE.SphereGeometry(.62, 20, 6, 0, 6.3, 0, 1.57), T(0, 1.3, 0, 0, 0, 0, 1, .42, 1), c], [cyl(.2, .22, .12, 12), T(0, 1.58, 0), d], [cyl(.72, .74, .08, 16), T(0, .04, 0), '#77726a'], [cyl(.025, .025, 1.6, 6), T(.68, .6, 0), '#8b8d90']]; for (let i = 0; i < 4; i++) p.push([new THREE.TorusGeometry(.65, .035, 4, 16), T(0, .25 + i * .3, 0, 1.57), d]); return merge(p); };
    add('tank', tank(bl, '#1d1f24'), m.shiny, tankLo(bl, '#1d1f24')); add('tankW', tank('#c3c8c6', '#a9afad'), m.shiny, tankLo('#c3c8c6', '#a9afad'));
    add('dish', merge([[new THREE.SphereGeometry(.55, 16, 6, 0, 6.3, 0, .75), T(0, .95, 0, -2.2), '#c9cbca'], [cyl(.025, .03, 1, 6), T(0, .45, .1), '#6e7072'], [cyl(.012, .012, .5, 5), T(0, 1.12, -.35, 1), '#6e7072'], [box(.09, .09, .12), T(0, 1.22, -.55), '#d8d8d4']]), m.prop, merge([[new THREE.SphereGeometry(.55, 8, 2, 0, 6.3, 0, .75), T(0, .95, 0, -2.2), '#b9bbba'], [cyl(.03, .03, .9, 3, true), T(0, .45, .1), '#6e7072']]), 45, 150);
    { const p = [[cyl(.24, .24, 1.7, 14), T(0, 1.3, .55, 0, 0, 1.57), '#d6d9da'], [box(1.6, .06, 1.7), T(0, .72, -.25, .62), '#8a8f92']]; for (let i = 0; i < 14; i++) p.push([cyl(.035, .035, 1.6, 6), T(-.72 + i * .11, .78, -.27, 1.57 + .62), '#1a2333']); for (const x of [-.7, .7]) p.push([box(.05, 1.2, .05), T(x, .6, .55), '#7e8386']); add('solar', merge(p), m.shiny, merge([[cyl(.24, .24, 1.7, 7), T(0, 1.3, .55, 0, 0, 1.57), '#d6d9da'], [box(1.6, .07, 1.7), T(0, .74, -.25, .62), '#26303f']]), 45, 190); }
    { const cs = ['#d6402f', '#f2efe6', '#2f7fc1', '#e8ab2a', '#cf4f93', '#3aa37b'].map(c => mul(lin(c), .7)), p = [], pl = []; cs.forEach((c, i) => { const g = new THREE.PlaneGeometry(.62, i % 2 ? 1.5 : 1.05, 6, 8); p.push([g, T(-1.9 + i * .76, i % 2 ? 1.15 : 1.38, 0), c]); pl.push([new THREE.PlaneGeometry(.62, i % 2 ? 1.5 : 1.05, 1, 2), T(-1.9 + i * .76, i % 2 ? 1.15 : 1.38, 0), c]); }); add('cloth', merge(p), m.cloth, merge(pl), 40, 190); add('cloth', merge([[cyl(.03, .03, 2, 6), T(-2.4, 1, 0), '#7d6a55'], [cyl(.03, .03, 2, 6), T(2.4, 1, 0), '#7d6a55'], [cyl(.008, .008, 4.8, 4), T(0, 1.92, 0, 0, 0, 1.57), '#dddddd']]), m.prop, null, 60, 60, false); }
    { const p = [[cyl(.2, .14, .32, 14), T(0, .16, 0), '#a4512f'], [cyl(.22, .22, .06, 14), T(0, .32, 0), '#b35c37'], [cyl(.18, .18, .02, 10), T(0, .33, 0), '#2d2018']]; const r = rng(3); for (let i = 0; i < 84; i++) { const a = r() * 6.28, t = r.r(.3, 1.2), h = r.r(.35, .85); const g = new THREE.PlaneGeometry(.075, .2, 1, 2); { const q = g.attributes.position; q.setX(0, 0); q.setX(1, 0); q.setX(4, -.012); q.setX(5, .012); } p.push([g, T(Math.cos(a) * t * .22, .34 + h * .55, Math.sin(a) * t * .22, r.r(-.9, .9), a, r.r(-.6, .6)), r.p(['#3f5f2a', '#567a35', '#304f22'])], [g, T(Math.cos(a) * t * .22, .34 + h * .55, Math.sin(a) * t * .22, r.r(-.9, .9), a + Math.PI, r.r(-.6, .6)), '#3c6b26']); } add('pot', merge(p), m.prop, merge([[cyl(.2, .14, .32, 6, true), T(0, .16, 0), '#8a4529'], [new THREE.IcosahedronGeometry(.26, 0), T(0, .58, 0), '#36592a']]), 26, 95); }
    { const p = []; for (let i = 0; i < 2; i++) p.push([box(.75, .95, .6), T(0, .48 + i * .96, 0), '#17181a'], [cyl(.27, .27, .04, 22), T(0, .38 + i * .96, -.31, 1.57), '#35373b'], [new THREE.TorusGeometry(.27, .03, 8, 24), T(0, .38 + i * .96, -.33), '#4b4e53'], [sph(.1, 10, 8), T(0, .38 + i * .96, -.31, 0, 0, 0, 1, 1, .5), '#0c0c0d'], [box(.42, .16, .05), T(0, .8 + i * .96, -.31), '#303236']); add('spk', merge(p), m.shiny, merge([[box(.75, 1.9, .6), T(0, .95, 0), '#1b1c1f']]), 60, 200); }
    { const p = [[box(.8, .55, .3), T(0, 0, .05), '#d9d6cd'], [cyl(.2, .2, .02, 18), T(-.12, 0, .21, 1.57), '#3a3b3c'], [box(.18, .45, .01), T(.27, 0, .205), '#b9b6ae']]; add('ac', merge(p), m.prop, merge([[box(.8, .55, .3), T(0, 0, .05), '#c9c6bd'], [box(.4, .4, .02), T(-.12, 0, .2), '#3a3b3c']]), 40, 125); }
  }
  trees(list, r) {
    // crown = several overlapping leaf clumps, darker inside and below, so it never reads as a smooth ball
    const P = [], bl = [[0, .28, 0, .62]]; for (let i = 0; i < 9; i++) { const a = i * 2.4, k = i / 9; bl.push([Math.cos(a) * r.r(.42, .68), r.r(-.38, .42) - k * .1, Math.sin(a) * r.r(.42, .68), r.r(.30, .46)]); }
    for (const [bx, by, bz, br] of bl) for (let i = 0, n = 9; i < n; i++) { const a = i * 2.39996 + bx * 9, y = 1 - 1.7 * (i + .5) / n, s = Math.sqrt(1 - y * y), q = V(bx + Math.cos(a) * s * br, by + y * br * .85, bz + Math.sin(a) * s * br), w = r.r(.50, .82), g = new THREE.PlaneGeometry(w, w), m = new THREE.Matrix4().compose(q, new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), V(1, 1, 1)); const f = (.42 + .42 * (y * .5 + .5) + .28 * cl01(by + y * br + .3)) * r.r(.72, 1.16), o = merge([[g, m, [f * r.r(.95, 1.2), f * 1.02, f * .82]]]), N = o.attributes.normal, C = o.attributes.position; for (let k = 0; k < N.count; k++) { const v = V((C.getX(k) - bx) + bx * .35, (C.getY(k) - by) + .12, (C.getZ(k) - bz) + bz * .35).normalize(); N.setXYZ(k, v.x, v.y, v.z); } P.push([o]); }
    const pp = []; for (const [o] of P) pp.push(o); const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) { const s = pp[0].attributes[k].itemSize, a = new Float32Array(pp.reduce((q, o) => q + o.attributes[k].array.length, 0)); let i = 0; for (const o of pp) { a.set(o.attributes[k].array, i); i += o.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, s)); } const ix = []; pp.forEach((o, i) => ix.push(...Array.from(o.index.array, v => v + i * 4))); g.setIndex(ix);
    if (!list.length) return; this.sectors(g, this.mat.leaf, list.map(([x, z, s, y]) => T(x, y, z, 0, x * 7, 0, s, s * .85, s)), true); this.inst(cyl(.12, .22, 1, 7).toNonIndexed(), patch(new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: .95 })), list.map(([x, z, s, y]) => T(x, y / 2, z, 0, 0, 0, 1.2, y, 1.2)), false);
  }
  /** cooking smoke leaning downwind, and dust, leaves and paper scraps blowing past the terrace */
  wisp(r) {
    const G = this.wisps = new THREE.Group(), hz = `uniform sampler2D uHazeT; uniform float uTime,uNight,uFog; uniform vec3 uSunC;`; this.group.add(G);
    const from = this.roofs.filter(o => { const d = Math.hypot(o.x, o.z); return d > 26 && d < 125 && o.z < -8 && Math.abs(o.x) < -o.z * 1.1; }), N = 14, n = Math.min(6, from.length), P = [], B = [], I = []; for (let i = 0; i < n; i++) { const o = from.splice(r() * from.length | 0, 1)[0], k = P.length / 3; for (let j = 0; j <= N; j++) for (const q of [-1, 1]) { P.push(q, j / N, r() * 0 + i * 1.7); B.push(o.x + o.w * .3, o.y + 1.1, o.z - o.d * .25); } for (let j = 0; j < N; j++) { const a = k + j * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('base', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(I);
    const smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared, vertexShader: `${WIND} uniform float uTime; attribute vec3 base; varying vec3 vQ; varying float vD;
      vec3 at(float t){ float k=blow(base-vec3(wdir().x,0.,wdir().y)*t*9.); vec2 d=wdir(); return base+vec3(0.,t*(12.-5.5*min(k,1.3)),0.)+vec3(d.x,0.,d.y)*(pow(t,1.35)*(3.+10.*k))+vec3(sin(t*7.-uTime*1.4+position.z),0.,cos(t*6.-uTime*1.1+position.z*2.))*.42*t; }
      void main(){ float t=position.y; vec3 p=at(t), T=normalize(at(t+.05)-p), V=normalize(cameraPosition-p), S=normalize(cross(T,V)+vec3(1e-4)); p+=S*position.x*(.16+1.5*t); vec4 m=viewMatrix*vec4(p,1.); vD=length(m.xyz); vQ=vec3(position.x,t,position.z); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `${hz} varying vec3 vQ; varying float vD; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
      void main(){ vec2 q=vec2(vQ.x*1.3+vQ.z*9.,vQ.y*7.-uTime*.55); float n=ns(q)*.6+ns(q*2.3+4.)*.4, e=1.-vQ.x*vQ.x; float a=e*e*smoothstep(.08,.62,n)*smoothstep(0.,.10,vQ.y)*pow(1.-vQ.y,.8)*exp(-vD*uFog*1.2); vec3 c=mix((vec3(.42,.47,.55)+uSunC*.30)*mix(1.,.72,vQ.y),vec3(.10,.085,.085),uNight); gl_FragColor=vec4(c,a*mix(1.,.55,uNight)); }` })); smoke.frustumCulled = false; smoke.renderOrder = 3; G.add(smoke);
    const m = 74, A = new Float32Array(m * 4), C = new Float32Array(m * 3), cs = ['#8a6a2e', '#6d7a35', '#a4562c', '#e8265f', '#f3b52a', '#f4efe2', '#2a7fbe']; for (let i = 0; i < m; i++) { A.set([r(), r(), r(), i < 52 ? 0 : i < 66 ? 1 : 2], i * 4); C.set(i < 52 ? [.9, .8, .62] : lin(cs[i < 66 ? i % 3 : 3 + i % 4]), i * 3); }
    const dg = new THREE.InstancedBufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, -.45, .12, 1, 0, 0, 0, .45, .12], 3)); dg.setIndex([0, 1, 2, 0, 2, 3]); dg.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); dg.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3)); dg.instanceCount = m;
    const dust = new THREE.Mesh(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared, vertexShader: `${WIND} uniform float uTime; attribute vec4 aS; attribute vec3 aC; varying vec3 vC; varying vec2 vP; varying float vA,vN;
      void main(){ vec3 B=vec3(34.,15.,46.), d=vec3(wdir().x,0.,wdir().y), c=cameraPosition+vec3(0.,-1.,-15.); float sp=aS.w<.5?1.05:.62+.3*aS.y, id=aS.x*40.; vec3 q=aS.xyz*B+d*uWind.w*sp+vec3(sin(uTime*.9+id)*1.4,sin(uTime*1.3+id*1.7)*.8-uTime*(aS.w<.5?.0:.35),cos(uTime*.7+id)*1.2); vec3 w=mod(q-c+B*.5,B)-B*.5, e=1.-smoothstep(.36,.5,abs(w/B)); vec3 p=c+w; float g=gustAt(p); vP=position.xy; vN=aS.w; vC=aC;
        if(aS.w<.5){ vec4 m=viewMatrix*vec4(p,1.); float s=.010+.010*aS.y; vec3 v=(viewMatrix*vec4(d,0.)).xyz; m.xyz+=v*position.x*s*(2.+7.*g)+vec3(0.,position.y*s*2.,0.); vA=.34*g; gl_Position=projectionMatrix*m; }
        else { float s=aS.w<1.5?.050+.03*aS.z:.055+.04*aS.z, a=uTime*(3.+4.*aS.y)+id, b=uTime*(2.+3.*aS.x)+id*2.; vec3 o=position*vec3(1.,aS.w<1.5?.75:1.5,1.4)*s; o.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*o.yz; o.xz=mat2(cos(b),sin(b),-sin(b),cos(b))*o.xz; vA=smoothstep(.25,.55,g+aS.z*.3); gl_Position=projectionMatrix*viewMatrix*vec4(p+o,1.); }
        vA*=e.x*e.y*e.z*smoothstep(.9,2.2,length(p-cameraPosition)); }`,
      fragmentShader: `uniform vec3 uSunC; uniform float uNight; varying vec3 vC; varying vec2 vP; varying float vA,vN; void main(){ float a=vA; if(vN<.5) a*=pow(max(0.,1.-abs(vP.x)),1.5); if(a<.01) discard; gl_FragColor=vec4(vC*mix(vec3(.30,.34,.40)+uSunC*.42,vec3(.10,.09,.09),uNight),a); }` })); dust.frustumCulled = false; dust.renderOrder = 6; G.add(dust);
  }
  wires(l) { const p = []; for (const [a, b] of l) { const n = 12; for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) p.push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 4 * t * (1 - t) * 1.1, a.z + (b.z - a.z) * t); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: .55 }))); }
  fairy(l, r) { const p = [], c = [], cs = [[1, .55, .15], [1, .2, .15], [.25, 1, .4], [.3, .5, 1], [1, .8, .4]]; for (const [x0, z0, x1, z1, y] of l) { if (r() > .45) continue; const one = r.p(cs), mix = r() < .4; const per = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]; for (const [a, b, d, e] of per) { const L = Math.hypot(d - a, e - b), n = L / .42 | 0; for (let i = 0; i < n; i++) { const t = i / n; p.push(a + (d - a) * t, y + .04 - Math.abs(Math.sin(t * L * .8)) * .16, b + (e - b) * t); c.push(...(mix ? cs[i % 5] : one)); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime }, vertexShader: 'attribute vec3 color; varying vec3 c; uniform float uTime; void main(){ vec4 q=modelViewMatrix*vec4(position,1.); c=color*(.65+.35*sin(uTime*3.+position.x*2.+position.z)); gl_Position=projectionMatrix*q; gl_PointSize=clamp(110./-q.z,1.6,16.); }', fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-d),2.2); gl_FragColor=vec4(c*a*3.2+a*a*a*a*1.5,1.); }' }); this.fairyPts = new THREE.Points(g, m); this.fairyPts.visible = shared.uNight.value > .5; this.group.add(this.fairyPts); }

  terrace(G, s, i, r, I, trees, wins, kind) {              // the rooftops you can stand on
    const { x, z, w, d, f } = s, y = f * FL, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2; const get = m => G['t_' + m] || (G['t_' + m] = Object.assign(new Geo(), { m, near: true }));
    const base = mul(lin(['#efdcc0', '#a9cfd0', '#e9bfae'][i]), .95), W = get('plaster'); W.box(x0, 0, z0, x1, y, z1, 4, mul(base, .35), base, { noTop: true, r: .3 }); get('mosaic').quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [x0 / 2.1, z1 / 2.1, x1 / 2.1, z1 / 2.1, x1 / 2.1, z0 / 2.1, x0 / 2.1, z0 / 2.1], [.95, .93, .9]);
    const h = .82, t = .2; for (const [a, b, c, e] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]]) { W.box(a, y - .3, b, c, y + h, e, 4, mul(base, .75), base, { r: .55 }); get('roof').box(a - .05, y + h, b - .05, c + .05, y + h + .08, e + .05, 6, [.95, .92, .86], undefined, { bot: true }); }
    W.box(x1 - 3.2, y, z1 - 3.1, x1 - .2, y + 2.5, z1 - .2, 4, mul(base, .7), mul(base, .95), { r: .8 }); get('roof').box(x1 - 3.45, y + 2.5, z1 - 3.35, x1, y + 2.64, z1, 6, [.85, .82, .78], undefined, { bot: true }); I.tank.push(T(x1 - 1.7, y + 2.64, z1 - 1.6)); wins.push([x1 - 1.8, y + 1.02, z1 - 3.13, Math.PI, .78, 7, 0, 0]);
    I.spk.push(T(x1 - .9, y, z0 + 1.0, 0, .5 + Math.PI, 0, .72)); for (let k = 0; k < 4; k++) I.pot.push(T(x0 + .52, y, z0 + 1.0 + k * .95, 0, k * 2, 0, .95 + .3 * Math.sin(k * 3))); I.dish.push(T(x0 + 1, y, z1 - 1, 0, 2.4, 0));
    this.bunting(V(x0 + .1, y + 2.55, z0 + .3), V(x0 + .1, y + 2.7, z1 - .2), y); this.bunting(V(x1 - .1, y + 2.5, z0 + .3), V(x1 - .1, y + 2.7, z1 - 3.3), y); const dg = new THREE.ShapeGeometry(new THREE.Shape([[0, .5], [-.56, .02], [0, -.5], [.56, .02]].map(p => new THREE.Vector2(...p)))), dp = dg.attributes.position, du = dg.attributes.uv; for (let k = 0; k < dp.count; k++) du.setXY(k, dp.getX(k) / 1.12 + .5, dp.getY(k) + .5);
    [4, 7, 1, 0].forEach((k, j) => { const m = new THREE.Mesh(dg, this.kmat(k)); m.scale.setScalar(.74); m.position.set(x0 + 1.75 + j * .15, y + .36, z0 + .32 + j * .035); m.rotation.set(-.24, 0, .10 - j * .07); m.castShadow = m.receiveShadow = true; this.group.add(m); });
    const st = new THREE.Mesh(merge([[cyl(.17, .2, .42, 18), T(0, .21, 0), '#2a62a8'], [cyl(.19, .19, .03, 18), T(0, .43, 0), '#3474c4'], [cyl(.05, .05, .2, 12), T(.02, .55, 0, 1.57, 0, .3), '#e53b6d'], [cyl(.012, .012, .44, 6), T(.02, .55, 0, 1.57, 0, .3), '#b98a55'], [cyl(.045, .04, .11, 12), T(-.09, .5, .08), '#c9c4b8']]), this.mat.shiny); st.position.set(x0 + 1.5, y, z0 + 1.7); st.castShadow = st.receiveShadow = true; this.group.add(st);
  }
  kmat(k) { this.km = this.km || {}; return this.km[k] || (this.km[k] = patch(new THREE.MeshStandardMaterial({ map: this.kt(k), side: THREE.DoubleSide, roughness: .7 }))); }
  bunting(a, b, y) { const n = 18, p = [], cs = ['#e0325f', '#f3b21f', '#1f9ad0', '#f6f1e6', '#39a35a']; for (let i = 0; i < n; i++) { const t = (i + .5) / n, q = a.clone().lerp(b, t); q.y -= 4 * t * (1 - t) * .55; const s = new THREE.Shape(); s.moveTo(-.15, 0); s.lineTo(.15, 0); s.lineTo(0, -.32); s.closePath(); const g = new THREE.ShapeGeometry(s); const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, 0, 1 + g.attributes.position.getY(k) * 1.2); p.push([g, T(q.x, q.y, q.z, 0, Math.atan2(-(b.z - a.z), b.x - a.x), 0), mul(lin(cs[i % 5]), .8)]); } const m = this.inst(merge(p), this.mat.bunt, [new THREE.Matrix4()], true);
    const pol = this.inst(merge([[cyl(.025, .03, a.y - y + .1, 8), T(a.x, (a.y + y) / 2, a.z), '#8c6d46'], [cyl(.025, .03, b.y - y + .1, 8), T(b.x, (b.y + y) / 2, b.z), '#8c6d46']]), this.mat.prop, [new THREE.Matrix4()], true); return [m, pol]; }

  temple([x, z, s], r) {
    const g = new Geo(), st = lin('#dcc39a'), tower = (cx, cz, W, H, y0) => { const n = 30; for (let i = 0; i < n; i++) { const t = i / n, k = W * Math.pow(1 - t * t * .92, .72), h = H / n, y = y0 + i * h, a = mul(st, .72 + .25 * (i % 2)); for (const [fx, fz] of [[1, .62], [.62, 1], [.84, .84]]) g.box(cx - k * fx, y, cz - k * fz, cx + k * fx, y + h * .82, cz + k * fz, 4, mul(a, .8), a, { bot: true }); g.box(cx - k * .8, y + h * .8, cz - k * .8, cx + k * .8, y + h, cz + k * .8, 4, mul(st, .45)); } };
    g.box(-13, 0, -10, 13, 7, 16, 4, mul(st, .4), st); g.box(-13.4, 7, -10.4, 13.4, 7.5, 16.4, 4, mul(st, .8), st, { bot: true }); tower(0, 0, 6.2, 25, 7.5); tower(-8.6, 6, 2.6, 10, 7.5); tower(8.6, 6, 2.6, 10, 7.5); tower(-8.6, -6, 2.6, 10, 7.5); tower(8.6, -6, 2.6, 10, 7.5); for (let i = 0; i < 7; i++) { const a = 5.6 - i * .75; g.box(-a, 7.5 + i * .8, 11 - a, a, 8.3 + i * .8, 11 + a, 4, mul(st, .7), st); }
    const m = new THREE.Mesh(g.build(), this.mat.plaster); const G = new THREE.Group(); G.add(m); const top = [], kal = (cx, cy, cz, k) => top.push([sph(1, 20, 10), T(cx, cy, cz, 0, 0, 0, 1.9 * k, .55 * k, 1.9 * k), '#c9ac7c'], [sph(.6, 14, 10), T(cx, cy + .95 * k, cz, 0, 0, 0, k), '#e2a83a'], [cyl(.05, .28, 1.1, 10), T(cx, cy + 1.8 * k, cz, 0, 0, 0, k), '#e2a83a']); kal(0, 32.8, 0, 1); for (const a of [-8.6, 8.6]) for (const b of [-6, 6]) kal(a, 17.7, b, .45); top.push([cyl(.05, .07, 6, 8), T(1.6, 34.5, 0), '#8c8c8c']); const k = new THREE.Mesh(merge(top), this.mat.shiny); G.add(k);
    const f = new THREE.PlaneGeometry(4.2, 1.9, 14, 4); f.translate(2.1, 0, 0); const fp = f.attributes.position; for (let i = 0; i < fp.count; i++) fp.setY(i, fp.getY(i) * (1 - fp.getX(i) / 4.4)); this.flag = new THREE.Mesh(f, patch(new THREE.MeshStandardMaterial({ color: 0xe04a1c, side: THREE.DoubleSide, roughness: .85 }), { vWorld: 'vec3 mst=(modelMatrix*vec4(0.,position.y,0.,1.)).xyz; float k=min(1.25,blow(mst)), x=position.x*length(modelMatrix[0].xyz), dr=1.15*(1.-smoothstep(.15,.95,k)), t=uTime*(5.+4.*k); vec2 d=wdir(); wOff=mst+vec3(d.x*cos(dr),-sin(dr),d.y*cos(dr))*x+vec3(-d.y,.25,d.x)*sin(x*1.7-t)*.13*x*(.4+k*.5)-wp;' })); this.flag.position.set(1.6, 36.4, 0); this.flag.frustumCulled = false; G.add(this.flag); G.scale.setScalar(s); G.position.set(x, 0, z); G.children.forEach(o => { o.castShadow = o.receiveShadow = true; }); this.group.add(G);
  }
  minarets([x, z]) { const p = [], c = '#cda878'; for (const q of [-7, 7]) { const pr = []; for (let i = 0; i <= 60; i++) { const t = i / 60; let r = 2.1 - t * .9; r += .12 * Math.sin(t * 90); for (const b of [.3, .52, .74, .92]) if (Math.abs(t - b) < .013) r += .85; if (t > .94) r *= Math.max(.02, 1 - (t - .94) / .06); pr.push(new THREE.Vector2(r, t * 34)); } p.push([new THREE.LatheGeometry(pr, 20), T(q, 0, 0), c]); } p.push([box(24, 11, 10), T(0, 5.5, 4), '#b99768'], [new THREE.SphereGeometry(5, 24, 12, 0, 6.3, 0, 1.57), T(0, 11, 5), '#d6c09a'], [cyl(.1, .2, 2, 8), T(0, 16.8, 5), '#d9a441']); const m = new THREE.Mesh(merge(p), this.mat.prop); m.position.set(x, 0, z); this.group.add(m); }
}

/** Two hands gripping the reel handles (along X at +-0.215). Add to the same group as the firki, not to its spinning part. */
export function reelHands() {
  const raw = k => { const b = atob(HAND[k]), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  const P = new Uint16Array(raw('p')), N = new Int8Array(raw('nn')), C = new Uint8Array(raw('c')), I = new Uint16Array(raw('i')), G = new THREE.Group();
  const skin = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .52 }), { fOut: 'float rim=pow(1.-abs(dot(normal,normalize(vVP))),2.2); outgoingLight+=diffuseColor.rgb*vec3(1.,.30,.16)*(uSunC*(.10+.30*rim)*(1.-uNight)+vec3(.05)*uNight);' }), cotton = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), { fOut: 'outgoingLight+=diffuseColor.rgb*uSunC*.05*(1.-uNight);' });
  for (const sd of [1, -1]) { const g = new THREE.BufferGeometry(), p = new Float32Array(HAND.n * 3), n = new Float32Array(HAND.n * 3), c = new Float32Array(HAND.n * 3); for (let i = 0; i < p.length; i++) { const k = i % 3, m = k ? 1 : sd; p[i] = (HAND.lo[k] + P[i] / 65535 * (HAND.hi[k] - HAND.lo[k])) * m; n[i] = N[i] / 127 * m; c[i] = (C[i] / 255) ** 2; }
    const ix = I.slice(); if (sd < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.addGroup(0, HAND.skin, 0); g.addGroup(HAND.skin, ix.length - HAND.skin, 1); const m = new THREE.Mesh(g, [skin, cotton]); m.position.x = sd * .222; m.frustumCulled = false; G.add(m); }
  return G;
}
