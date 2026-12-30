import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Sky } from './sky.js';
import { World, SPOTS, FL, shared, rng, patch, merge, T as TM } from './world.js';
import { KiteMesh, Thread, Flyer, Wind, DESIGNS, THREADS, drawDesign, wear, closest, pose, best, think, sg, steerTo, aimAt, touching, newClash, clashStep } from './kite.js';
import { STAGES } from './stages.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z), cl = (x, a, b) => Math.min(b, Math.max(a, x)), wait = () => new Promise(r => setTimeout(r, 0));
const NAMES = ['Jignesh', 'Mehul', 'Kinjal', 'Bhavesh', 'Riya', 'Chirag', 'Hetal', 'Nirav', 'Pooja', 'Dhruv', 'Falguni', 'Vivek'];

/* ---------- saved progress ---------- */
const KEY = 'patang-pench-1', save = Object.assign({ open: 1, best: {}, tries: {}, cuts: 0, loot: 0, design: 0, thread: 0, pro: false, music: true, mute: false, q: '', hints: true, vib: true, sens: 1, streak: 0, name: '' }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
save.open = cl(save.open | 0, 1, STAGES.length); save.design = cl(save.design | 0, 0, DESIGNS.length - 1); save.thread = cl(save.thread | 0, 0, THREADS.length - 1);
save.sens = cl(+save.sens || 1, .6, 1.6);
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let vibT = 0;
function buzz(p, gap = 0) { if (!save.vib) return; const n = performance.now(); if (gap && n - vibT < gap) return; vibT = n; try { navigator.vibrate?.(p); } catch {} }

/* ---------- renderer ---------- */
const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
const Q = { low: { pr: 1, sky: 1024, skySteps: 30, strips: 10, shadow: 1024, samples: 0, bloom: false, rays: 0, city: 210, aniso: 2 }, medium: { pr: 1.5, sky: 2048, skySteps: 42, strips: 20, shadow: 2048, samples: 4, bloom: true, rays: 0, city: 300, aniso: 4 }, high: { pr: 2, sky: 3072, skySteps: 64, strips: 36, shadow: 4096, samples: 4, bloom: true, rays: 20, city: 380, aniso: 8 } };
const qn = Q[save.q] ? save.q : 'medium', q = Q[qn], cv = $('cv');
let glErr = ''; cv.addEventListener('webglcontextcreationerror', e => { glErr = e.statusMessage || glErr; });
let renderer; for (const o of [{ powerPreference: 'high-performance' }, {}, { precision: 'mediump' }]) { if (renderer) break; try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, ...o }); } catch {} }
if (!renderer) { $('lt').innerHTML = 'This browser would not start 3D graphics.<br>Quit the browser completely (Cmd+Q on Mac), open it again and reload this page. If that does not help, try Safari, Edge or Firefox.<br><small id="glE"></small>'; $('glE').textContent = glErr ? 'Details: ' + glErr.slice(0, 200) : ''; throw new Error('WebGL 2 is not available'); }
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').hidden = false; $('lt').innerHTML = 'The graphics card stopped responding. <button type="button" class="btn main" id="reG">Reload with lighter graphics</button>'; $('reG').onclick = () => { save.q = 'low'; store(); location.reload(); }; });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .08, 4000); scene.add(cam); cam.rotation.order = 'YXZ';
const sun = new THREE.DirectionalLight(0xffffff, 4); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 460 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .09; scene.add(sun, sun.target);
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.samples }), comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, cam));
let bloom; if (q.bloom) { bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .2, .7, 1.35); comp.addPass(bloom); }
// final grade: sun shafts, exposure, ACES film curve, vignette, fine grain
const fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uE: { value: 1 }, uSunP: { value: new THREE.Vector3() }, uRay: { value: 0 }, uT: { value: 0 }, uHurt: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uE,uRay,uT,uHurt; uniform vec3 uSunP; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
  void main(){ vec3 c=max(texture2D(tDiffuse,vUv).rgb,vec3(0.)); ${q.rays ? `if(uRay>.001){ vec2 s=(uSunP.xy-vUv)/${q.rays}.*.62; vec2 p=vUv+s*h(vUv*917.); vec3 r=vec3(0.); float w=1.; for(int i=0;i<${q.rays};i++){ vec3 t=textureLod(tDiffuse,clamp(p,.001,.999),0.).rgb; r+=max(vec3(0.),min(t,vec3(5.))-1.05)*w; w*=.93; p+=s; } c+=r/${q.rays}.*uRay; }` : ''}
  c*=uE*1.55; c=aces(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.12); c=mix(c,c*c*(3.-2.*c),.18); c=clamp(c,0.,1.); c=mix(12.92*c,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); vec2 u=vUv-.5; c*=1.-dot(u,u)*.42; c=mix(c,c*vec3(1.1,.55,.5),clamp(uHurt*dot(u,u)*2.4,0.,1.)); c+=(h(vUv*vec2(1311.,977.)+uT)-.5)*.018; gl_FragColor=vec4(c,1.); }` }); comp.addPass(fin);
let W = 1, H = 1, scale = 1, fov0 = 61, kick = 0;
function size() { const b = $('app').getBoundingClientRect(); W = Math.max(2, b.width | 0); H = Math.max(2, b.height | 0); const pr = Math.min(devicePixelRatio || 1, q.pr) * scale; renderer.setPixelRatio(pr); renderer.setSize(W, H, false); comp.setPixelRatio(pr); comp.setSize(W, H); cam.aspect = W / H; fov0 = W / H < .8 ? 76 : W / H < 1.25 ? 68 : 61; cam.fov = fov0; cam.updateProjectionMatrix(); Thread.res.value.set(W * pr, H * pr); }
const ro = new ResizeObserver(size); ro.observe($('app'));

/* ---------- things that live in the sky ---------- */
const sky = new Sky(renderer, q); scene.add(sky.mesh); const world = new World(renderer, q); scene.add(world.group); const snd = new Sound(); snd.music = save.music; snd.on = !save.mute;
const extras = new THREE.Group(); scene.add(extras); let skyKites, birds, lanterns; const fw = { n: 1400, i: 0, t: 2 };
function buildExtras() {
  const r = rng(77);
  { const s = new THREE.Shape([[0, .5], [.55, .02], [0, -.5], [-.55, .02]].map(p => new THREE.Vector2(...p))), g = new THREE.ShapeGeometry(s), n = 150; skyKites = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .7 }), { vBegin: 'transformed+=vec3(sin(uTime*.31+instanceMatrix[3].x),cos(uTime*.27+instanceMatrix[3].z)*.8,0.)*1.7;', fOut: 'outgoingLight+=diffuseColor.rgb*uSunC*.35*(1.-uNight);' }), n);
    const cs = ['#e8265f', '#f6b51e', '#fbf3e4', '#1f8fc4', '#d8391f', '#3f9c3a', '#7a2f9c', '#111']; for (let i = 0; i < n; i++) { const a = r.r(-1.2, 1.2), R = r.r(120, 620), e = r.r(.10, .62); skyKites.setMatrixAt(i, TM(Math.sin(a) * R * Math.cos(e), 14 + Math.sin(e) * R, -Math.cos(a) * R * Math.cos(e), r.r(-.5, .5), -a, r.r(-.7, .7), r.r(2.2, 3.4))); skyKites.setColorAt(i, new THREE.Color(r.p(cs))); } skyKites.frustumCulled = false; extras.add(skyKites); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .12, 0, 0, -.16, -.5, 0, -.02, 0, 0, .12, .5, 0, -.02, 0, 0, -.16], 3)); g.computeVertexNormals();
    birds = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uNight: shared.uNight }, vertexShader: 'uniform float uTime; void main(){ vec3 p=position; float id=instanceMatrix[3].x; p.y+=abs(p.x)*sin(uTime*(9.+fract(id)*3.)+id)*.9; vec3 c=instanceMatrix[3].xyz; float a=uTime*.10+id*.004; p=mat3(cos(a),0.,sin(a),0.,1.,0.,-sin(a),0.,cos(a))*p; c=vec3(cos(a)*70.+c.x*.5,c.y+sin(uTime*.6+id)*2.,-sin(a)*46.+c.z); gl_Position=projectionMatrix*viewMatrix*vec4(p*1.2+c,1.); }', fragmentShader: 'uniform float uNight; void main(){ gl_FragColor=vec4(vec3(.05,.05,.06)*(1.-uNight*.6),1.); }' }), 34); for (let i = 0; i < 34; i++) birds.setMatrixAt(i, TM(r.r(-30, 30), r.r(30, 48), r.r(-130, -96))); birds.frustumCulled = false; extras.add(birds); }
  { const L = [], n = 13; for (let i = 0; i < n; i++) { const a = r.r(-.85, .85), R = r.r(60, 260), x = Math.sin(a) * R, z = -Math.cos(a) * R, e = r.r(.5, .85), az = r.r(-.2, .2), k = 5 + (r() * 5 | 0); for (let j = 0; j < k; j++) { const s = 16 + j * 5.2; L.push(TM(x + Math.sin(az) * s, 14 + s * Math.sin(e), z - s * Math.cos(e), 0, r() * 3, 0, r.r(.8, 1.05))); } }
    const g = new THREE.CylinderGeometry(.30, .22, .62, 8, 3, true); lanterns = new THREE.InstancedMesh(g, patch(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), { vHead: 'varying float vY;', vBegin: 'vY=position.y; transformed.x+=sin(uTime*1.3+instanceMatrix[3].y)*.35;', fHead: 'varying float vY;', fOut: 'outgoingLight=mix(vec3(4.6,2.1,.62),vec3(1.5,.38,.09),smoothstep(-.3,.3,vY));' }), L.length); L.forEach((m, i) => lanterns.setMatrixAt(i, m)); lanterns.frustumCulled = false; extras.add(lanterns); }
  { const g = new THREE.BufferGeometry(); fw.p = new Float32Array(fw.n * 3); fw.v = new Float32Array(fw.n * 3); fw.c = new Float32Array(fw.n * 4); g.setAttribute('position', new THREE.BufferAttribute(fw.p, 3)); g.setAttribute('c4', new THREE.BufferAttribute(fw.c, 4));
    fw.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 c4; varying vec4 c; void main(){ c=c4; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=c.a<=0.?vec4(2.,2.,2.,1.):projectionMatrix*q; gl_PointSize=clamp(900./-q.z,2.,14.); }', fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c.rgb*c.a*pow(max(0.,1.-d),2.)*4.,1.); }' })); fw.m.frustumCulled = false; extras.add(fw.m); }
}
function burst(x, y, z, n, sp, col, life = 1.8) { for (let k = 0; k < n; k++) { const i = fw.i = (fw.i + 1) % fw.n, a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = sp * (.75 + .25 * Math.random()), w = Math.sqrt(1 - u * u); fw.p.set([x, y, z], i * 3); fw.v.set([Math.cos(a) * w * s, u * s, Math.sin(a) * w * s], i * 3); fw.c.set([...col, life], i * 4); } }
function fireworks(dt, night, playing) {
  if (night) { fw.t -= dt; if (fw.t < 0) { fw.t = .7 + Math.random() * 2.6; const a = (Math.random() - .5) * 1.5, R = 190 + Math.random() * 240, c = [[1, .5, .15], [1, .2, .3], [.35, .8, 1], [.5, 1, .45], [1, .85, .5]][Math.random() * 5 | 0]; burst(Math.sin(a) * R, 62 + Math.random() * 70, -Math.cos(a) * R, 110, 24, c); snd.boom(playing ? .5 : .25); } }
  for (let i = 0; i < fw.n; i++) if (fw.c[i * 4 + 3] > 0) { const j = i * 3, k = 1 - dt * 1.1; fw.v[j] *= k; fw.v[j + 1] = fw.v[j + 1] * k - 5 * dt; fw.v[j + 2] *= k; fw.p[j] += fw.v[j] * dt; fw.p[j + 1] += fw.v[j + 1] * dt; fw.p[j + 2] += fw.v[j + 2] * dt; fw.c[i * 4 + 3] = Math.max(0, fw.c[i * 4 + 3] - dt); }
  fw.m.geometry.attributes.position.needsUpdate = fw.m.geometry.attributes.c4.needsUpdate = true;
}
// the reel (firki) you hold
const firki = new THREE.Group(); {
  const g = [], R = Math.PI / 2; g.push([new THREE.CylinderGeometry(.016, .016, .50, 12), TM(0, 0, 0, 0, 0, R), '#a9713a']); for (const s of [-1, 1]) g.push([new THREE.CylinderGeometry(.078, .078, .012, 28), TM(s * .085, 0, 0, 0, 0, R), '#d8345f'], [new THREE.CylinderGeometry(.056, .056, .014, 28), TM(s * .086, 0, 0, 0, 0, R), '#f6b51e'], [new THREE.CylinderGeometry(.021, .017, .10, 12), TM(s * .215, 0, 0, 0, 0, R), '#6b3f1d']);
  g.push([new THREE.CylinderGeometry(.052, .052, .16, 24), TM(0, 0, 0, 0, 0, R), '#f4a3bd']); for (let i = 0; i < 13; i++) g.push([new THREE.TorusGeometry(.0525, .0032, 6, 26), TM(-.074 + i * .0123, 0, 0, 0, R, 0), i % 2 ? '#e8648d' : '#ffd0de']);
  const m = new THREE.Mesh(merge(g), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 }))); firki.spin = m; firki.add(m); firki.position.set(.02, -.40, -.78); firki.rotation.set(.1, .16, .05); firki.visible = false; cam.add(firki); }

/* ---------- game state ---------- */
const G = { mode: 'load', stage: 0, kind: 'stage', st: STAGES[0], cuts: 0, lives: 3, loot: 0, spot: 0, look: { x: 0, y: 0, hold: 0 }, me: null, bots: [], drift: [], clash: null, t: 0, wind: { s: 1, g: 0 }, hurt: 0, shoutT: 0, camAz: 0, camEl: .2, net: null, slow: 0, combo: 0, acc: 0, puff: 0 };
const anchorOf = i => V(SPOTS[i].x, SPOTS[i].f * FL + 1.28, SPOTS[i].z + .6);
function mk(flyer, design, color, name) { const m = new KiteMesh(design), l = new Thread(color); scene.add(m, l); return Object.assign(flyer, { mesh: m, line: l, name, design, C: V(0, 0, 0), ms: .7 }); }
function drop(o) { if (!o) return; scene.remove(o.mesh, o.line); o.mesh.mat.dispose(); o.line.geometry.dispose(); o.line.material.dispose(); if (o.tag) o.tag.remove(); }
function newMe() { const th = THREADS[save.thread]; G.me = mk(new Flyer(anchorOf(G.spot), th.coat, th.hp), save.design, '#ff5c93', 'You'); G.me.reset(15, .4, 0); G.me.fresh = 4.5; }
function tag(name) { const d = document.createElement('div'); d.className = 'tag'; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = name; d.append(b, s); $('tags').append(d); return d; }
let nameI = 0;
function newBot() {
  const st = G.st, me = anchorOf(G.spot), used = G.bots.map(b => b.roof);
  // a kite can only fly downwind of its roof, so rivals must stand where their line can really reach yours
  const near = world.roofs.filter(o => Math.abs(o.x - me.x) > 9 && o.y > 5.5 && o.y < me.y + 4 && !used.includes(o) && !SPOTS.some(s => Math.hypot(o.x - s.x, o.z - s.z) < 7)), fit = (w, m) => near.filter(o => { const dx = Math.abs(o.x - me.x), dz = o.z - me.z; return dx < w && dz < 38 && dz > dx * .95 - m; }), c = fit(46, 23).length > 5 ? fit(46, 23) : fit(60, 28);
  const left = G.bots.filter(b => b.a.x < me.x).length <= G.bots.length / 2, side = c.filter(o => (o.x < me.x) === left), l = side.length ? side : c, o = l[Math.random() * l.length | 0] || { x: me.x + 24, y: 10, z: me.z + 4 };
  let d = Math.random() * DESIGNS.length | 0; if (d === save.design) d = (d + 1) % DESIGNS.length;
  const b = mk(new Flyer(V(o.x, o.y + 1.5, o.z), st.coat, st.hp), d, ['#ffffff', '#ffe08a', '#b8f0ff', '#d6ffb8'][nameI % 4], NAMES[nameI++ % NAMES.length]); b.roof = o; b.reset(20, .5, 0); b.launch = 2 + Math.random(); b.cool = st.every * (.6 + Math.random() * .8) + (G.first ? 2 : 0); b.wt = 0; b.goal = V(o.x, o.y + 30, o.z - 45); b.st = 'fly'; b.thinkT = 0; b.want = 0; b.tag = tag(b.name); G.bots.push(b); return b;
}
const inpB = {}, tmp = {};
/** Rivals fly the same paper, the same wind and the same thread as you. They only decide where to point it. */
function brain(b, dt) {
  const me = G.me, st = G.st, c = G.clash; if (c && c.b === b) { aimAt(b, me, .72, c.c, inpB); return think(b, me, -c.up, dt, st.skill); }
  b.cool -= dt; const free = me && !me.dead && me.fresh <= 0 && !c && !G.bots.some(o => o !== b && o.st === 'go'); if (b.st === 'clash') b.st = 'fly';
  if (b.st === 'fly') { b.wt -= dt; if (b.wt < 0) { b.wt = 4 + Math.random() * 4; const z = Wind.veer + (Math.random() - .5) * .9, e = .38 + Math.random() * .30, L = 46 + Math.random() * 38; b.goal.set(b.a.x + Math.sin(z) * Math.cos(e) * L, b.a.y + Math.sin(e) * L, b.a.z - Math.cos(z) * Math.cos(e) * L); } if (b.cool < 0 && free && b.launch <= 0) { b.st = 'go'; b.go = 18; } }
  if (b.st === 'go') { b.go -= dt; if (!free || b.go < 0) { b.st = 'fly'; b.wt = 0; b.cool = st.every * (.6 + Math.random() * .5); } else { aimAt(b, me, .74, null, inpB); return cl((inpB.L - b.L) / 5, -1, 1); } }
  steerTo(b, b.goal.x, b.goal.y, b.goal.z, inpB); inpB.x *= .55; inpB.y *= .55; const dl = inpB.L - b.L; return Math.abs(dl) < 3 ? 0 : cl(dl / 12, -.7, .7);
}

/* ---------- input ---------- */
const inp = { x: 0, y: 0, pull: 0, rel: 0, wheel: 0 }, pad = { x: 0, y: 0, act: 0, b: [] }, keys = {}; let stickId = null, lookId = null, lx = 0, ly = 0;
const KM = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'u', w: 'u', ArrowDown: 'n', s: 'n', ' ': 'p', j: 'p', Shift: 'o', k: 'o' }, kk = e => e.key.length === 1 ? e.key.toLowerCase() : e.key;
const letGo = () => { for (const k in keys) keys[k] = false; inp.pull = inp.rel = inp.wheel = 0; inp.x = inp.y = 0; };
addEventListener('keydown', e => { if (!e.key || e.target.matches?.('input')) return; const k = kk(e), live = G.mode === 'play' && $('pauseP').hidden; if (live && KM[k]) { keys[KM[k]] = true; e.preventDefault(); } if (e.repeat || e.ctrlKey || e.metaKey) return;
  if (live) { if (k === '1') shout('kai'); if (k === '2') shout('lapet'); if (k === 'p' || k === 'Escape') pause(); if (k === 'c') G.look.x = G.look.y = 0; if (k === 'v') moveSpot(); } else if ((k === 'p' || k === 'Escape') && !$('pauseP').hidden) resume(); if (k === 'm') toggleMute(); });
addEventListener('keyup', e => { const k = e.key && KM[kk(e)]; if (k) { if (G.mode === 'play') e.preventDefault(); keys[k] = false; } }); addEventListener('blur', letGo);
// press for a firm pull, slide up for full force, slide down to ease off
const hold = (id, k) => { const b = $(id); let y0 = 0, pid = null; const set = v => { inp[k] = v; b.style.setProperty('--f', v); }, up = e => { if (e.pointerId === pid) { pid = null; set(0); } }; b.addEventListener('pointerdown', e => { e.preventDefault(); pid = e.pointerId; y0 = e.clientY; try { b.setPointerCapture(e.pointerId); } catch {} set(.85); buzz(8); }); b.addEventListener('pointermove', e => { if (e.pointerId === pid) set(cl(.85 - (e.clientY - y0) / 110, .25, 1)); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up); b.addEventListener('contextmenu', e => e.preventDefault()); }; hold('pull', 'pull'); hold('rel', 'rel');
cv.addEventListener('wheel', e => { e.preventDefault(); if (G.mode === 'play' && !e.ctrlKey) inp.wheel = cl(inp.wheel - Math.sign(e.deltaY) * Math.min(.75, .25 + Math.abs(e.deltaY) / 160), -1, 1); }, { passive: false });
function gamepad() { let g = null; try { for (const q of navigator.getGamepads?.() || []) if (q && q.connected) { g = q; break; } } catch {} if (!g) { pad.x = pad.y = pad.act = 0; return; } const dz = v => Math.abs(v) < .16 ? 0 : v, v = i => g.buttons[i]?.value || 0, hit = i => { const on = v(i) > .5, h = on && !pad.b[i]; pad.b[i] = on; return h; }; pad.x = dz(g.axes[0] || 0); pad.y = -dz(g.axes[1] || 0); pad.act = v(6) - v(7); const s = hit(9), a = hit(0), l = hit(1); if (G.mode === 'play' && $('pauseP').hidden) { if (a) shout('kai'); if (l) shout('lapet'); if (s) pause(); } else if (s && !$('pauseP').hidden) resume(); }
{ const s = $('stick'), n = $('nub'); const mv = e => { const r = s.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } inp.x = x; inp.y = -y; n.style.transform = `translate(${x * R * .62}px,${y * R * .62}px)`; }, up = e => { if (e.pointerId !== stickId) return; stickId = null; inp.x = inp.y = 0; n.style.transform = ''; };
  s.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; try { s.setPointerCapture(e.pointerId); } catch {} mv(e); }); s.addEventListener('pointermove', e => e.pointerId === stickId && mv(e)); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(t, up); }
cv.addEventListener('pointerdown', e => { if (lookId !== null) return; lookId = e.pointerId; lx = e.clientX; ly = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; const k = 1.5 / Math.min(W, H); G.look.x = cl(G.look.x + (e.clientX - lx) * k, -2.6, 2.6); G.look.y = cl(G.look.y + (e.clientY - ly) * k, -.9, .7); G.look.hold = 1.6; lx = e.clientX; ly = e.clientY; });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, e => { if (e.pointerId === lookId) lookId = null; });
function control() { if (!$('pauseP').hidden || !$('setP').hidden || !$('help').hidden) return { x: 0, y: 0, act: 0 }; let x = inp.x + pad.x, y = inp.y + pad.y; if (keys.l) x -= 1; if (keys.r) x += 1; if (keys.u) y += 1; if (keys.n) y -= 1; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } const p = keys.p ? 1 : inp.pull, o = keys.o ? 1 : inp.rel; let a = o - p + pad.act; if (Math.abs(a) < .05) a = Math.abs(inp.wheel) > .12 ? inp.wheel : 0; return { x, y, act: cl(a, -1, 1) }; }

/* ---------- simulation ---------- */
const doing = a => ['pulling', 'holding still', 'letting line run'][sg(a) + 1];
function toast(txt, cls = '', ms = 1700) { const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = txt; $('toasts').append(d); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), ms); }
function fall(f, mine, end) { G.drift.push({ mesh: f.mesh, line: f.line, p: f.pos.clone(), v: f.vel.clone().multiplyScalar(.25).add(V(0, 1.5, -2)), t: 0, spin: Math.random() < .5 ? -1 : 1, mine, tail: Array.from({ length: 30 }, (_, i) => f.pos.clone().lerp(end || f.a, i / 29 * (end ? 1 : .4))) }); if (f.tag) { f.tag.remove(); f.tag = null; } }
/** plain-language reason for a cut, read from the wear log */
function why(c, won) {
  const L = won ? c.bLog : c.log, tot = L.hold + L.pull + L.rel || 1, nm = c.b.name, pc = Math.round(L.hold / tot * 100);
  const s = won ? [[L.hold / tot, `${nm} held still, so your line sawed one spot of their thread. ${pc}% of the wear came that way.`], [L.pull / tot, `${nm} pulled tight while your line kept moving. Tight thread cuts easier.`], [L.rel / tot * .9, `You kept your line tight and moving while ${nm} let theirs go slack.`]]
    : [[L.hold / tot, `You held still, so ${nm} sawed one spot of your thread. ${pc}% of the wear came that way.`], [L.pull / tot, `You kept pulling while ${nm}'s line was running. Tight thread cuts easier. Let line run instead.`], [L.rel / tot * .9, 'You let line out for too long. Slack thread stops cutting back, so mix in a pull.']];
  if (!won && c.hp0 < .55) s.push([.7, 'Your thread was already worn from the last fight. Give it a few seconds to recover.']); s.sort((a, b) => b[0] - a[0]); return s[0][1];
}
function endClash(apart) { const c = G.clash; if (!c) return; G.clash = null; $('clash').hidden = true; if (G.me) { G.me.drag = 1; G.me.minL = 0; } c.b.drag = 1; c.b.minL = 0; if (!c.b.remote) c.b.st = 'fly'; const rest = 5.5 - G.st.skill * 2; for (const b of G.bots) if (!b.remote) b.cool = Math.max(b.cool, rest + Math.random() * 1.5); if (apart) c.b.cool += 1.5; }
const wv = V(0, 0, 0);
function sim(dt) {
  const me = G.me, st = G.st; G.t += dt; Wind.step(dt);
  const c = control(); if (me && !me.dead) {
    const was = me.slack; me.fresh -= dt; me.step(dt, c, c.act, save.pro, save.sens); G.wind.s = me.U; G.wind.g = me.g; if (was > .35 && me.slack < .05) { snd.twang(cl(me.T + .3, .4, 1)); buzz(14); } if (!G.clash) me.hp = Math.min(me.max, me.hp + dt * me.max * .09);
    if ((G.puff -= dt) < 0 && me.g < .60 && Wind.gust(me.pos.x, me.pos.z, 1.5 * Wind.base) > .74) { G.puff = 7; G.warn = 1.6; snd.whoosh(cl(Wind.base / 9, .6, 1)); }
    if (me.down > 1.5 && !G.clash) { const hp = me.hp; me.reset(15, .4, 0); me.hp = hp; me.fresh = 3; toast('Off the roof and up again'); }
    if (me.over > 1.3) { me.hp -= dt * 7; if (me.hp <= 0) lose(G.clash, true); } }
  for (const b of [...G.bots]) { if (b.remote) { remoteStep(b, dt); continue; } const o = brain(b, dt); b.step(dt, inpB, o, false); if (b.down > 1.5) { const hp = b.hp; b.reset(18, .45, 0); b.hp = hp; b.st = 'fly'; } if (!(G.clash && G.clash.b === b)) b.hp = Math.min(b.max, b.hp + dt * b.max * .055); }
  if (me && !me.dead && me.launch <= 0) {            // thread against thread
    if (!G.clash) { const reach = st.skill < .4 ? 5 : 3.4; for (const b of G.bots) if (b.launch <= 0 && !b.off && touching(me, b, reach)) { G.clash = newClash(me, b); b.st = 'clash'; $('clash').hidden = false; $('foe').textContent = b.name; snd.tap(); buzz([20, 30, 20]); toast('Pench!', 'hot', 1100); break; } }
    const k = G.clash; if (k) { const res = clashStep(k, me, dt); me.ms = k.s; k.b.ms = k.q; me.C.copy(k.c); if (Math.random() < dt * k.rate * 1.4) burst(k.c.x, k.c.y, k.c.z, 2, 3, [1, .75, .5], .4); if (res === 'win') win(k); else if (res === 'lose') lose(k); else if (res) { toast('Lines came apart', '', 1200); endClash(true); } }
  }
  for (const d of [...G.drift]) { d.t += dt; const out = () => { drop(d); G.drift.splice(G.drift.indexOf(d), 1); };     // falling kites, and looting them
    if (d.got) { if (me && !me.dead) d.p.lerp(V(me.pos.x + 1.6, me.pos.y - 2.6, me.pos.z + .4), Math.min(1, dt * 5)); if (d.t > d.got + 3) out(); continue; }
    Wind.at(d.p, wv); d.v.x += (wv.x * .62 + Math.sin(d.t * 1.9 + d.spin) * 3.2 - d.v.x) * dt * 1.2; d.v.y += (-2.5 + Math.sin(d.t * 2.6) * 1.6 + wv.y - d.v.y) * dt * 1.5; d.v.z += (wv.z * .62 - d.v.z) * dt * 1.2; d.p.addScaledVector(d.v, dt);
    if (!d.mine && me && !me.dead && me.launch <= 0 && d.t > .5) { const ab = me.pos.clone().sub(me.a), t = cl(d.p.clone().sub(me.a).dot(ab) / ab.lengthSq(), 0, 1), q2 = me.a.clone().addScaledVector(ab, t); if (d.p.distanceTo(me.pos) < 7 || t > .3 && d.p.distanceTo(q2) < 4.2) { d.got = d.t; G.loot++; save.loot++; me.hp = Math.min(me.max, me.hp + me.max * .25); store(); snd.loot(); toast('Kite looted! Thread +25%', 'good'); } }
    if (!d.got && (d.p.y < 2 || d.t > 26)) out(); }
  if (G.respawn !== undefined && (G.respawn -= dt) <= 0) { G.respawn = undefined; if (!st.friend && G.bots.length < st.bots) { newBot(); if (G.bots.length < st.bots) G.respawn = 1.5; } }
  if (G.relaunch !== undefined && (G.relaunch -= dt) <= 0) { G.relaunch = undefined; $('why').hidden = true; if (G.lives > 0) { newMe(); hud(); } else if (!G.won) { finish(false); return; } }
  G.shoutT -= dt; if (G.done !== undefined && (G.done -= dt) <= 0) { G.done = undefined; finish(true); }
}
function win(k) {
  const b = k.b; G.bots.splice(G.bots.indexOf(b), 1); endClash(); fall(b, false, k.c); G.cuts++; save.cuts++; G.shoutT = 5; snd.cut(false); burst(k.c.x, k.c.y, k.c.z, 26, 7, [1, .8, .45], .8); G.combo++; save.streak = Math.max(save.streak, G.combo); if (G.kind === 'stage' && G.combo % 3 === 0 && G.lives < 4) { G.lives++; setTimeout(() => toast('Three in a row: a spare kite!', 'hot', 2400), 900); } G.slow = G.net ? 0 : .7; buzz([60, 40, 90]); toast(G.cuts === 1 ? `First cut! ${b.name}'s kite is gone!` : G.combo > 1 ? `${b.name} cut! ${G.combo} in a row!` : `${b.name}'s kite is cut!`, 'good', 2400); if (G.cuts === 1 || G.combo > 2) { for (let i = 0; i < 3; i++) burst(k.c.x + (Math.random() - .5) * 9, k.c.y + Math.random() * 5, k.c.z, 34, 9, [[1, .3, .5], [1, .8, .2], [.4, .8, 1]][i], 1.5); if (snd.ctx) snd.cheer(undefined, 1.2); } say(why(k, true), true); $('kai').classList.add('go'); clearTimeout(win.t); win.t = setTimeout(() => $('kai').classList.remove('go'), 5000);
  if (G.kind === 'stage' && G.cuts >= G.st.target && !G.won) { G.won = true; unlock(G.stage + 1); G.done = 3.4; } store(); G.respawn = G.respawn ?? 2.6; hud();
}
function lose(k, snap) {
  const me = G.me; if (!me || me.dead) return; me.dead = true; const by = k && k.b; endClash(); if (by && !by.remote) by.cool = 7; fall(me, true, k && k.c); if (G.kind === 'stage' && !G.won) G.lives--; snd.cut(true); G.hurt = 1; G.combo = 0; G.slow = G.net ? 0 : .7; buzz([220]); say(snap ? 'Your thread snapped. You kept pulling into a strong gust. Let line out when the tension bar turns red.' : why(k, false), false); G.relaunch = 3.8; if (G.net) G.net.lost(by); hud();
}
function say(t, good) { const w = $('why'); w.className = good ? 'good' : 'bad'; $('whyT').textContent = t; w.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { w.hidden = true; }, good ? 4200 : 5200); }
function unlock(i) { if (i < STAGES.length && save.open < i + 1) { save.open = i + 1; G.opened = i; } store(); }
function finish(won) {
  if (G.mode !== 'play') return; G.mode = 'result'; document.body.dataset.mode = 'result'; letGo(); $('why').hidden = $('tip').hidden = true; const s = G.stage, nxt = STAGES[s + 1];
  if (won) { save.best[s] = Math.max(save.best[s] || 0, cl(G.lives, 1, 3)); save.tries[s] = 0; } else { save.tries[s] = (save.tries[s] || 0) + 1; if (save.tries[s] >= 3) unlock(s + 1); } store();
  const left = 3 - save.tries[s]; $('rT').textContent = won ? 'Stage clear' : 'Out of kites';
  $('rS').textContent = won ? (nxt ? `"${nxt.n}" is open. Longest run: ${save.streak} in a row.` : 'That was the last stage. The sky is yours.') : G.opened === s + 1 ? `Three good tries, so "${nxt.n}" is open now. You can come back to this one any time.` : `You cut ${G.cuts} of ${G.st.target}.` + (nxt && save.open < s + 2 ? ` ${left} more ${left === 1 ? 'try' : 'tries'} opens the next stage anyway.` : '');
  $('rN').innerHTML = `<div><b>${G.cuts}</b>cut</div><div><b>${G.loot}</b>looted</div><div><b>${G.lives}</b>${G.lives === 1 ? 'kite' : 'kites'} left</div>`;
  const nx = !!nxt && save.open > s + 1; $('rNext').hidden = !nx; $('rAgain').className = nx ? 'btn' : 'btn main'; $('result').hidden = false; $(nx ? 'rNext' : 'rAgain').focus({ preventScroll: true }); if (won && snd.ctx) snd.cheer();
}
function shout(k) { if (G.mode !== 'play') return; const kai = k === 'kai'; snd.shout(kai ? 'kai po che!' : 'lapet!'); const d = $('burst'); d.textContent = kai ? 'કાઈપો છે!' : 'લપેટ!'; d.classList.remove('go'); void d.offsetWidth; d.classList.add('go'); if (kai && G.shoutT > 0 && G.me && !G.me.dead) { G.shoutT = 0; $('kai').classList.remove('go'); G.me.hp = Math.min(G.me.max, G.me.hp + G.me.max * .15); toast('The whole roof shouts with you. Thread +15%', 'good'); } if (kai && G.net) G.net.say(); }
function moveSpot() { if (G.mode !== 'play') return; if (G.clash) { toast('Finish the pench first'); return; } G.spot = (G.spot + 1) % SPOTS.length; G.look.x = G.look.y = 0; if (G.me && !G.me.dead) { const hp = G.me.hp; G.me.a.copy(anchorOf(G.spot)); G.me.reset(18, .4, 0); G.me.hp = hp; G.me.fresh = 4.5; } for (const b of G.bots) if (!b.remote) { b.st = 'fly'; b.cool = Math.max(b.cool, 6); } shadowAt(); toast(['Home terrace', 'High blue terrace', 'Front terrace'][G.spot]); }

/* ---------- hud ---------- */
const kiteSVG = f => `<svg viewBox="0 0 20 22" class="${f}" aria-hidden="true"><path d="M10 1 19 10 10 19 1 10Z"/><path d="M10 17 13 21 7 21Z"/></svg>`;
function hud() {
  const st = G.kind === 'stage'; $('sName').textContent = G.st.friend ? 'Friend sky' : G.kind === 'practice' ? 'Practice sky' : G.st.n; $('goal').innerHTML = st ? Array.from({ length: G.st.target }, (_, i) => kiteSVG(i < G.cuts ? 'on' : 'off')).join('') : `<em>${G.cuts} cut${G.st.friend ? `, ${G.lostN || 0} lost` : ''}</em>`;
  $('goalT').textContent = st ? (G.cuts >= G.st.target ? 'Target reached' : `Cut ${G.st.target - G.cuts} more`) : ''; $('lives').textContent = st ? `${G.lives} ${G.lives === 1 ? 'kite' : 'kites'} left` : 'Unlimited kites';
}
const pv = V(0, 0, 0); let hT = 0; const setT = (el, t) => { if (el.textContent !== t) el.textContent = t; }, bar = (el, v) => { el.style.transform = `scaleX(${cl(v, 0, 1).toFixed(3)})`; };
function drawTags() {
  for (const b of G.bots) { if (!b.tag) continue; pv.copy(b.pos).applyMatrix4(cam.matrixWorldInverse); const behind = pv.z > -.1; pv.copy(b.pos); pv.y -= 2.6; pv.project(cam); let x = behind ? -pv.x : pv.x, y = behind ? -.8 : pv.y; const off = behind || Math.abs(x) > .96 || Math.abs(y) > .92; x = cl(x, -.86, .86); y = cl(y, -.5, .86); b.tag.style.transform = `translate(${((x * .5 + .5) * W).toFixed(1)}px,${((-y * .5 + .5) * H).toFixed(1)}px) translate(-50%,0)`;
    let t = '', c = 'tag'; if (G.clash && G.clash.b === b || b.off) c += ' hide'; else if (b.st === 'go') { t = 'coming for you'; c += ' go'; } else if (G.me && !G.me.dead && !off) { closest(G.me, b, tmp); if (tmp.d < 16) t = tmp.s > .985 ? `let out ${Math.ceil(tmp.d)} m` : tmp.t > .985 ? 'aim below the kite' : `${Math.ceil(tmp.d)} m apart`; } if (off) c += ' off'; if (b.tag.className !== c) b.tag.className = c; setT(b.tag.lastChild, t); }
}
function drawHud(dt) {
  G.warn = Math.max(0, (G.warn || 0) - dt);
  drawTags(); if ((hT += dt) < .05) return; hT = 0; const me = G.me, c = control();
  if (me) { bar($('tB'), me.T / 1.15); $('ten').className = me.T > 1.02 ? 'hot' : me.T > .8 ? 'warm' : ''; setT($('len'), `${Math.round(me.L)} m`); setT($('tT'), me.slack > .6 ? 'Slack, pull it in' : me.end > 0 ? 'Spool is empty' : me.end < 0 ? 'Kite is all the way in' : me.T > 1.02 ? 'Too tight, let out!' : 'Tension'); bar($('hB'), me.hp / me.max); $('hp').className = me.hp / me.max < .35 ? 'hot' : ''; }
  const k = G.clash; let h = 0, on = false;
  if (k && me) { const b = k.b; bar($('yB'), me.hp / me.max); bar($('fB'), b.hp / b.max); setT($('yA'), doing(me.act)); setT($('fA'), doing(b.act)); h = best(me, b, k.up); on = save.hints; const good = k.db / b.max > k.dm / me.max; setT($('adv'), on && h !== sg(me.act) ? (h < 0 ? 'Pull now' : h > 0 ? 'Let line run now' : 'Hold steady') : good ? 'You are cutting faster' : 'They are cutting faster'); $('adv').className = good ? 'good' : 'bad'; }
  const pB = $('pull').classList, rB = $('rel').classList; pB.toggle('on', c.act < -.05); rB.toggle('on', c.act > .05); pB.toggle('hint', on && h < 0); rB.toggle('hint', on && h > 0); $('wB').style.transform = `rotate(${((Wind.veer - G.camAz + G.look.x) * 57.3).toFixed(0)}deg)`; setT($('wT'), G.warn > 0 ? 'Gust coming!' : `${Math.round(G.wind.s * 3.6)} km/h`); $('wT').parentNode.classList.toggle('gust', G.warn > 0 || G.wind.g > .74); tips();
}
let tipI = 0; const TIPS = [[() => G.t > 3.2, () => G.moved, mobile ? 'Drag the ring to steer. The kite flies where you point.' : 'Steer with the arrow keys or W A S D. The kite flies where you point.'], [() => 1, () => G.pulled && G.released, mobile ? 'Pull makes the kite bite and climb. Let out gives line, and it sinks. Slide your thumb for more force.' : 'Space pulls: the kite bites and climbs. Shift lets line out and it sinks. The mouse wheel gives small tugs.'], [() => 1, () => G.clash, 'Cross your thread over a rival\'s thread to start a pench. Or wait: they will come to you.'], [() => 1, () => G.clash || G.t > 26, 'Gusts lift and drag the kite. When the tension bar turns red, let line out.'], [() => G.clash, () => G.cuts, 'Never hold still! Follow the glowing button to saw through their thread.'], [() => G.drift.some(d => !d.mine), () => G.loot || !G.drift.length, 'Touch the falling kite with yours to loot it.']];
function tips() { const t = $('tip'); if (G.kind !== 'stage' || G.stage !== 0 || tipI >= TIPS.length) { t.hidden = true; return; } const [on, done, txt] = TIPS[tipI]; if (on() && done()) { tipI++; t.hidden = true; return; } if (on()) { setT(t, txt); t.hidden = false; } else t.hidden = true; }

/* ---------- frame ---------- */
const start = V(0, 0, 0), hand = V(0, 0, 0), eul = new THREE.Euler(); let last = 0, acc = 0, slow = 0, frames = 0;
function camera(dt) {
  const me = G.me, L = G.look; if (L.hold > 0 && lookId === null) L.hold -= dt; else if (lookId === null && G.mode === 'play') { const k = Math.exp(-dt * 1.4); L.x *= k; L.y *= k; }
  let az = .10 + Math.sin(G.t * .06) * .16, el = .56; if (G.mode !== 'menu') { const d = G.drift.find(o => o.mine && o.t < 2.8); if (d) { const v = d.p.clone().sub(cam.position); az = cl(Math.atan2(v.x, -v.z), -1.2, 1.2); el = Math.atan2(v.y, Math.hypot(v.x, v.z)); } else if (me) { az = me.az; el = me.el; } }
  const k = Math.min(1, dt * 3); G.camAz += (az * .8 - G.camAz) * k; G.camEl += (cl(el - (W < H ? .30 : .27), 0, .46) - G.camEl) * k;     // never tilts so far that the city leaves the frame
  const s = SPOTS[G.spot]; cam.position.set(s.x - G.camAz * .1, s.f * FL + 1.62 + Math.sin(G.t * 1.3) * .008, s.z + .75); const T = me && !me.dead && G.mode === 'play' ? me.T : .5; kick += ((calm ? 0 : cl((T - .6) * 7, 0, 3) + (G.slow > 0 ? -4 : 0)) - kick) * Math.min(1, dt * 7); const sh = calm ? 0 : Math.max(0, T - .92) * .012; cam.rotation.set(G.camEl + L.y + Math.sin(G.t * 71) * sh, -G.camAz + L.x + Math.sin(G.t * 57) * sh, 0); if (Math.abs(cam.fov - fov0 - kick) > .02) { cam.fov = fov0 + kick; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  const tr = calm ? 0 : Math.max(0, T - .7) * .012; firki.position.set(.02 + Math.sin(G.t * 83) * tr, -.40 + Math.sin(G.t * 97) * tr + (T - .5) * .02, -.78 - (T - .5) * .03);
}
function draw(o, dt, first) {
  const w = Math.sin(G.t * 7.3 + o.a.z) * .03 * (1.3 - o.T) + (o === G.me || o.remote ? 0 : Math.sin(G.t * 3.1 + o.a.x) * .02); pose(o.mesh, o, dt, w); const inC = G.clash && (o === G.me || o === G.clash.b); start.copy(first ? hand : o.a);
  o.line.set(start, o.mesh.position, o.d * (.006 + .034 * Math.max(0, .7 - o.T)) + Math.sqrt(Math.max(0, .375 * o.d * o.slack)), inC ? G.clash.c : null, cl(o.ms, .1, .95)); const u = o.line.material.uniforms; u.uHot.value = inC ? Math.min(.5, G.clash.rate * .03) : 0; u.uW.value = (first ? 1.15 : .8) * renderer.getPixelRatio();
}
function frame(now) { requestAnimationFrame(frame); const dt = cl((now - last) / 1000 || .016, .001, .05); last = now; if (G.mode === 'load' || document.hidden) return; gamepad(); step(dt); perf(dt); }
const TICK = 1 / 60;
function step(dt, render = true) {
  if (G.slow > 0) { G.slow -= dt; dt *= .35; } inp.wheel *= Math.exp(-dt * 5);
  if (G.mode === 'play') { G.acc += dt; while (G.acc >= TICK - 1e-6 && G.mode === 'play') { G.acc -= TICK; sim(TICK); } for (const f of [G.me, ...G.bots]) if (f) f.lead = f.remote ? 0 : G.acc; const c = control(); if (Math.hypot(c.x, c.y) > .3) G.moved = true; if (c.act < 0) G.pulled = true; if (c.act > 0) G.released = true; } else if (G.mode !== 'pause') { G.t += dt; Wind.step(dt); }
  shared.uTime.value += dt; sky.su.uTime.value += dt; sky.su.uDrift.value += dt * .0006; camera(dt); if (G.mode === 'play') drawHud(dt); hand.set(0, -.352, -.80).applyMatrix4(cam.matrixWorld);
  const me = G.me; firki.visible = G.mode !== 'menu' && !!me; if (me) { if (!me.dead) draw(me, dt, true); firki.spin.rotation.x += me.v * dt * 7; } if (G.mode === 'menu') demo(dt); for (const b of G.bots) draw(b, dt, false);
  for (const d of G.drift) { d.mesh.position.copy(d.p); if (!d.got) { eul.set(Math.sin(d.t * 2.1) * 1.1, d.t * 1.5 * d.spin, Math.sin(d.t * 1.3) * 1.2); d.mesh.quaternion.setFromEuler(eul); } d.mesh.flap.value += dt; d.mesh.str.value = 2.2; const P = d.tail; P[0].copy(d.p); for (let i = 1; i < P.length; i++) { const v = P[i].sub(P[i - 1]); v.y -= dt * 1.6; v.z += dt * .5; const l = v.length(), m = .55; if (l > m) v.multiplyScalar((m + (l - m) * Math.exp(-dt * 3)) / l); P[i].copy(v.add(P[i - 1])); } d.line.pts.forEach((p, i) => p.copy(P[i])); d.line.flush(); }
  fireworks(dt, shared.uNight.value > .5, G.mode === 'play'); shared.uSunV.value.copy(sky.u.uSun.value).transformDirection(cam.matrixWorldInverse); pv.copy(sky.u.uSun.value).multiplyScalar(1000).add(cam.position).project(cam); fin.uniforms.uSunP.value.set(pv.x * .5 + .5, pv.y * .5 + .5, 0); const front = shared.uSunV.value.z < 0; fin.uniforms.uRay.value = front && shared.uNight.value < .5 ? .34 * cl(1 - Math.max(0, Math.hypot(pv.x, pv.y) - .7) * 1.2, 0, 1) : 0; fin.uniforms.uT.value = shared.uTime.value % 7; G.hurt = Math.max(0, G.hurt - dt * .6); fin.uniforms.uHurt.value = G.hurt;
  const lu = G.mode === 'play' ? G.wind.s : Wind.base; snd.frame(me && !me.dead ? me.T : 0, G.clash ? G.clash.rate : 0, cl((lu - 4) / 11, 0, 1), G.mode === 'play'); if (G.mode === 'play' && me && !me.dead) { if (G.clash) buzz(Math.round(cl(4 + G.clash.rate * 2, 4, 26)), 95); else if (me.T > 1.0) buzz(12, 120); } if (render) comp.render(dt);
}
function perf(dt) { acc += dt; if (++frames < 70) return; const a = acc / frames; acc = frames = 0; if (a > .027 && scale > .55) { if (++slow > 1) { scale *= .82; slow = 0; size(); } } else slow = 0; }
// the title screen is the real game running, not a video
function demo(dt) { if (!G.show) G.show = [0, 1, 2].map(i => { const f = mk(new Flyer(V([-7, 13, 3][i], 13, [-6, -13, -22][i]), 1, 100), [0, 2, 1][i], ['#ff5c93', '#ffffff', '#ffe08a'][i], ''); f.reset([26, 33, 50][i], [.56, .60, .52][i], [0, -.2, .12][i]); f.launch = 0; return f; }); G.show.forEach((f, i) => { const t = G.t * .5 + i * 2.1; f.el = [.58, .60, .5][i] + Math.sin(t) * .035; f.az = [.10, -.10, .22][i] + Math.sin(t * .7) * .07; f.nose = Math.cos(t * .7) * .5 + (i - 1) * .3; f.T = .6 + Math.sin(t * 2) * .2; f.place(); draw(f, dt, false); }); }
function noDemo() { if (G.show) G.show.forEach(drop); G.show = null; }

/* ---------- stage loading ---------- */
function shadowAt() { const s = SPOTS[G.spot], d = sky.u.uSun.value; sun.target.position.set(s.x, 8, s.z - 38); sun.position.copy(sun.target.position).addScaledVector(V(d.x, Math.max(.12, d.y), d.z).normalize(), 230); sun.target.updateMatrixWorld(); sun.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; }
let baked = null;
async function scenery(st, quiet) {
  $('load').hidden = false; $('load').classList.toggle('thin', !!quiet); const p = v => bar($('lb'), v); $('lt').textContent = `Flying to ${st.p}`; p(.1); await wait(); await wait();
  if (baked !== st) { await sky.bake(st.sky, v => p(.1 + v * .5), wait); baked = st; shared.uHazeT.value = sky.haze.texture; scene.environment = sky.env.texture; } $('lt').textContent = 'Putting up the terraces'; p(.65); await wait(); world.build(st.w); p(.9); await wait();
  const nt = !!st.sky.night; Wind.set(st.wind, 20 + Math.random() * 200); shared.uFog.value = st.fog; shared.uNight.value = nt ? 1 : 0; shared.uSunC.value.copy(sky.sunColor).multiplyScalar(nt ? .35 : st.sun * .33); sun.color.copy(sky.sunColor); sun.intensity = st.sun; scene.environmentIntensity = st.env; fin.uniforms.uE.value = st.exp; if (bloom) { bloom.strength = nt ? .42 : .16; bloom.threshold = nt ? .9 : 1.5; } lanterns.visible = nt; birds.visible = skyKites.visible = !nt; if (world.fairyPts) world.fairyPts.visible = nt; shadowAt(); size(); $('load').hidden = true;
}
function clear() { G.clash = null; G.bots.forEach(drop); G.bots = []; G.drift.forEach(drop); G.drift = []; drop(G.me); G.me = null; $('clash').hidden = $('why').hidden = $('result').hidden = $('tip').hidden = true; $('tags').textContent = ''; $('toasts').textContent = ''; $('kai').classList.remove('go'); G.respawn = G.relaunch = G.done = undefined; letGo(); }
let busy = false;
async function play(kind, i = 0, extra) {
  if (busy) return; busy = true; try { if (G.net) G.net.leave(); snd.start(); snd.tap(); show(null); document.activeElement?.blur?.(); G.mode = 'load'; noDemo(); clear(); const base = STAGES[kind === 'friend' ? 1 : i], st = kind === 'practice' ? { ...base, bots: 3, skill: .3, coat: .9, hp: 98, every: 8 } : kind === 'friend' ? { ...base, friend: true, bots: 0, skill: .5, target: 0 } : base; await scenery(base);
    Object.assign(G, { st, kind, stage: i, cuts: 0, lives: 3, loot: 0, won: false, opened: undefined, t: 0, first: true, moved: false, pulled: false, released: false, hurt: 0, lostN: 0, shoutT: 0, slow: 0, combo: 0, acc: 0, puff: 3, warn: 0 }); tipI = 0; G.spot = extra?.spot ?? 0; G.look.x = G.look.y = 0; G.camAz = 0; G.camEl = .14; shadowAt(); newMe(); for (let k = 0; k < st.bots; k++) newBot(); G.first = false; G.mode = 'play'; document.body.dataset.mode = 'play'; hud(); if (kind === 'stage') toast(`Cut ${st.target} kites. You have 3.`, 'hot', 2600); } finally { busy = false; }
}
async function menu() { if (busy) return; busy = true; try { if (G.net) G.net.leave(); show(null); clear(); G.mode = 'load'; G.spot = 0; await scenery(STAGES[save.open - 1], true); G.look.x = G.look.y = 0; G.mode = 'menu'; document.body.dataset.mode = 'menu'; renderStages(); show('home'); } finally { busy = false; } }
function pause() { if (G.mode !== 'play') return; letGo(); if (!G.net) G.mode = 'pause'; $('restart').hidden = !!G.net; show('pauseP'); $('resume').focus({ preventScroll: true }); }
function resume() { if (G.mode === 'pause') G.mode = 'play'; show(null); document.activeElement?.blur?.(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!G.net) pause(); snd.ctx?.suspend?.(); } else snd.ctx?.resume?.(); });

/* ---------- menus ---------- */
const PANELS = ['home', 'pauseP', 'gear', 'help', 'friend', 'setP']; let back = 'home'; function show(p) { PANELS.forEach(x => { $(x).hidden = x !== p; }); } const open = p => { snd.tap(); back = G.mode === 'menu' ? 'home' : 'pauseP'; show(p); };
document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => { snd.tap(); if (G.mode === 'menu') renderStages(); show(back); }; });
const city = 'M0 60V38h9v-7h12v9h8V26h11v10h7V22h13v14h9v-8h10v11h12V30h8v-9h14v13h9V28h12v9h10V24h9v13h13v-8h8v9h10V20h12v16h9v-7h11v31Z';
function renderStages() {
  $('row').innerHTML = STAGES.map((s, i) => { const lock = i >= save.open, st = cl(save.best[i] | 0, 0, 3); return `<button class="card" id="st${i}" data-i="${i}" ${lock ? 'aria-disabled="true"' : ''} style="background:linear-gradient(${s.g[0]},${s.g[1]} 62%,${s.g[2]})"><svg class="cty" viewBox="0 0 247 60" preserveAspectRatio="none" aria-hidden="true"><path d="${city}"/></svg><i class="${s.sky.night ? 'mn' : 'sn'}" style="left:${50 + s.sky.az * .55}%;bottom:${30 + s.sky.el * .95}%"></i><span class="ct"><b>${i + 1}. ${s.n}</b>${s.p}</span><span class="cb">${lock ? `Clear stage ${i} to open` : st ? `<u aria-label="${st} of 3 stars">${'★'.repeat(st)}</u>` : `Cut ${s.target}`}</span></button>`; }).join('');
  $('row').querySelectorAll('.card').forEach(b => { b.onclick = () => { const i = +b.dataset.i; if (i >= save.open) { $('note').textContent = `Cut ${STAGES[i - 1].target} kites in "${STAGES[i - 1].n}" to open this. Three tries there also opens it.`; return; } play('stage', i); }; });
  const n = save.open - 1; $('go').textContent = `Play stage ${n + 1}`; $('note').textContent = save.cuts ? `${save.cuts} ${save.cuts === 1 ? 'kite' : 'kites'} cut, ${save.loot} looted so far.` : 'Eight skies, all playable. No login, no ads.'; const c = $('st' + n); if (c && n) requestAnimationFrame(() => { $('row').scrollLeft = c.offsetLeft - 16; });
}
$('go').onclick = () => play('stage', save.open - 1); $('prac').onclick = () => play('practice', save.open - 1); $('bGear').onclick = () => { gear(); open('gear'); }; $('bHelp').onclick = () => open('help'); $('bSet').onclick = () => { sets(); open('setP'); }; $('bFriend').onclick = () => { open('friend'); friendInit(); };
$('resume').onclick = resume; $('quit').onclick = menu; $('restart').onclick = () => play(G.kind, G.stage); $('pSet').onclick = () => { sets(); open('setP'); }; $('pHelp').onclick = () => open('help'); $('rHome').onclick = menu; $('rAgain').onclick = () => play('stage', G.stage); $('rNext').onclick = () => play('stage', G.stage + 1); $('bPause').onclick = pause;
const quick = (id, f) => { $(id).onclick = () => { f(); $(id).blur(); }; }; quick('bSpot', moveSpot); quick('kai', () => shout('kai')); quick('lap', () => shout('lapet')); quick('bMute', toggleMute);
function toggleMute() { save.mute = !save.mute; snd.start(); snd.mute(save.mute); muted(); store(); } function muted() { $('bMute').setAttribute('aria-pressed', save.mute); $('bMute').classList.toggle('off', save.mute); } muted();
function gear() {
  $('kites').innerHTML = DESIGNS.map((d, i) => `<button id="kd${i}" class="kd" aria-pressed="${i === save.design}"><canvas></canvas><span>${d.n}</span></button>`).join(''); DESIGNS.forEach((d, i) => { const b = $('kd' + i); drawDesign(b.firstChild, d, 160); b.onclick = () => { save.design = i; store(); snd.tap(); gear(); $('kd' + i).focus(); }; });
  $('threads').innerHTML = THREADS.map((t, i) => `<button id="th${i}" class="th" aria-pressed="${i === save.thread}"><b>${t.n}</b><span>${t.d}</span><label>Cutting<i style="--w:${Math.round(t.coat / 1.3 * 100)}%"></i></label><label>Strength<i style="--w:${Math.round(t.hp / 1.28)}%"></i></label></button>`).join(''); THREADS.forEach((t, i) => { $('th' + i).onclick = () => { save.thread = i; store(); snd.tap(); gear(); $('th' + i).focus(); }; });
}
function sets() { const sw = (id, k, f) => { const b = $(id); b.setAttribute('aria-pressed', !!save[k]); b.onclick = () => { save[k] = !save[k]; store(); f && f(); sets(); }; }; sw('oPro', 'pro'); sw('oHint', 'hints'); sw('oVib', 'vib', () => buzz(40)); $('oSens').value = save.sens; $('oSens').oninput = e => { save.sens = +e.target.value; store(); }; sw('oMus', 'music', () => { snd.start(); snd.music = save.music; }); document.querySelectorAll('[data-q]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.q === qn); b.onclick = () => { if (b.dataset.q === qn) return; save.q = b.dataset.q; store(); location.reload(); }; }); }

/* ---------- friend sky (experimental): presence only, each player owns their own thread ---------- */
let room = null, asked = false; const clean = s => String(s ?? '').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '').trim().slice(0, 14) || 'Friend', num = (v, a, b, d) => Number.isFinite(v) ? cl(v, a, b) : d;
async function friendInit() { $('fName').value = save.name || ''; if (room || asked) return; asked = true; $('fGo').disabled = true; $('fMsg').textContent = 'Checking the connection'; try { room = window.claude?.use ? await window.claude.use('room') : null; } catch { room = null; } $('fMsg').textContent = room ? 'Ready. Both of you type the same sky name.' : 'Friend sky only works when this page is open on claude.ai and both of you are signed in.'; $('fGo').disabled = !room; asked = !!room; }
$('fGo').onclick = async () => { if (!room) return; const code = $('fCode').value.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16); if (!code) { $('fMsg').textContent = 'Type a sky name first, for example terrace7.'; return; } save.name = clean($('fName').value); store(); $('fGo').disabled = true; $('fMsg').textContent = 'Joining'; try { const r = await room.join('sky-' + code); await play('friend', 1); G.net = net(r); $('fMsg').textContent = 'Ready. Both of you type the same sky name.'; toast(`Sky "${code}" is open. Waiting for your friend.`, 'hot', 4000); } catch { $('fMsg').textContent = 'Could not join that sky. Check that your friend can open this page, then try again.'; } $('fGo').disabled = false; };
function net(r) {
  let lostN = 0, lostBy = '', shoutN = 0, my = null, gone = false; const seen = new Map();
  const off = r.onPeers(ch => {
    if (gone) return; const ps = ch.peers.filter(p => p.kind === 'viewer').sort((a, b) => a.peer < b.peer ? -1 : 1), idx = ps.findIndex(p => p.sameTab); if (idx >= 0) my = ps[idx].peer;
    if (idx >= 0 && idx % 3 !== G.spot && !seen.size && ps.length > 1) { G.spot = idx % 3; if (G.me && !G.me.dead) { G.me.a.copy(anchorOf(G.spot)); G.me.reset(18, .4, 0); } shadowAt(); }
    for (const p of ps) { const d = p.presence; if (p.sameTab || !d || !d.k) continue; let s = seen.get(p.peer); const sp = num(d.sp, 0, 2, 1) | 0;
      if (!s) { if (seen.size >= 5) continue; const b = mk(new Flyer(anchorOf(sp), 1, 100), num(d.d, 0, DESIGNS.length - 1, 0) | 0, '#ffffff', clean(d.n)); b.launch = 0; b.st = 'fly'; b.tag = tag(b.name); b.az = num(d.az, -1.2, 1.2, 0); b.el = num(d.el, .05, 1.1, .5); b.L = b.d = num(d.L, 10, 140, 40); b.place(); G.bots.push(b); s = { b, lost: num(d.lo, 0, 1e6, 0), sh: num(d.sh, 0, 1e6, 0) }; seen.set(p.peer, s); toast(`${b.name} joined the sky`, 'good', 2600); }
      const b = s.b; b.remote = { az: num(d.az, -1.2, 1.2, 0), el: num(d.el, .05, 1.1, .5), L: num(d.L, 10, 140, 40), no: num(d.no, -1e4, 1e4, 0) }; b.v = num(d.v, -10, 14, 0); b.T = num(d.T, 0, 1.4, .5); b.act = num(d.a, -1, 1, 0); b.max = num(d.mx, 50, 200, 100); b.hp = num(d.hp, 0, b.max, 100); b.coat = num(d.co, .5, 1.5, 1); b.off = !d.al; b.a.copy(anchorOf(sp));
      const lo = num(d.lo, 0, 1e6, 0); if (lo > s.lost) { s.lost = lo; if (G.clash && G.clash.b === b) endClash(); if (d.by === my) { G.cuts++; save.cuts++; store(); snd.cut(false); G.shoutT = 5; toast(`You cut ${b.name}!`, 'good', 2600); hud(); } } const sh = num(d.sh, 0, 1e6, 0); if (sh > s.sh) { s.sh = sh; toast(`${b.name}: Kai Po Che!`, 'hot'); if (snd.ctx) snd.cheer(undefined, .6); } }
    for (const p of ch.left) { const s = seen.get(p.peer); if (s) { toast(`${s.b.name} left the sky`); if (G.clash && G.clash.b === s.b) endClash(); const i = G.bots.indexOf(s.b); if (i >= 0) G.bots.splice(i, 1); drop(s.b); seen.delete(p.peer); } }
  }, () => { if (!gone) toast('Connection to the friend sky was lost', '', 4000); });
  const f3 = v => Math.round(v * 1000) / 1000, send = () => { const m = G.me; if (!m || gone) return; r.presence({ k: 1, n: save.name || 'Friend', sp: G.spot, d: save.design, az: f3(m.az), el: f3(m.el), L: f3(m.d), no: f3(m.nose), v: f3(m.v), T: f3(m.T), a: f3(m.act), hp: f3(Math.max(0, m.hp)), mx: m.max, co: m.coat, al: m.dead || m.launch > 0 ? 0 : 1, lo: lostN, by: lostBy, sh: shoutN }).catch(() => {}); }, iv = setInterval(send, 66);
  return { lost(b) { lostN++; G.lostN = lostN; lostBy = ''; for (const [k, s] of seen) if (s.b === b) lostBy = k; send(); }, say() { shoutN++; send(); }, leave() { gone = true; clearInterval(iv); off(); r.leave?.()?.catch?.(() => {}); G.net = null; } };
}
function remoteStep(b, dt) { const r = b.remote, k = Math.min(1, dt * 12), d = r.no - b.nose; b.az += (r.az - b.az) * k; b.el += (r.el - b.el) * k; b.d = b.L += (r.L - b.L) * k; b.slack = 0; b.nose += Math.atan2(Math.sin(d), Math.cos(d)) * k; b.place(); b.mesh.visible = b.line.visible = !b.off; }

/* ---------- boot ---------- */
window.PENCH = { G, save, STAGES, Wind, play, menu, step, sim, sky, world, cam, best, wear, net, scene, fin, renderer, comp, sun, keys, inp, scenery, camera, finish, Q: qn };
(async () => { document.body.dataset.mode = 'load'; $('app').classList.toggle('touch', mobile); buildExtras(); size(); $('lt').textContent = 'Unpacking the kites'; try { await world.load(p => bar($('lb'), p * .1)); await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 2500))]); await menu(); } catch (e) { console.error(e); $('load').hidden = false; $('lt').textContent = 'The game could not load. Check your connection and reload the page.'; return; } requestAnimationFrame(frame); })();
