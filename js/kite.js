// Kites, thread, flight model and the clash rules.
import * as THREE from 'three';
import { patch, shared, merge, T } from './world.js';
import { sponsor } from './config.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), cl = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;

/* ---------- looks ---------- */
export const DESIGNS = [
  { n: 'Gulabi', c: ['#e8265f', '#fbf3e4', '#f6b51e'], k: 'dot' }, { n: 'Half moon', c: ['#1672b8', '#fdf6e6', '#e8265f'], k: 'moon' },
  { n: 'Patti', c: ['#f5a81c', '#c8202f', '#fdf6e6'], k: 'stripe' }, { n: 'Leheriya', c: ['#0f9a8a', '#fbe9c0', '#e8265f'], k: 'zig' },
  { n: 'Split', c: ['#7a2f9c', '#f7c233', '#fdf6e6'], k: 'half' }, { n: 'Chokdi', c: ['#d8391f', '#1a1c2c', '#f7ead0'], k: 'check' },
  { n: 'White tail', c: ['#f8f3e8', '#d9264b', '#1b6fb0'], k: 'band' }, { n: 'Leaf', c: ['#3f9c3a', '#fbe25a', '#fdf6e6'], k: 'dot' }];
export function drawDesign(cv, d, S = 512, hem = true) {
  cv.width = cv.height = S; const g = cv.getContext('2d'), [a, b, c] = d.c, s = S / 512; g.scale(s, s); g.fillStyle = a; g.fillRect(0, 0, 512, 512);
  if (d.k === 'dot') { g.fillStyle = b; g.beginPath(); g.arc(256, 238, 84, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(256, 238, 48, 0, 7); g.fill(); g.beginPath(); g.moveTo(256, 512); g.lineTo(150, 400); g.lineTo(362, 400); g.fill(); }
  if (d.k === 'moon') { g.fillStyle = b; g.beginPath(); g.arc(256, 226, 100, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(256, 186, 92, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(256, 512); g.lineTo(140, 396); g.lineTo(372, 396); g.fill(); }
  if (d.k === 'stripe') { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? b : c; g.fillRect(0, 60 + i * 78, 512, 36); } }
  if (d.k === 'zig') { for (let j = 0; j < 7; j++) { g.strokeStyle = j % 2 ? b : c; g.lineWidth = 20; g.beginPath(); for (let i = 0; i <= 16; i++) g.lineTo(i * 32, 50 + j * 72 + (i % 2) * 34); g.stroke(); } }
  if (d.k === 'half') { g.fillStyle = b; g.fillRect(256, 0, 256, 512); g.fillStyle = c; g.beginPath(); g.moveTo(256, 150); g.lineTo(330, 244); g.lineTo(256, 338); g.lineTo(182, 244); g.fill(); }
  if (d.k === 'check') { g.fillStyle = b; g.save(); g.translate(256, 256); g.rotate(Math.PI / 4); for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if ((i + j) & 1) g.fillRect(i * 92, j * 92, 92, 92); g.restore(); g.fillStyle = c; g.beginPath(); g.arc(256, 256, 40, 0, 7); g.fill(); }
  if (d.k === 'band') { g.fillStyle = b; g.fillRect(0, 300, 512, 212); g.fillStyle = c; g.fillRect(0, 280, 512, 26); g.beginPath(); g.arc(256, 180, 44, 0, 7); g.fill(); }
  if (d.k === 'text') { g.fillStyle = b; g.fillRect(0, 176, 512, 128); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = 92; do { g.font = `800 ${z}px "Baloo Bhai 2",system-ui,sans-serif`; } while (g.measureText(d.t).width > 400 && (z -= 4) > 20); g.fillText(d.t, 256, 244); }
  // tissue grain, glued hem, creases
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '60,30,20'},${.015 + Math.random() * .035})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 46, 1); }
  g.strokeStyle = 'rgba(40,20,10,.10)'; g.lineWidth = 1.5; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(Math.random() * 512, Math.random() * 512); g.lineTo(Math.random() * 512, Math.random() * 512); g.stroke(); }
  if (!hem) return cv; g.strokeStyle = 'rgba(60,30,10,.28)'; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 0); g.lineTo(512, 256); g.lineTo(256, 512); g.lineTo(0, 256); g.closePath(); g.stroke(); return cv;
}
if (sponsor && sponsor.name) DESIGNS.push({ n: String(sponsor.name).slice(0, 18), c: [/^#[0-9a-f]{6}$/i.test(sponsor.color) ? sponsor.color : '#d8345f', '#fff6e6', '#2c1030'], k: 'text', t: String(sponsor.logoText || sponsor.name).slice(0, 14) });

/* ---------- kite types: each has its own outline and its own flight ----------
   s sail area, m mass, w weight, turn how fast the nose comes round, top speed, drag, size on screen */
const el = (x, a, b) => b * Math.sqrt(Math.max(0, 1 - (x / a) ** 2)), ab = Math.abs;
export const KINDS = [
  { n: 'Patang', vm: 14.5, d: 'The classic diamond. Good at everything.', s: 1, m: 1, w: 1, turn: 1, top: 1, drag: 1, size: 1, hw: .56, dia: 1, up: t => .5 * (1 - ab(t)), dn: t => -.5 * (1 - ab(t)), fin: 1 },
  { n: 'Fast patang', vm: 14, d: 'Curved lower edge, no fin. Quick and twitchy, softer pull.', s: .86, m: .78, w: .8, turn: 1.4, top: 1.2, drag: .85, size: .92, hw: .62, up: t => .40 * (1 - ab(t)) + .02, dn: t => .02 - .50 * Math.pow(1 - ab(t), 1.5) },
  { n: 'Tukkal', vm: 17, d: 'Three bows, rounded wings. Heavy, strong pull, slow to turn.', s: 1.28, m: 1.35, w: 1.5, turn: .72, top: .92, drag: 1.15, size: 1.16, hw: .62, up: t => .10 + el(t * .62, .62, .25) + .13 * Math.exp(-((t / .13) ** 2)), dn: t => { const x = ab(t) * .62; return x < .34 ? -.24 - el(x, .34, .20) : .10 - el(x, .62, .25); }, fin: 1 },
  { n: 'Raia', vm: 14, d: 'Wide swept wings. Glides far to the sides.', s: 1.08, m: .92, w: .85, turn: 1.12, top: 1.14, drag: .8, size: 1.06, hw: .70, up: t => .36 * Math.pow(1 - ab(t), .85), dn: t => -.50 * Math.pow(1 - ab(t), 2.1) + .0 },
  { n: 'Pipa', vm: 16, d: 'Six sides and a long tail. A little heavy, calm to turn.', s: 1.05, m: 1.12, w: 1.2, turn: .8, top: .92, drag: 1.7, size: 1, hw: .42, up: t => .34 + .12 * (1 - ab(t)), dn: t => -.14 - .34 * (1 - ab(t)), tail: 1, steady: 1 },
  { n: 'Mini', vm: 13, d: 'Tiny and very quick. Light pull, so it cuts slowly.', s: .78, m: .56, w: .5, turn: 1.65, top: 1.22, drag: .7, size: .66, hw: .54, dia: 1, up: t => .5 * (1 - ab(t)), dn: t => -.5 * (1 - ab(t)), fin: 1 },
  { n: 'Volantin', vm: 15, d: 'Flat stiff square. Dives and climbs hard, needs a steady hand.', s: 1.12, m: .9, w: .95, turn: 1.2, top: 1.1, drag: .95, size: .98, hw: .5, dia: 1, up: t => .5 * (1 - ab(t)), dn: t => -.5 * (1 - ab(t)) },
  { n: 'Giant', vm: 15.5, d: 'Huge sail. Pulls and cuts hardest, but slow, and gusts load the thread.', s: 1.65, m: 1.85, w: 2.0, turn: .55, top: .86, drag: 1.3, size: 1.5, hw: .60, up: t => .46 * (1 - ab(t)) + .03, dn: t => .03 - .50 * Math.pow(1 - ab(t), .8) }];
/** kanni = the bridle knot. Towards the nose: more lift, livelier. Towards the tail: calmer, holds its shape in strong wind */
export const KANNIS = [{ n: 'Upper knot', d: 'For light wind. More lift and quick turning, but nervous in gusts.', s: 1.12, tilt: 1.12, turn: 1.3, vm: .86 }, { n: 'Middle knot', d: 'The balanced setting.', s: 1, tilt: 1, turn: 1, vm: 1 }, { n: 'Lower knot', d: 'For strong, gusty wind. Calm and steady, turns slowly.', s: .88, tilt: .88, turn: .72, vm: 1.28 }];
export const REELS = [{ n: 'Wooden firki', d: 'Even in both directions.', in: 1, run: 1, i: 1 }, { n: 'Big wheel', d: 'Winds in fast, slow to let line run.', in: 1.3, run: .55, i: 1.8 }, { n: 'Bearing firki', d: 'Spins free, so line runs out quickly. Slower to wind in.', in: .86, run: 2, i: .4 }];
const geos = [], texs = {};
function kiteGeo(ki) {
  if (geos[ki]) return geos[ki]; const K = KINDS[ki], w = K.hw, p = [], u = [], ix = [], n = 24, m = 12; let lo = 9, hi = -9; for (let i = 0; i <= 60; i++) { const t = i / 30 - 1; lo = Math.min(lo, K.dn(t)); hi = Math.max(hi, K.up(t)); }
  const zAt = (x, y) => -.35 * x * x - .04 * y * y; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, a = K.up(t), b = Math.min(a, K.dn(t)); for (let j = 0; j <= m; j++) { const y = b + (a - b) * j / m, x = t * w; p.push(x, y, zAt(x, y)); u.push(t * .5 + .5, (y - lo) / (hi - lo)); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; ix.push(q, q + m + 1, q + m + 2, q, q + m + 2, q + 1); }
  if (K.fin) { const q = p.length / 3, y = K.dn(0); p.push(0, y + .06, -.005, -.10, y - .12, -.03, .10, y - .12, -.03); u.push(.5, .12, .3, .02, .7, .02); ix.push(q, q + 1, q + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  const sp = [], top = K.up(0), bot = K.dn(0), stick = (f, r, N = 14) => { for (let i = 0; i < N; i++) { const a = f(i / N), b = f((i + 1) / N), d = b.clone().sub(a), l = d.length(); if (l > 1e-4) sp.push([new THREE.CylinderGeometry(r, r, l * 1.05, 5), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)), '#8a6a40']); } };
  sp.push([new THREE.CylinderGeometry(.0065, .0065, top - bot + .02, 6), T(0, (top + bot) / 2, .012), '#7a5a34']); const bow = (hw, y0, rise) => stick(t => { const x = (t * 2 - 1) * hw, X = x / hw, y = y0 + rise * (1 - X * X); return V(x, y, zAt(x, y) + .012); }, .005);
  if (K.n === 'Tukkal') { bow(w, .10, .16); bow(w, .10, -.17); bow(.34, -.24, -.12); } else if (K.n === 'Pipa') { stick(t => V((t * 2 - 1) * w, .32, zAt((t * 2 - 1) * w, .32) + .012), .005, 8); stick(t => V((t * 2 - 1) * w, -.10, zAt((t * 2 - 1) * w, -.1) + .012), .005, 8); } else bow(w, K.up(1) + .01, K.up(0) * .30);
  { const j = V(0, .03, .30); for (const y of [top * .52, bot * .42]) { const a = V(0, y, .012); stick(t => a.clone().lerp(j, t), .0028, 1); } }      // kanni: the two legs of the bridle
  let tail = null; if (K.tail) { const q = [], r = [['#e8265f', '#fbf3e4', '#f6b51e'], .11]; for (let i = 0; i < 26; i++) { const y = bot - .06 - i * .085; for (const s of [-1, 1]) q.push([new THREE.PlaneGeometry(r[1], .035), T(s * .05, y, 0, .3 * s, 0, s * .5), r[0][i % 3]]); q.push([new THREE.PlaneGeometry(.008, .09), T(0, y, 0), '#ffffff']); } tail = merge(q); }
  return geos[ki] = { g, s: merge(sp), tail };
}
export function kiteTexture(i, ki = 0) { const key = i + (KINDS[ki].dia ? 'd' : 'f'); if (!texs[key]) { const t = new THREE.CanvasTexture(drawDesign(document.createElement('canvas'), DESIGNS[i], 512, key.endsWith('d'))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; texs[key] = t; } return texs[key]; }
/** flat picture of a kite type in a paper design, for the menus */
export function drawKind(cv, ki, di, S = 160) { const K = KINDS[ki], g = cv.getContext('2d'); cv.width = S; cv.height = K.tail ? S * 1.25 : S; const im = drawDesign(document.createElement('canvas'), DESIGNS[di], 256, false); let lo = 9, hi = -9; for (let i = 0; i <= 60; i++) { const t = i / 30 - 1; lo = Math.min(lo, K.dn(t)); hi = Math.max(hi, K.up(t)); } const f = S * .92 / 1.24, cx = S / 2, cy = S * .47 + (hi + lo) / 2 * f, P = (t, y) => [cx + t * K.hw * f, cy - y * f]; g.beginPath(); for (let i = 0; i <= 60; i++) g.lineTo(...P(i / 30 - 1, K.up(i / 30 - 1))); for (let i = 60; i >= 0; i--) { const t = i / 30 - 1; g.lineTo(...P(t, Math.min(K.up(t), K.dn(t)))); } g.closePath(); g.save(); g.clip(); g.drawImage(im, cx - K.hw * f, cy - hi * f, K.hw * 2 * f, (hi - lo) * f); g.restore(); g.strokeStyle = 'rgba(44,16,48,.45)'; g.lineWidth = S / 80; g.stroke(); g.beginPath(); g.moveTo(...P(0, K.up(0))); g.lineTo(...P(0, K.dn(0))); g.stroke(); if (K.fin || K.tail) { g.fillStyle = DESIGNS[di].c[2]; const [x, y] = P(0, K.dn(0)), n = K.tail ? 5 : 1; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(x, y + i * S * .055); g.lineTo(x - S * .045, y + (i + 1) * S * .055 + 2); g.lineTo(x + S * .045, y + (i + 1) * S * .055 + 2); g.fill(); } } return cv; }
let spar;
export class KiteMesh extends THREE.Group {
  constructor(i, ki = 0) { super(); const G = kiteGeo(ki); this.ki = ki; this.size = KINDS[ki].size; this.flap = { value: Math.random() * 9 }; this.str = { value: 1 }; this.bow = { value: 0 }; const un = { uFlap: this.flap, uStr: this.str, uBow: this.bow }, head = 'uniform float uFlap,uStr,uBow;';
    // the cross-bow bends back further as the thread tightens
    this.mat = patch(new THREE.MeshStandardMaterial({ map: kiteTexture(i, ki), side: THREE.DoubleSide, roughness: .62 }), { uniforms: un, vHead: head,
      vBegin: 'float e_=smoothstep(.1,.56,abs(position.x)+abs(position.y)*.9); transformed.z+=sin(uFlap*17.+position.x*13.+position.y*9.)*.020*e_*uStr+sin(uFlap*29.-position.y*21.)*.010*e_*uStr-uBow*position.x*position.x; if(position.y<-.45) transformed.z+=sin(uFlap*23.)*.05*uStr;',
      fOut: 'float tr_=max(0.,dot(-normal,uSunV)); outgoingLight+=pow(diffuseColor.rgb,vec3(1.25))*uSunC*(tr_*.62+.05)+diffuseColor.rgb*uNight*vec3(.42,.36,.32);', noFogA: true });
    this.paper = new THREE.Mesh(G.g, this.mat); this.add(this.paper); spar = spar || patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 })); this.sp = new THREE.Mesh(G.s, spar); this.add(this.sp);
    if (G.tail) { this.tail = new THREE.Mesh(G.tail, patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .7 }), { uniforms: un, vHead: head, vBegin: 'float k_=max(0.,-.5-position.y); transformed.x+=sin(uFlap*5.-position.y*3.4)*.13*k_; transformed.z-=k_*k_*.16+sin(uFlap*4.-position.y*2.6)*.08*k_;', fOut: 'outgoingLight+=diffuseColor.rgb*(uSunC*.22+uNight*vec3(.42,.36,.32));' })); this.tail.frustumCulled = false; this.add(this.tail); } this.frustumCulled = false; }
  skin(i) { this.mat.map = kiteTexture(i, this.ki); }
}

/* ---------- thread: camera-facing ribbon that never gets thinner than a pixel ---------- */
const LN = 30;
export class Thread extends THREE.Mesh {
  constructor(color) {
    const g = new THREE.BufferGeometry(), a = n => new THREE.BufferAttribute(new Float32Array(LN * 2 * n), n); g.setAttribute('position', a(3)); g.setAttribute('nx', a(3)); g.setAttribute('sd', a(1)); const ix = [];
    for (let i = 0; i < LN; i++) { g.attributes.sd.array[i * 2] = -1; g.attributes.sd.array[i * 2 + 1] = 1; if (i < LN - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } g.setIndex(ix);
    super(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) }, uRes: Thread.res, uW: { value: 1.5 }, uSunC: shared.uSunC, uNight: shared.uNight, uHot: { value: 0 } },
      vertexShader: 'attribute vec3 nx; attribute float sd; uniform vec2 uRes; uniform float uW; varying float vS,vD; void main(){ vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.), b=projectionMatrix*modelViewMatrix*vec4(nx,1.); vec2 A=a.xy/max(a.w,.05),B=b.xy/max(b.w,.05); vec2 d=(B-A)*uRes; d=length(d)<1e-4?vec2(0.,1.):normalize(d); float w=max(uW,uRes.y*.0016/max(a.w,.3)); a.xy+=vec2(-d.y,d.x)*sd*(w+1.)/uRes*a.w; vS=sd*(w+1.); vD=w; gl_Position=a; }',
      fragmentShader: 'uniform vec3 uC,uSunC; uniform float uNight,uHot; varying float vS,vD; void main(){ float a=1.-smoothstep(vD-1.,vD+1.,abs(vS)); vec3 c=uC*(uSunC*.30+vec3(.22,.24,.28)*(1.-uNight*.2)); c=mix(c,vec3(3.,1.5,.6),uHot); gl_FragColor=vec4(c,a*.92); }' }));
    this.frustumCulled = false; this.renderOrder = 5; this.pts = Array.from({ length: LN }, () => V(0, 0, 0));
  }
  /** from hand a to kite b with sag; m = optional contact point pulled tight */
  set(a, b, sag, m, ms = .7) {
    const P = this.pts; for (let i = 0; i < LN; i++) { const t = i / (LN - 1), p = P[i]; if (m) { if (t < ms) { const k = t / ms; p.lerpVectors(a, m, k); p.y -= sag * 1.6 * k * (1 - k); } else { const k = (t - ms) / (1 - ms); p.lerpVectors(m, b, k); p.y -= sag * .6 * k * (1 - k); } } else { p.lerpVectors(a, b, t); p.y -= sag * 4 * t * (1 - t); } } this.flush();
  }
  flush() { const g = this.geometry.attributes, a = g.position.array, n = g.nx.array, P = this.pts; for (let i = 0; i < LN; i++) { const p = P[i], q = i < LN - 1 ? P[i + 1] : null, o = i ? P[i - 1] : null; for (let k = 0; k < 2; k++) { const j = (i * 2 + k) * 3; a[j] = p.x; a[j + 1] = p.y; a[j + 2] = p.z; n[j] = q ? q.x : 2 * p.x - o.x; n[j + 1] = q ? q.y : 2 * p.y - o.y; n[j + 2] = q ? q.z : 2 * p.z - o.z; } } g.position.needsUpdate = g.nx.needsUpdate = true; }
}
Thread.res = { value: new THREE.Vector2(1, 1) };

/* ---------- wind ----------
   One field drives everything: the kite, the trees, the sound and the wind arrow. Gust fronts travel downwind across the city. */
shared.uWind = shared.uWind || { value: new THREE.Vector4(0, -8, .5, 0) };
export const Wind = {
  base: 8, t: 0, veer: 0,
  set(strength, t = 0) { this.base = 5 + (strength - .85) / .55 * 3.6; this.t = t; shared.uWind.value.w = t * this.base; this.step(0); },
  step(dt) { const w = shared.uWind.value; this.t += dt; const t = this.t; this.veer = .155 * Math.sin(t * .061) + .085 * Math.sin(t * .137 + 2.1); w.x = Math.sin(this.veer) * this.base; w.y = -Math.cos(this.veer) * this.base; w.w += this.base * dt; w.z = this.gust(0, -30); },
  /** gust 0..1 at a point on the map. The same formula runs in the tree shader. */
  gust(x, z, ahead = 0) { const w = shared.uWind.value, l = Math.hypot(w.x, w.y) || 1, dx = w.x / l, dz = w.y / l, s = x * dx + z * dz - w.w - ahead, c = -x * dz + z * dx; return cl(.5 + .34 * Math.sin(s * .052 + 1.3 * Math.sin(c * .023 + 1.1)) + .26 * Math.sin(s * .021 + c * .017 + 2), 0, 1); },
  /** slow swells and lulls of the whole wind, about one lull a minute */
  get swell() { const t = this.t; return .93 + .11 * Math.sin(t * .104) + .07 * Math.sin(t * .043 + 1.3); },
  speed(x, y, z) { return this.base * Math.pow(Math.max(y, 2) / 12, .2) * (.60 + .78 * this.gust(x, z)) * this.swell; },
  at(p, o) { const w = shared.uWind.value, b = this.base, U = this.speed(p.x, p.y, p.z), t = this.t, k = U * (.035 + .16 * cl(1 - (p.y - 8) / 14, 0, 1)); o.x = w.x / b * U + k * Math.sin(t * 2.3 + p.z * .19 + p.y * .13); o.y = k * .55 * Math.sin(t * 2.9 + p.x * .21 + 1.7); o.z = w.y / b * U + k * .6 * Math.sin(t * 1.9 + p.x * .17 + p.y * .11 + .6); return U; }
};

/* ---------- flight: a paper plate on a thread, solved 120 times a second ---------- */
export const THREADS = [{ n: 'Six-cord', coat: 1, hp: 100, th: 1, d: 'Even cotton dori. Good at everything.' }, { n: 'Sharp glass', coat: 1.28, hp: 84, th: .9, d: 'Heavy glass coat. Cuts faster, wears faster.' }, { n: 'Nine-cord', coat: .84, hp: 126, th: 1.25, d: 'Thick. Hard to cut, slow to cut others.' },
  { n: 'Four-cord', coat: 1.1, hp: 86, th: .7, d: 'Thin and light. Little drag, so the kite answers faster.' }, { n: 'Twelve-cord', coat: .74, hp: 146, th: 1.6, d: 'The toughest. Heavy, so the kite answers slower.' }, { n: 'Kheench manjha', coat: .92, hp: 98, th: 1, pf: -1, d: 'Made for pulling. Cuts a third harder while you pull.' }, { n: 'Dheel manjha', coat: .92, hp: 98, th: 1, pf: 1, d: 'Made for letting out. Cuts a third harder while line runs.' }, { n: 'Plain saddi', coat: .62, hp: 118, th: .9, d: 'No glass at all. For practice and looting: it barely cuts.' }];
export const LMIN = 18, LMAX = 128, H = 1 / 120; const MASS = .35, REEL = .14, WT = 1.2, PLATE = .47, TILT = .61, UREF = 6.4;      // UREF: a normal flying wind
const eR = V(0, 0, 0), eU = V(0, 0, 0), eE = V(0, 0, 0), Wv = V(0, 0, 0), Va = V(0, 0, 0), Nv = V(0, 0, 0), Fo = V(0, 0, 0);
export class Flyer {
  constructor(anchor, coat = 1, hp = 100) { this.a = anchor; this.coat = coat; this.max = hp; this.pos = V(0, 0, 0); this.vel = V(0, 0, 0); this.prev = V(0, 0, 0); this.alpha = 1; this.n = V(0, 0, -1); this.gear(); this.reset(); }
  /** kite type, reel and thread change the real forces, for you and for rivals alike */
  gear(kind = KINDS[0], reel = REELS[0], dori = null, kanni = KANNIS[1]) { this.K = kind; this.M = MASS * kind.m; this.W = WT * kind.w; this.P = PLATE * kind.s * kanni.s; this.tq = kind.turn * kanni.turn; this.tl = TILT * kanni.tilt; this.vm = kind.vm * .86 * kanni.vm; this.R = reel; this.th = dori ? dori.th : 1; this.pf = dori ? dori.pf || 0 : 0; this.D = .034 * kind.drag * (.6 + .4 * this.th); return this; }
  reset(L = 15, el = .42, az = 0) { Object.assign(this, { az, el, L, d: L, nose: 0, om: 0, tx: 0, ty: .15, tvx: 0, tvy: 0, T: .5, N: 12, v: 0, act: 0, jk: 0, sd: 0, heat: 0, bend: 0, tk: 0, age: 9, ls: 0, hp: this.max, over: 0, drag: 1, launch: 10, slack: 0, U: 8, g: .5, end: 0, rem: 0, spin: 1, eh: el, down: 0, minL: 0 }); this.vel.set(0, 0, 0); this.place(); this.prev.copy(this.pos); }
  axes() { const c = Math.cos(this.el), s = Math.sin(this.el), C = Math.cos(this.az), S = Math.sin(this.az); eE.set(S * c, s, -C * c); eR.set(C, 0, S); eU.set(-S * s, c, C * s); }
  place() { this.axes(); this.n.copy(eE); this.d = Math.min(this.d, this.L); this.pos.copy(eE).multiplyScalar(this.d).add(this.a); }
  /** inp {x,y} steering -1..1, act -1 (pull) .. +1 (let out). Runs in fixed 1/120 s slices so every frame rate flies the same. */
  step(dt, inp, act, pro, sens = 1) { this.rem += dt; let n = 0; while (this.rem >= H - 1e-7 && n++ < 24) { this.rem -= H; this.sub(inp, act, pro, sens); } if (this.rem > H) this.rem = 0; }
  /** the kite decides: it keeps turning the way it already leans, or the way the gust tips it */
  side(n) { this.spin = Math.abs(n) > .3 ? Math.sign(n) : Math.sin(Wind.t * 1.9 + this.az * 7) > 0 ? 1 : -1; }
  /** tichki / thumki: a short tug and ease. The nose jumps round one step */
  tichki() { if (this.age > 1.6) this.side(Math.atan2(Math.sin(this.nose), Math.cos(this.nose))); this.age = 0; this.tk = .24; }
  sub(inp, act, pro, sens) {
    const dt = H; let ix = inp.x, iy = inp.y; if (this.launch > 0) { this.launch = this.L > 40 || this.launch < dt || this.mine && this.launch < 9.6 && (act > .1 || act < -.1 && this.L > 21) ? 0 : this.launch - dt; act = this.el < .3 ? 0 : .3 + .5 * cl((this.el - .35) * 5, 0, 1); ix = iy = 0; pro = false; }
    const at = act < 0 && this.minL > 0 && this.L < this.minL + 1.6; this.snag = at; if (at) act = 0;      // hauled right up to the crossing: the other thread catches on the bridle
    const lo = this.L <= LMIN && act < 0, hi = this.L >= LMAX && act > 0; if (lo || hi) act = 0; this.end = lo ? -1 : hi ? 1 : 0; this.act = act;
    this.axes(); this.U = Wind.at(this.pos, Wv); this.g = Wind.gust(this.pos.x, this.pos.z); Va.copy(Wv).sub(this.vel); const sp = Va.length(), ve = Va.dot(eE), vx = this.vel.dot(eR), vy = this.vel.dot(eU), bend = cl((Math.max(this.U, sp - 4) - this.vm) / 6, 0, 1), auth = cl(sp / UREF, .3, 1.35) * Math.pow(this.tq, .6) * (1 - .55 * bend), P = this.P * (1 - .3 * bend); this.bend = bend;      // past its wind limit the bow twists: less lift, less control
    // ---- what the hand asks the paper to do
    let ux = 0, uy = 0, coast = false; const real = pro && !inp.hold;
    if (real) {
      // A real patang cannot be steered. Loose thread: the paper goes flat and the nose turns by itself.
      // Tight thread: the bow bends and it shoots where the nose points at that moment. You only choose WHEN to pull.
      const n = Math.atan2(Math.sin(this.nose), Math.cos(this.nose)), loose = cl(1 - this.T / .37, 0, 1), tq = Math.sqrt(this.tq) * cl(sp / UREF, .7, 1.3); this.tk -= dt; this.age += dt;
      if (loose > .2 && !this.ls) { this.ls = 1; this.side(n); } else if (loose < .06) this.ls = 0;
      let want = this.spin * tq * (loose * 8.5 + (this.tk > 0 ? 3 : 0)); if (act > -.05) want -= Math.sin(n) * .35 * (1 - loose); if (this.el < (act > .05 ? .1 : .2) && act > -.05) want = -n * 2.5;      // close to the roofs the air turns it up again
      if (bend > 0) want += bend * 2.2 * Math.sin(Wind.t * 7.3 + this.a.x); this.om += (want - this.om) * Math.min(1, dt * (act < -.05 ? 12 : 6)); this.nose += this.om * dt; const m = act < -.05 ? .55 - .45 * act : act > .05 || loose > .2 ? 0 : .17; coast = m === 0; ix = Math.sin(this.nose) * m; iy = Math.cos(this.nose) * m;
    }
    {
      const m = Math.hypot(ix, iy), top = (9.5 + (act < 0 ? 4 : act > .2 ? -1.5 : 0)) * sens * this.K.top; let gx, gy; if (real) { gx = ix * top; gy = coast ? -1.3 : iy * top; if (m < .2 && gy > 0) gy = Math.min(gy, (.80 - this.el) * this.d * .5); this.eh = this.el; } else if (m > .12) { gx = ix * top; gy = iy * top; if (Math.abs(iy) > .25) this.eh = this.el; else gy += cl((this.eh - this.el) * this.d * .8, -4, 5); } else if (inp.hold) { if (Math.abs(act) > .05) this.eh = this.el; gx = 0; gy = cl((Math.max(.42, this.eh) - this.el) * this.d * .8, -4, 4); } else { this.eh = this.el; gx = cl((Wind.veer - this.az) * this.d * .35, -4, 4); gy = cl((.68 - this.el) * this.d * .55, -4.5, 4.5); }
      const dive = real && act < -.3 && Math.cos(this.nose) < -.25; if (this.el < .17 && gy < 2 && !dive) gy = 2 + (0.17 - this.el) * 40; if (this.el > .9 && gy > 0) gy *= cl((.98 - this.el) / .08, 0, 1);
      const gain = 3.6 * auth * (this.K.steady ? 1.6 : 1); let fx = this.M * (gx - vx) * gain, fy = this.M * (gy - vy) * gain + this.W * Math.cos(this.el) - Va.dot(eU) * (this.D * sp + .0102 * this.th * this.d * this.U * this.U / 64 / Math.max(sp, 1)); const F = Math.hypot(fx, fy), q = P * sp; const wx = Va.dot(eR), wy = Va.dot(eU);
      const cap = Math.sin(this.tl); let s = 0; if (F > 1e-4) { const dx = fx / F, dy = fy / F, along = wx * dx + wy * dy; s = F / Math.max(.5, q * Math.max(.6, ve)); for (let i = 0; i < 3; i++) { s = cl(s, 0, Math.sin(this.tl)); s = F / Math.max(.4, q * Math.max(.5, ve * Math.sqrt(1 - s * s) + along * s)); } fx = dx * s; fy = dy * s; if (s > cap) { fy = cl(fy, -cap, cap * (Math.abs(ix) > .3 && iy > .3 ? .75 : 1)); const m2 = Math.sqrt(Math.max(.0, cap * cap - fy * fy)); fx = cl(fx, -m2, m2); } }
      const w = 13 * auth; this.tvx += ((fx - this.tx) * w * w - 1.7 * w * this.tvx) * dt; this.tvy += ((fy - this.ty) * w * w - 1.7 * w * this.tvy) * dt; this.tx += this.tvx * dt; this.ty += this.tvy * dt; const tm = Math.hypot(this.tx, this.ty); if (tm > .62) { this.tx *= .62 / tm; this.ty *= .62 / tm; }
      ux = this.tx; uy = this.ty; const nd = inp.hold && Math.abs(inp.nose) > .05 ? inp.nose : Math.atan2(this.tx, this.ty + .16); let e = nd - this.nose; e = Math.atan2(Math.sin(e), Math.cos(e)); if (!real) { this.om += (e * 120 * auth * auth - 17 * auth * this.om) * dt; this.nose += this.om * dt; }
    }
    // ---- forces
    const c = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy)); Nv.copy(eE).multiplyScalar(c).addScaledVector(eR, ux).addScaledVector(eU, uy); this.n.copy(Nv); const vn = Va.dot(Nv);
    Fo.copy(Nv).multiplyScalar(P * (vn > 0 ? 1 : .15) * vn * sp).addScaledVector(Va, this.D * sp); Fo.y -= this.W + .0006 * this.th * this.d; Fo.addScaledVector(Va, .0102 * this.th * this.d * this.U * this.U / 64 / Math.max(sp, 1));      // half the thread's own weight and wind drag hangs on the kite, more with length and thickness
    if (this.drag < 1) Fo.addScaledVector(eR, -this.M * 2.6 * vx).addScaledVector(eU, -this.M * 2.6 * vy);     // crossed threads rub
    const Fr = Fo.dot(eE), taut = this.d >= this.L - .012; this.vel.addScaledVector(Fo, dt / this.M); let vr = this.vel.dot(eE), ten = 0; const v0 = this.v;
    // ---- the thread only ever pulls
    if (act > .02) { const fr = (.5 + .045 * Math.abs(this.v) * this.v + (1 - act) * (6 + 2.2 * Math.max(0, this.v))) / this.R.run; if (taut) { const a = (Fr - fr) / (this.M + REEL * this.R.i); this.v = cl(this.v + a * dt, 0, 13); ten = Math.max(0, Fr - this.M * a); } else this.v = Math.max(0, this.v - (fr / (REEL * this.R.i)) * dt * .25); }
    else { const want = act * 6.6 * this.R.in / (1 + Math.pow(this.N / 110, 2)) * (taut ? 1 : 1.45); this.v += (want - this.v) * Math.min(1, dt * (act < 0 ? 9 : 15)); }
    this.jk *= Math.exp(-dt * 2.2); const sd = this.v > 1.8 ? 1 : this.v < -1.8 ? -1 : 0; if (sd && sd !== this.sd) { if (this.sd) this.jk += 15; this.sd = sd; }   // shock comes from flipping between pull and let out, not from short tugs
     this.L = cl(this.L + this.v * dt, 8, LMAX); if (this.L >= LMAX && this.v > 0 || this.L <= 8) this.v = 0;
    this.pos.addScaledVector(this.vel, dt); eE.copy(this.pos).sub(this.a); let d = eE.length(); eE.multiplyScalar(1 / Math.max(d, 1e-3)); if (d > this.L) { vr = this.vel.dot(eE); if (vr > this.v) { const j = vr - this.v; if (!(act > .02 && taut)) ten = this.M * j / dt; this.vel.addScaledVector(eE, -j); } d = this.L; this.pos.copy(this.a).addScaledVector(eE, d); }
    this.d = d; this.slack = this.L - d; this.az = Math.atan2(eE.x, -eE.z); this.el = Math.asin(cl(eE.y, -1, 1));
    if (this.el < .045) { this.el = .045; this.d = d; this.axes(); this.pos.copy(eE).multiplyScalar(d).add(this.a); if (this.vel.y < 0) this.vel.y = 0; this.vel.multiplyScalar(.96); this.down += dt; } else this.down = Math.max(0, this.down - dt);
    ten = Math.min(ten, 160); this.N += (ten - this.N) * Math.min(1, dt * 14); const ref = Math.pow(Wind.base / UREF, .9) * (.6 + .4 * this.th); this.T += (cl(.197 * Math.pow(Math.max(0, this.N) / ref, .37), 0, 1.3) - this.T) * Math.min(1, dt * 16); this.over = this.T > .98 ? this.over + dt : Math.max(0, this.over - dt * 2);
  }
}

/* ---------- THE CLASH RULE: no dice anywhere ----------
   Wear per second on a thread = the other thread's glass x sawing speed x both tensions x crossing angle x its own heat x position.
   Sawing speed is the real slip between two moving lines, so two threads that both run out still saw each other.
   A still thread is sawn in one spot and loses. From above, kheench bites best. From below, dheel saves you and burns their tight line.
   Heat: rubbing one spot warms it. Hot cotton parts faster and hot glass goes dull. Moving thread carries the heat away.
   Flipping wildly between pull and let out adds shock wear, so random mashing loses. */
export const K = 21;
/** slip speed at the crossing: two lines moving along themselves, crossing at an angle with this sine */
export const slip = (a, b, sin) => Math.sqrt(Math.max(0, a * a + b * b - 2 * a * b * Math.sqrt(Math.max(0, 1 - sin * sin))));
/** pos: +1 the attacker's thread is on top, 0 level, -1 it is underneath */
export function wear(vic, att, pos, sin = .8) {
  const pv = cl(-vic.v / 4, 0, 1), rv = cl(vic.v / 3.2, 0, 1), ra = cl(att.v / 3.2, 0, 1), pa = cl(-att.v / 4, 0, 1), still = cl(1 - Math.abs(vic.v) / 2, 0, 1), mv = cl(Math.abs(att.v) / 2, 0, 1), up = cl(pos, 0, 1), dn = cl(-pos, 0, 1);
  const saw = .12 + slip(vic.v, att.v, sin) / 8, spread = 1 / (1 + .07 * Math.abs(vic.v)), jerk = 1 + Math.min(1, .05 * Math.max(0, (vic.jk || 0) - 8));
  const read = 1 + STILL * still * mv + DHEEL * pv * ra * (1 - .72 * up + .3 * dn) + BOTH * rv * ra + KHEENCH * rv * pa * (.6 + .4 * up - .4 * dn), edge = att.pf ? 1 + .36 * cl(att.v * att.pf / 3.2, 0, 1) : 1;      // pf: dori made for one direction
  const hot = (1 + .6 * (vic.heat || 0)) * (1 - .25 * (att.heat || 0)), cross = .7 + .375 * sin, high = 1 + up * (.18 + .30 * pa);      // steep crossings bite, kheench from above bites most
  return K * att.coat * edge * saw * (.34 + vic.T) * (.05 + 1.25 * att.T) * spread * jerk * read * hot * cross * high;
}
const STILL = 1.1, DHEEL = 5, KHEENCH = .8, BOTH = 3;
/** friction heat at the contact, 0 cool to about 1 smoking */
export function rub(f, rate, dt) { const v = Math.abs(f.v), stay = 1 / (1 + v * v / 2.5); f.heat = cl(f.heat + (stay * rate / 5 * (.35 + f.T) * .8 - f.heat * (.22 + .4 * v)) * dt, 0, 1); }
/** sine of the angle at which two threads cross */
export function crossing(A, B) { const ax = A.pos.x - A.a.x, ay = A.pos.y - A.a.y, az = A.pos.z - A.a.z, bx = B.pos.x - B.a.x, by = B.pos.y - B.a.y, bz = B.pos.z - B.a.z, d = (ax * bx + ay * by + az * bz) / Math.max(1e-3, Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)); return Math.sqrt(Math.max(0, 1 - d * d)); }
/** closest points of hand->kite segments */
export function closest(A, B, o) {
  const p = A.a, q = A.pos, r = B.a, u = B.pos, ax = q.x - p.x, ay = q.y - p.y, az = q.z - p.z, bx = u.x - r.x, by = u.y - r.y, bz = u.z - r.z, rx = p.x - r.x, ry = p.y - r.y, rz = p.z - r.z;
  const a = ax * ax + ay * ay + az * az, e = bx * bx + by * by + bz * bz, f = bx * rx + by * ry + bz * rz, c = ax * rx + ay * ry + az * rz, b = ax * bx + ay * by + az * bz, den = a * e - b * b;
  let s = den > 1e-6 ? cl((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e; if (t < 0) { t = 0; s = cl(-c / a, 0, 1); } else if (t > 1) { t = 1; s = cl((b - c) / a, 0, 1); }
  o.s = s; o.t = t; if (!o.p) { o.p = V(0, 0, 0); o.q = V(0, 0, 0); } o.p.set(p.x + ax * s, p.y + ay * s, p.z + az * s); o.q.set(r.x + bx * t, r.y + by * t, r.z + bz * t); o.d = o.p.distanceTo(o.q); return o;
}
/** put the kite mesh in the sky: face square to the real air load, nose where it is really pointing */
const X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
export function pose(mesh, f, dt, wob) {
  const n = f.nose + wob, c = Math.cos(f.el), s = Math.sin(f.el), C = Math.cos(f.az), S = Math.sin(f.az), sn = Math.sin(n), cn = Math.cos(n); Z.copy(f.n).multiplyScalar(-1); Z.y -= .10; Z.normalize();
  Y.set(C * sn - S * s * cn, c * cn, S * sn + C * s * cn); Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.copy(Y).cross(Z); M.makeBasis(X, Y, Z); Q.setFromRotationMatrix(M);
  mesh.quaternion.slerp(Q, Math.min(1, dt * 22)); mesh.position.lerpVectors(f.prev, f.pos, f.alpha); mesh.scale.setScalar(3.1 * (mesh.size || 1) * (1 + f.d / 130)); if (mesh.bow) mesh.bow.value += (.42 * f.T - .16 - mesh.bow.value) * Math.min(1, dt * 10); mesh.flap.value += dt * (.55 + (f.U || 8) * .055 + f.T * .5); mesh.str.value = 1.7 - f.T * .75 + (f.slack > .3 ? .7 : 0);
}

/* ---------- reading the fight ---------- */
const WISH = { '-1': { v: -4.8, T: .93 }, 0: { v: 0, T: .64 }, 1: { v: 3.2, T: .21 } };
/** Best move against what the other side is doing right now. Rivals use it, and so does the on-screen hint.
 *  self.minL = distance to the crossing: pull in past it and the lines come apart. up: +1 when self's line is on top, -1 underneath. */
export function best(self, other, up) {
  let b = 0, bs = -1e9; const s = { coat: self.coat, pf: self.pf };
  for (const a of [-1, 0, 1]) { if (a < 0 && self.L < Math.max(LMIN, self.minL || 0) + 3 || a > 0 && self.L > LMAX - 6) continue; s.heat = (self.heat || 0) * (a ? .4 : 1); s.v = WISH[a].v; s.T = WISH[a].T; const sc = wear(other, s, up) / other.max - 1.05 * wear(s, other, -up) / self.max + (a === sg(self.act) ? .004 : 0); if (sc > bs) { bs = sc; b = a; } }
  return b;
}
export const sg = a => a < -.2 ? -1 : a > .2 ? 1 : 0;
/** A rival's choice during a clash. Skill = how often it reads the fight correctly and how fast. rnd is only used for choices, never for the cut. */
export function think(b, other, up, dt, skill, rnd = Math.random) {
  b.thinkT -= dt; if (b.thinkT < 0) { b.thinkT = .95 - skill * .55 + rnd() * .4; b.want = rnd() < .22 + skill * .7 ? best(b, other, up) : [0, -1, -1, 1, -1][rnd() * 5 | 0]; }
  return b.want < 0 && b.L < (b.minL || 0) + 2.5 ? 1 : b.want;
}
/** steer a flyer's kite towards a point in the sky */
export function steerTo(f, x, y, z, out) { const dx = x - f.a.x, dy = y - f.a.y, dz = z - f.a.z, L = Math.max(1, Math.hypot(dx, dy, dz)), el = Math.asin(cl(dy / L, -1, 1)), az = Math.atan2(dx, -dz), da = (cl(az, -.98, .98) - f.az) * Math.cos(f.el), de = cl(el, .14, .9) - f.el, m = Math.hypot(da, de), k = cl(m * f.d / 5, .13, 1); out.x = m > .002 ? da / m * k : 0; out.y = m > .002 ? de / m * k : 0; out.L = L; out.e = m * f.d; return out; }
/** aim so that my thread passes through a point s of the way up the other thread */
export function aimAt(f, o, s, c, out) { let x = o.a.x + (o.pos.x - o.a.x) * s, y = o.a.y + (o.pos.y - o.a.y) * s, z = o.a.z + (o.pos.z - o.a.z) * s; if (c) { x += (c.x - x) * .35; y += (c.y - y) * .35; z += (c.z - z) * .35; } const dx = x - f.a.x, dy = y - f.a.y, dz = z - f.a.z, L = Math.hypot(dx, dy, dz) || 1, k = (L + 13) / L; return steerTo(f, f.a.x + dx * k, f.a.y + dy * k, f.a.z + dz * k, out); }

const tm = {};
export function touching(me, b, reach) { closest(me, b, tm); return tm.d < reach && tm.s > .16 && tm.s < .985 && tm.t > .16 && tm.t < .985; }
export function newClash(me, b) { closest(me, b, tm); tm.p.add(tm.q).multiplyScalar(.5); b.thinkT = .5; b.want = 0; return { b, t: 0, apart: 0, dy: 0, c: tm.p.clone(), pc: tm.p.clone(), up: 0, log: new Float64Array(9), bLog: new Float64Array(9), hp0: me.hp / me.max, rate: 0, dm: 0, db: 0, s: tm.s, q: tm.t }; }
/** one slice of a clash. Returns 'win' | 'lose' | 'apart' | null. Pure arithmetic: same flight, same cut. */
export function clashStep(k, me, dt) {
  const b = k.b; closest(me, b, tm); k.t += dt; k.dy += (tm.p.y - tm.q.y - k.dy) * Math.min(1, dt * 5); if (Math.abs(k.dy) > (k.up ? .15 : .35) || k.t < .1) k.up = Math.sign(k.t < .1 ? tm.p.y - tm.q.y : k.dy); k.pc.copy(k.c); { const g = Math.min(tm.d, 3) * 5 * dt / Math.max(.01, tm.d), dx = (tm.q.x - tm.p.x) * g, dy = (tm.q.y - tm.p.y) * g, dz = (tm.q.z - tm.p.z) * g; me.vel.x += dx; me.vel.y += dy; me.vel.z += dz; if (!b.remote) { b.vel.x -= dx; b.vel.y -= dy; b.vel.z -= dz; } }      // crossed threads lean on each other and stay together
  k.c.lerp(tm.p.add(tm.q).multiplyScalar(.5), Math.min(1, dt * 8)); k.s = tm.s; k.q = tm.t; me.minL = tm.s * me.d; b.minL = tm.t * b.d; me.drag = b.drag = .42; k.gap = tm.d; k.apart = tm.d > 4 || tm.s > .995 || tm.t > .995 ? k.apart + dt : 0;
  k.sin = crossing(me, b); const near = cl(1.6 - tm.d * .4, 0, 1); k.rate = slip(me.v, b.v, k.sin) * near; rub(me, k.rate, dt); rub(b, k.rate, dt); k.dm = wear(me, b, -k.up, k.sin) * near; k.db = wear(b, me, k.up, k.sin) * near; k.top = (k.top || 0) + k.up * dt; me.hp -= k.dm * dt; const i = sg(me.act) + 1, j = sg(b.act) + 1; k.log[i * 3 + j] += k.dm * dt; if (!b.remote) { b.hp -= k.db * dt; k.bLog[j * 3 + i] += k.db * dt; }
  return !b.remote && b.hp <= 0 ? 'win' : me.hp <= 0 ? 'lose' : k.apart > .5 ? 'apart' : null;
}
