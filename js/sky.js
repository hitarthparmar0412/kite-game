// Physically based sky: Rayleigh + Mie scattering and ray-marched volumetric clouds,
// baked once per stage into equirect maps, so it looks rich and costs almost nothing per frame.
import * as THREE from 'three';

const COMMON = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec3 uSun; uniform float uSunI, uNight, uHaze;
const float PI=3.14159265;
vec3 dirOf(vec2 uv){ float a=(uv.x-.5)*2.*PI, e=(uv.y-.5)*PI; return vec3(cos(e)*cos(a), sin(e), cos(e)*sin(a)); }
vec2 rsi(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
const float RE=6360e3, RA=6440e3;
const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6), BM=vec3(3.5e-6,4.4e-6,5.7e-6), BO=vec3(.65e-6,1.881e-6,.085e-6);
float oz(float h){ return max(0.,1.-abs(h-25000.)/15000.); }   // ozone keeps twilight blue instead of green
vec3 trans(vec3 p, vec3 l){ float t=rsi(p,l,RA).y/6., dr=0., dm=0., d0=0.;
  for(int i=0;i<6;i++){ float h=max(0.,length(p+l*t*(float(i)+.5))-RE); dr+=exp(-h/8000.)*t; dm+=exp(-h/1300.)*t; d0+=oz(h)*t; }
  return exp(-(BR*dr + BM*uHaze*1.1*dm + BO*d0)); }
vec3 atmos(vec3 d){
  d.y=max(d.y,.004); d=normalize(d);
  vec3 o=vec3(0.,RE+60.,0.); float L=rsi(o,d,RA).y, prev=0.; float dr=0.,dm=0.,d0=0.; vec3 sR=vec3(0.),sM=vec3(0.);
  for(int i=0;i<20;i++){ float t1=L*pow(float(i+1)/20.,2.4), ds=t1-prev; vec3 p=o+d*(prev+ds*.5); prev=t1;
    float h=max(0.,length(p)-RE), hr=exp(-h/8000.)*ds, hm=exp(-h/1300.)*ds; dr+=hr*.5; dm+=hm*.5; d0+=oz(h)*ds;
    vec3 a=exp(-(BR*dr+BM*uHaze*1.1*dm+BO*d0)); dr+=hr*.5; dm+=hm*.5;
    vec3 T=trans(p,uSun)*a; T*=mix(1.,smoothstep(-.09,.0,uSun.y),step(0.,rsi(p,uSun,RE).x)); sR+=T*hr; sM+=T*hm; }
  float mu=dot(d,uSun), g=.78, pr=3./(16.*PI)*(1.+mu*mu), pm=3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  vec3 c=uSunI*(sR*BR*pr + sM*BM*uHaze*pm);
  c+=uSunI*.0045*mix(vec3(.35,.55,1.),vec3(1.,.8,.62),exp(-d.y*5.))*smoothstep(-.1,.3,uSun.y); // multiple scattering fill
  vec3 n=mix(vec3(.011,.019,.045),vec3(.105,.066,.050),exp(-d.y*6.5));
  return mix(c,n,uNight);
}
`;
const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

const ATMOS_FS = COMMON + `void main(){ gl_FragColor=vec4(atmos(dirOf(vUv)),1.); }`;

// Clouds are written for picky desktop compilers (Windows / Direct3D): fixed loop counts, no early exits,
// explicit texture levels everywhere, and the sky colour comes from the baked map instead of being recomputed.
const CLOUD_HEAD = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec2 vUv;
uniform vec3 uSun, uSunL; uniform float uNight, uCover, uDense; uniform vec2 uSeed;
uniform sampler3D uNoise; uniform sampler2D uAtm;
const float PI=3.14159265;
vec3 dirOf(vec2 uv){ float a=(uv.x-.5)*2.*PI, e=(uv.y-.5)*PI; return vec3(cos(e)*cos(a), sin(e), cos(e)*sin(a)); }
vec3 skyAt(vec3 d){ return textureLod(uAtm,vec2(atan(d.z,d.x)/(2.*PI)+.5, asin(clamp(d.y,-1.,1.))/PI+.5),0.).rgb; }
vec4 nz(vec3 p){ return textureLod(uNoise,p,0.); }
float hg(float m,float g){ return (1.-g*g)/(4.*PI*pow(max(1e-4,1.+g*g-2.*g*m),1.5)); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
`;
const CLOUD_FS = CLOUD_HEAD + /* glsl */`
const float H0=1100., H1=2700.;
float shape(vec3 p){
  float h=clamp((p.y-H0)/(H1-H0),0.,1.); vec3 q=p*.00019+vec3(uSeed.x,0.,uSeed.y);
  float base=nz(q).r*.62+nz(q*2.17+.3).r*.38, patchy=nz(q*.19+.7).r;
  float cov=clamp(uCover+(patchy-.5)*.9,0.,1.);
  return base*smoothstep(0.,.07,h)*smoothstep(1.,.18+.5*patchy,h)-(1.-cov)*.62;
}
float dens(vec3 p){ float d=shape(p); vec3 q=p*.00019+vec3(uSeed.x,0.,uSeed.y); float e=nz(q*6.3).g*.6+nz(q*15.).g*.4; return clamp((d-(1.-e)*.24*(1.-.5*d))*4.2,0.,1.)*uDense; }
float densLo(vec3 p){ return clamp((shape(p)-.07)*4.2,0.,1.)*uDense; }
void main(){
  vec3 d=dirOf(vUv); float up=step(.018,d.y), dy=max(d.y,.018), mu=dot(d,uSun);
  float t0=H0/dy, t1=min(H1/dy,t0+9000.), ds=(t1-t0)/float(STEPS), t=t0+ds*hash(gl_FragCoord.xy);
  float Tr=1.; vec3 C=vec3(0.), L=uSunL*mix(3.1,2.2,uNight);
  vec3 amb=skyAt(normalize(vec3(d.x*.3,.8,d.z*.3)))*1.15+skyAt(normalize(vec3(d.x,.12,d.z)))*.35;
  float ph=mix(hg(mu,.72),hg(mu,-.18),.45)*4.*PI*.42+.32;
  vec3 l=normalize(vec3(uSun.x,max(uSun.y,.10),uSun.z));
  for(int i=0;i<STEPS;i++){
    vec3 p=vec3(d.x,dy,d.z)*t; float s=dens(p);
    float od=densLo(p+l*60.)*110.+densLo(p+l*230.)*230.+densLo(p+l*620.)*480.+densLo(p+l*1250.)*760.;
    float b=exp(-od*.0085), b2=exp(-od*.0019)*.42, pw=1.-exp(-s*ds*.03), h=clamp((p.y-H0)/(H1-H0),0.,1.);
    vec3 S=L*ph*max(b,b2)*mix(.55,1.,pw)+amb*(.35+.75*h)+uNight*vec3(.05,.03,.02)*(1.-h);
    float a=1.-exp(-s*ds*.0105); C+=Tr*a*S; Tr*=1.-a; t+=ds;
  }
  float far=1.-exp(-t0/16000.); C=mix(C,skyAt(vec3(d.x,dy,d.z))*(1.-Tr),far*.92);
  float fade=smoothstep(.018,.07,d.y)*up; gl_FragColor=vec4(min(C*fade,vec3(60.)),mix(1.,Tr,fade));
}`;
// last resort for very weak or broken drivers: one flat, softly lit layer, no loops at all
const FLAT_FS = CLOUD_HEAD + /* glsl */`
float f(vec2 p){ vec3 q=vec3(p.x,.4,p.y); float c=nz(q*.9+uSeed.x).r*.55+nz(q*2.3).r*.28+nz(q*6.1).g*.17; return smoothstep(.62-uCover*.5,.86-uCover*.5,c); }
void main(){ vec3 d=dirOf(vUv); float dy=max(d.y,.02); vec2 p=d.xz/dy*.16+uSeed; float a=f(p), s=f(p+normalize(uSun.xz+1e-4)*.03); vec3 c=uSunL*mix(2.4,.7,s)+skyAt(normalize(vec3(d.x*.3,.8,d.z*.3)))*.7;
  float far=exp(-1./(dy*9.)), k=a*.92*smoothstep(.02,.12,d.y); c=mix(skyAt(vec3(d.x,dy,d.z)),c,far); gl_FragColor=vec4(c*k,1.-k); }`;

const SPHERE_FS = /* glsl */`
precision highp float; varying vec3 vDir;
uniform sampler2D uAtm,uCloud; uniform vec3 uSun; uniform vec3 uSunC; uniform float uDrift,uNight,uTime;
const float PI=3.14159265;
vec2 eq(vec3 d){ return vec2(atan(d.z,d.x)/(2.*PI)+.5, asin(clamp(d.y,-1.,1.))/PI+.5); }
float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d=normalize(vDir); vec3 c=textureLod(uAtm,eq(vec3(d.x,max(d.y,.004),d.z)),0.).rgb;
  float cs=cos(uDrift),sn=sin(uDrift); vec4 k=textureLod(uCloud,eq(vec3(d.x*cs-d.z*sn,d.y,d.x*sn+d.z*cs)),0.);
  float mu=dot(d,uSun);
  if(uNight<.5){ c+=uSunC*(smoothstep(.99988,.99996,mu)*60.+pow(max(mu,0.),900.)*1.6+pow(max(mu,0.),60.)*.10); }
  else {
    vec3 q=d*220., i=floor(q); float r=h3(i); vec3 o=fract(q)-.5; float tw=.7+.3*sin(uTime*3.+r*90.);
    c+=step(.992,r)*smoothstep(.30,.0,length(o))*tw*smoothstep(.05,.4,d.y)*mix(vec3(.7,.8,1.),vec3(1.,.85,.7),fract(r*77.))*1.3;
    float disc=smoothstep(.99982,.99988,mu); vec3 mp=d*90.; float cr=.75+.25*sin(mp.x*5.)*sin(mp.y*7.+1.)*sin(mp.z*6.);
    c=mix(c,vec3(1.9,1.8,1.6)*cr,disc)+vec3(.35,.4,.55)*pow(max(mu,0.),700.)*.7+vec3(.12,.15,.22)*pow(max(mu,0.),40.)*.25;
  }
  gl_FragColor=vec4(c*k.a+k.rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function noise3D(n = 48) {                       // r: Perlin-Worley shape, g: worley detail (tileable)
  let s = 1337; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const wor = f => { const p = new Float32Array(f * f * f * 3).map(R); return (x, y, z) => {
      const X = x * f, Y = y * f, Z = z * f, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); let m = 9;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
        const I = (i + a + f) % f, J = (j + b + f) % f, K = (k + c + f) % f, q = (I * f * f + J * f + K) * 3;
        const dx = i + a + p[q] - X, dy = j + b + p[q + 1] - Y, dz = k + c + p[q + 2] - Z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
      return 1 - Math.min(1, Math.sqrt(m)); }; };
  const val = f => { const p = new Float32Array(f * f * f).map(R), S = t => t * t * (3 - 2 * t); return (x, y, z) => {
      const X = x * f, Y = y * f, Z = z * f, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = S(X - i), v = S(Y - j), w = S(Z - k);
      const g = (a, b, c) => p[((i + a) % f) * f * f + ((j + b) % f) * f + (k + c) % f], L = (a, b, t) => a + (b - a) * t;
      return L(L(L(g(0,0,0), g(1,0,0), u), L(g(0,1,0), g(1,1,0), u), v), L(L(g(0,0,1), g(1,0,1), u), L(g(0,1,1), g(1,1,1), u), v), w); }; };
  const v = [val(4), val(8), val(16)], w = [wor(4), wor(8), wor(14)], d = new Uint8Array(n * n * n * 4); let q = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = x / n, b = y / n, c = z / n, P = v[0](a, b, c) * .55 + v[1](a, b, c) * .3 + v[2](a, b, c) * .15;
    const W0 = w[0](a, b, c), W1 = w[1](a, b, c), W2 = w[2](a, b, c), W = W0 * .6 + W1 * .28 + W2 * .12;
    d[q++] = 255 * Math.min(1, Math.max(0, (P * .5 + W * .75) * 1.12 - .12)); d[q++] = 255 * (W1 * .55 + W2 * .45); d[q++] = 0; d[q++] = 255; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

export class Sky {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.noise = noise3D();
    const H = THREE.HalfFloatType, opt = { type: H, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, generateMipmaps: false };
    this.atm = new THREE.WebGLRenderTarget(512, 256, opt); this.cl = new THREE.WebGLRenderTarget(q.sky, q.sky / 2, opt); this.comp = new THREE.WebGLRenderTarget(512, 256, opt);
    this.haze = new THREE.WebGLRenderTarget(64, 32, opt);
    this.u = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunI: { value: 22 }, uNight: { value: 0 }, uHaze: { value: 2 }, uCover: { value: .5 }, uDense: { value: 1 }, uNoise: { value: this.noise }, uSunL: { value: new THREE.Vector3() }, uAtm: { value: this.atm.texture }, uSeed: { value: new THREE.Vector2() }, uSteps: { value: q.skySteps } };
    const M = fs => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: this.u, depthTest: false, depthWrite: false });
    this.M = M; this.mA = M(ATMOS_FS); this.tier = 0;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mA); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    this.su = { uAtm: { value: this.atm.texture }, uCloud: { value: this.cl.texture }, uSun: this.u.uSun, uSunC: { value: new THREE.Color() }, uDrift: { value: 0 }, uNight: this.u.uNight, uTime: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.su, fragmentShader: SPHERE_FS,
      vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.matrixAutoUpdate = false;   // drawn after all solid things, so hidden sky costs nothing
    this.mComp = new THREE.ShaderMaterial({ vertexShader: `varying vec3 vDir; varying vec2 vUv; void main(){ vUv=uv; vDir=vec3(0.); gl_Position=vec4(position.xy,0.,1.); }`, depthTest: false, depthWrite: false, uniforms: this.su,
      fragmentShader: SPHERE_FS.replace('varying vec3 vDir;', 'varying vec2 vUv;').replace('vec3 d=normalize(vDir);', 'float a0=(vUv.x-.5)*2.*PI,e0=(vUv.y-.5)*PI; vec3 d=vec3(cos(e0)*cos(a0),sin(e0),cos(e0)*sin(a0));').replace('*60.+', '*0.+').replace('*1.6+', '*.0+').replace(/#include <(tonemapping|colorspace)_fragment>/g, '')
        .replace('gl_FragColor=vec4(c*k.a+k.rgb,1.);', 'vec3 o_=c*k.a+k.rgb; if(d.y<0.) o_*=mix(vec3(1.),vec3(.34,.30,.26),smoothstep(0.,-.25,d.y)); gl_FragColor=vec4(o_,1.);') });
    this.pm = new THREE.PMREMGenerator(renderer);
  }
  /** 0: full clouds, 1: lighter clouds, 2: flat layer, 3: clear sky */
  setTier(n) { this.tier = n; const w = n === 0 ? this.q.sky : 1024; if (this.cl.width !== w) this.cl.setSize(w, w / 2); this.mC?.dispose(); this.mC = n > 2 ? null : this.M(n === 2 ? FLAT_FS : `#define STEPS ${n ? 24 : this.q.skySteps}\n` + CLOUD_FS); }
  linked(m) { const p = this.r.properties.get(m).currentProgram; return !!p && this.r.getContext().getProgramParameter(p.program, 35714) !== false; }
  /** waits until the graphics card has really finished, without freezing the page */
async done(max) { const gl = this.r.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(), nap = ms => new Promise(r => setTimeout(r, ms)); gl.flush(); if (!f) { await nap(4); return true; } let ok = false;
    for (;;) { await nap(2); const k = gl.clientWaitSync(f, 0, 0); if (k === gl.ALREADY_SIGNALED || k === gl.CONDITION_SATISFIED) { ok = true; break; } if (k === gl.WAIT_FAILED || gl.isContextLost() || performance.now() - t0 > max) break; } gl.deleteSync(f); return ok; }
  async clouds(onP) {                                     // thin strips whose height adapts, so no single job is long
    const W = this.cl.width, H = this.cl.height, gl = this.r.getContext(), lim = this.q.patient ? 1e9 : this.tier ? 4000 : 8000, t0 = performance.now(), cc = this.r.getClearColor(new THREE.Color()), ca = this.r.getClearAlpha(); let y = H >> 1, h = 4;
    this.r.setRenderTarget(this.cl); this.r.setClearColor(0, 1); this.r.clear(); this.r.setClearColor(cc, ca); if (!this.mC) return true; if (this.tier === 2) { this.pass(this.mC, this.cl); return this.linked(this.mC); }
    this.cl.scissorTest = true; let ok = true; while (y < H) { const n = Math.min(h, H - y), t = performance.now(); this.cl.scissor.set(0, y, W, n); this.pass(this.mC, this.cl); if (y === H >> 1 && !this.linked(this.mC)) { ok = false; break; } if (!await this.done(Math.min(lim, y === H >> 1 ? 5000 : 1500))) { ok = false; break; } const ms = performance.now() - t; if (y > H >> 1) h = Math.max(2, Math.min(64, Math.round(h * (ms > 20 ? .5 : ms < 10 ? 1.6 : 1))));   // aim for 10-20 ms of work
      y += n; onP((y - H / 2) / (H / 2)); const el = performance.now() - t0; if (gl.isContextLost() || !document.hidden && (el > lim || (el > lim * .4 && el / ((y - H / 2) / (H / 2)) > lim * 1.6))) { ok = y >= H; break; } }
    this.cl.scissorTest = false; return ok; }
  pass(mat, rt) { const o = this.r.getRenderTarget(); this.quad.material = mat; this.r.setRenderTarget(rt); this.r.render(this.sc, this.cam); this.r.setRenderTarget(o); }
  /** s: {az, el (deg), haze, cover, dense, night, seed}. Clouds bake in strips so phones never freeze. */
  async bake(s, onProgress, wait) {
    const a = s.az * Math.PI / 180, e = s.el * Math.PI / 180, u = this.u;
    u.uSun.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)).normalize();
    u.uNight.value = s.night ? 1 : 0; u.uHaze.value = s.haze; u.uCover.value = s.cover; u.uDense.value = s.dense ?? 1; u.uSeed.value.set(s.seed * .37, s.seed * .71);
    if (this.builtFor !== this.q.skySteps + ':' + this.q.sky) { this.builtFor = this.q.skySteps + ':' + this.q.sky; this.setTier(0); } else { const w = this.tier ? 1024 : this.q.sky; if (this.cl.width !== w) this.cl.setSize(w, w / 2); }
    this.pass(this.mA, this.atm); this.pass(this.mA, this.haze);
    // sun colour on the ground, same maths as the shader
    const T = (l => { const RE = 6360e3, RA = 6440e3, p = [0, RE + 60, 0], b = p[1] * l.y, L = -b + Math.sqrt(b * b - (p[1] * p[1] - RA * RA)); let dr = 0, dm = 0, d0 = 0, n = 32;
      for (let i = 0; i < n; i++) { const t = L * (i + .5) / n, h = Math.max(0, Math.hypot(l.x * t, p[1] + l.y * t, l.z * t) - RE); dr += Math.exp(-h / 8000) * L / n; dm += Math.exp(-h / 1300) * L / n; d0 += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * L / n; }
      return [[5.8e-6, 3.5e-6, .65e-6], [13.5e-6, 4.4e-6, 1.881e-6], [33.1e-6, 5.7e-6, .085e-6]].map(([B, M, O]) => Math.exp(-(B * dr + M * s.haze * 1.1 * dm + O * d0))); })(u.uSun.value.clone().setY(Math.max(.02, u.uSun.value.y)).normalize());
    this.sunColor = s.night ? new THREE.Color(.45, .56, .85) : new THREE.Color(...T); this.su.uSunC.value.copy(this.sunColor); s.night ? u.uSunL.value.set(.048, .061, .088) : u.uSunL.value.set(...this.sunColor.toArray()).multiplyScalar(u.uSunI.value * .055);
    const o = this.r.getRenderTarget(), ac = this.r.autoClear; this.r.autoClear = false;
    for (;;) { let ok = false; try { ok = await this.clouds(p => onProgress && onProgress(p)); } catch (e) { console.warn('cloud pass failed', e); } this.cl.scissorTest = false; if (ok || this.tier > 2) break; console.info('Sky: using a lighter cloud pass'); this.setTier(this.tier + 1); }
    this.r.setRenderTarget(o); this.r.autoClear = ac;
    this.pass(this.mComp, this.comp);
    this.comp.texture.mapping = THREE.EquirectangularReflectionMapping;
    if (this.env) this.env.dispose(); this.env = this.pm.fromEquirectangular(this.comp.texture); return this.env.texture;
  }
}
