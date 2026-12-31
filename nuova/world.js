/* Mondo 3D: terreno, sole e ombre reali, piste, impianti, alberi, case, pallino */
(function () {
const T = THREE, W = {};
const PC = [0x0b63c7, 0xd61f2c, 0x15181c], hyp = Math.hypot;
W.PC = PC;
async function gun(b64) { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
W.load = async function (terrain, land, net, bmp) {
  const { w, h, x0, y0, c } = terrain;
  const grid = async t => { const raw = await gun(t.z), N = t.w*t.h, Q = new Float32Array(N), up = new Int32Array(t.w); for (let j = 0; j < t.h; j++) { let v = 0; for (let i = 0; i < t.w; i++) { const k = j*t.w+i; v = (v + raw[k] + raw[k+N]*256) & 65535; up[i] = (up[i]+v) & 65535; Q[k] = up[i]*t.q+t.o; } } return Q; };
  const Z = await grid(terrain); W.ar = Object.assign({}, W.arJ, { Z: await grid(W.arJ) }); W.arJ = null; terrain.z = '';
  W.g = { w, h, x0, y0, c, Z }; W.net = net;
  W.H = (x, y) => { let u = (x-x0)/c, v = (y0-y)/c; u = Math.max(0, Math.min(w-1.001, u)); v = Math.max(0, Math.min(h-1.001, v)); const i = u|0, j = v|0, a = u-i, b = v-j, k = j*w+i; return (Z[k]*(1-a)+Z[k+1]*a)*(1-b)+(Z[k+w]*(1-a)+Z[k+w+1]*a)*b; };
  const fb = await gun(land.b); W.forest = (x, y) => { const i = (x-x0)/(c*(w-1))*land.w|0, j = (y0-y)/(c*(h-1))*land.h|0; if (i < 0 || j < 0 || i >= land.w || j >= land.h) return 0; const k = j*land.w+i; return fb[k>>3] >> (7-(k&7)) & 1; };
  W.land = land; W.bmp = bmp;
  for (const e of net.edges) e.sm = smooth(e.p);
};
const smooth = W.smooth = p => { if (p.length < 4) return p; let q = p.map(a => [a[0], a[1], a[2]]); for (let k = 0; k < 3; k++) q = q.map((a, i) => i && i < q.length-1 ? [(q[i-1][0]+2*a[0]+q[i+1][0])/4, (q[i-1][1]+2*a[1]+q[i+1][1])/4, a[2]] : a); const o = [q[0]]; for (let i = 1; i < q.length; i++) { const a = q[i-1], b = q[i]; o.push([a[0]*.75+b[0]*.25, a[1]*.75+b[1]*.25, a[2]], [a[0]*.25+b[0]*.75, a[1]*.25+b[1]*.75, b[2]]); } o.push(q[q.length-1]); return o; };
W.init = function (canvas) {
  const mob = W.mob = Math.min(innerWidth, innerHeight) < 620;
  const r = W.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(W.pr = Math.min(devicePixelRatio || 1, mob ? 2.5 : 2));
  const s = W.s = new T.Scene(); W.cam = new T.PerspectiveCamera(48, 1, 20, 110000); W.cam.position.set(-1500, 9500, 11500);
  s.fog = new T.Fog(0xc3d7e8, 14000, 95000); s.background = new T.Color(0xbcd6ec);
  W.sunL = new T.DirectionalLight(0xfff1dc, .85); s.add(W.sunL, new T.HemisphereLight(0xdcebff, 0x8f9aa8, .62));
  const ct = W.ct = new T.MapControls(W.cam, canvas); ct.enableDamping = true; ct.dampingFactor = .09; ct.maxPolarAngle = 1.42; ct.minDistance = 120; ct.maxDistance = 24000; ct.screenSpacePanning = false; ct.touches = { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_PAN }; ct.target.set(300, 1700, 600);
  terrain(); around(); sky(); ribbons(); poles(); lifts(); houses(); trees(); hero();
};
/* ---- sole ---- */
W.sun = function (date, min) {
  const [Y, M, D] = date.split('-').map(Number), n = Math.floor((Date.UTC(Y, M-1, D) - Date.UTC(Y, 0, 0)) / 864e5), B = 2*Math.PI*(n-81)/364, eot = 9.87*Math.sin(2*B)-7.53*Math.cos(B)-1.5*Math.sin(B);
  const dst = date >= Y + '-03-28' && date < Y + '-10-25' ? 2 : 1, ha = ((min/60 - dst) + 11.7/15 + eot/60 - 12) * Math.PI/12, dec = 23.45*Math.PI/180*Math.sin(2*Math.PI*(284+n)/365), la = 46.55*Math.PI/180;
  const sa = Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha), x = -Math.cos(dec)*Math.sin(ha), y = Math.cos(la)*Math.sin(dec)-Math.sin(la)*Math.cos(dec)*Math.cos(ha), q = hyp(x, y);
  return { alt: Math.asin(sa), x: x/q, y: y/q };   // x est, y nord
};
W.lit = function (x, y, su, z0) { if (su.alt < .01) return 0; const t = Math.tan(su.alt), c = W.g.c; let z = (z0 ?? W.H(x, y)) + 4; for (let d = c*2; d < 9000; d += d < 900 ? c*2 : c*5) { const h = z + d*t; if (h > 3250) return 1; if (W.H(x+su.x*d, y+su.y*d) > h) return 0; } return 1; };
let shT, shA, shW, shH, lastSun = -1e9;
W.setSun = function (date, min) {
  if (Math.abs(min - lastSun) < 12) return; lastSun = min;
  const su = W.sun(date, min), a = Math.max(.03, su.alt), g = W.g; W.su = su;
  const v = new T.Vector3(su.x*Math.cos(a), Math.sin(a), -su.y*Math.cos(a)); W.sunL.position.copy(v).multiplyScalar(1000); W.tm.uniforms.sun.value.copy(v);
  const warm = Math.min(1, Math.max(0, (a-.05)/.3)); W.tm.uniforms.sc.value.setRGB(1, .8+.17*warm, .6+.32*warm);
  // mappa d'ombra: marcia sul profilo del terreno verso il sole
  const st = 4, tn = Math.tan(a)*g.c*st, mx = Math.max(Math.abs(su.x), Math.abs(su.y)), dx = su.x/mx, dy = -su.y/mx, dz = tn/mx;
  for (let j = 0; j < shH; j++) for (let i = 0; i < shW; i++) { let x = i, y = j, z = g.Z[Math.min(g.h-1, j*st)*g.w+Math.min(g.w-1, i*st)]+5, l = 255; for (let k = 0; k < 170; k++) { x += dx; y += dy; z += dz; if (z > 3240 || x < 0 || y < 0 || x > shW-1 || y > shH-1) break; if (g.Z[(y|0)*st*g.w+(x|0)*st] > z) { l = 0; break; } } shA[j*shW+i] = l; }
  shT.needsUpdate = true;
};
/* ---- terreno ---- */
function terrain() {
  const g = W.g, tx = new T.Texture(W.bmp); tx.flipY = false; tx.anisotropy = Math.min(8, W.r.capabilities.getMaxAnisotropy()); tx.generateMipmaps = true; tx.minFilter = T.LinearMipmapLinearFilter; tx.needsUpdate = true;
  shW = (g.w+3)>>2; shH = (g.h+3)>>2; shA = new Uint8Array(shW*shH).fill(255); shT = new T.DataTexture(shA, shW, shH, T.RedFormat); shT.minFilter = shT.magFilter = T.LinearFilter; shT.unpackAlignment = 1; shT.needsUpdate = true;
  const nt = new T.Texture(W.nbmp); nt.flipY = false; nt.generateMipmaps = true; nt.minFilter = T.LinearMipmapLinearFilter; nt.anisotropy = tx.anisotropy; nt.needsUpdate = true;
  const m = W.tm = new T.ShaderMaterial({ uniforms: { slp: { value: 0 }, mm: { value: .22 }, map: { value: tx }, nm: { value: nt }, sh: { value: shT }, sun: { value: new T.Vector3(0, 1, 0) }, soft: { value: 1 }, sc: { value: new T.Color(1, .95, .88) }, fc: { value: W.s.fog.color }, fr: { value: new T.Vector2(14000, 95000) }, cp: { value: W.cam.position } },
    vertexShader: `varying vec2 u;varying vec3 w;varying float d;attribute vec2 tuv;void main(){u=tuv;w=position;vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float mm,slp;uniform sampler2D map,nm,sh;uniform vec3 sun,sc,fc,cp;uniform vec2 fr;uniform float soft;varying vec2 u;varying vec3 w;varying float d;
      float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 c=texture2D(map,u).rgb;float s=texture2D(sh,u).r;vec3 q=texture2D(nm,u).rgb*2.-1.;vec3 N=normalize(vec3(q.x,q.z,-q.y));vec3 N0=N;vec3 V=normalize(cp-w);
      float near=1.-smoothstep(40.,700.,d);float snow=smoothstep(.72,.9,min(c.r,c.b));
      if(near>0.){vec2 p=w.xz;float a=ns(p*.22),b=ns(p*.9),e=ns(p*vec2(3.1,2.7));vec2 g=vec2(ns(p*.22+vec2(.35,0.))-a,ns(p*.22+vec2(0.,.35))-a)*.55+vec2(ns(p*.9+vec2(.3,0.))-b,ns(p*.9+vec2(0.,.3))-b)*.28;N=normalize(N-vec3(g.x,0.,g.y)*near*.8);c=mix(c,vec3(.95,.965,.985)*(.965+.05*e),near*snow*.85);c*=1.+(b-.5)*.05*near;}
      float dl=max(0.,dot(N,sun)),l=dl/max(.35,sun.y+.25);float S=mix(s,1.,soft*.55);
      vec3 li=vec3(.64,.70,.80)*(.62+.38*N.y)*(1.+soft*.14)+sc*S*min(l,1.15)*.40;c*=li;
      vec3 H=normalize(sun+V);c+=sc*S*snow*pow(max(0.,dot(N,H)),34.)*.10;
      if(d<90.){vec2 p=floor(w.xz*9.);float k=h(p);float tw=step(.9935,k)*max(0.,sin(k*900.+dot(V.xz,vec2(60.,47.))));c+=S*snow*tw*(1.-d/90.)*.7;}
      float mL=dot(c,vec3(.3,.55,.15));c=mix(c,mix(vec3(.60,.70,.70),vec3(.975,.985,1.),smoothstep(.12,.78,mL)),.78*mm);if(slp>0.){float t=sqrt(max(0.,1.-N0.y*N0.y))/max(.05,N0.y);vec3 k=t<.35?vec3(1.,.85,.30):t<.45?vec3(1.,.58,.15):t<.60?vec3(.89,.22,.18):vec3(.48,.18,.56);float g=dot(c,vec3(.33));c=mix(vec3(g*.25+.72),k*(.55+.5*g),smoothstep(.235,.265,t)*.82);}vec3 fg=mix(fc,sc*1.02,pow(max(0.,dot(-V,sun)),6.)*.5);gl_FragColor=vec4(mix(c,fg,smoothstep(fr.x,fr.y,d)*.95),1.);}` });
  const mkIdx = (Q, st) => { const n = Q+1, a = [], S = n*n; for (let j = 0; j < Q; j += st) for (let i = 0; i < Q; i += st) { const p = j*n+i, q = p+st, r = p+st*n, t = r+st; ((i+j)/st & 1) ? a.push(p, r, q, q, r, t) : a.push(p, r, t, p, t, q); }
    for (let i = 0; i < Q; i += st) for (const [p, q, k] of [[i, i+st, 0], [Q*n+i+st, Q*n+i, 1], [(i+st)*n, i*n, 2], [i*n+Q, (i+st)*n+Q, 3]]) { const o = S+k*n, u = k < 2 ? p%n : p/n|0, v = k < 2 ? q%n : q/n|0; a.push(p, q, o+u, q, o+v, o+u); } return new T.BufferAttribute(new Uint16Array(a), 1); };
  const geo = (ci, cj, Q, st) => { const n = Q+1, V = n*n+4*n, P = new Float32Array(V*3), U = new Float32Array(V*2); let k = 0;
    const put = (i, j, dr) => { i = Math.min(g.w-1, ci+i*st); j = Math.min(g.h-1, cj+j*st); P[k*3] = g.x0+i*g.c; P[k*3+1] = g.Z[j*g.w+i]-dr; P[k*3+2] = -(g.y0-j*g.c); U[k*2] = i/(g.w-1); U[k*2+1] = j/(g.h-1); k++; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(i, j, 0); for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) e === 0 ? put(i, 0, 60) : e === 1 ? put(i, Q, 60) : e === 2 ? put(0, i, 60) : put(Q, i, 60);
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(P, 3)); b.setAttribute('tuv', new T.BufferAttribute(U, 2)); b.computeBoundingSphere(); return b; };
  const I = [mkIdx(64, 1), mkIdx(64, 2), mkIdx(64, 4)], F = mkIdx(128, 1); W.ch = [];
  for (let cj = 0; cj < g.h-1; cj += 128) for (let ci = 0; ci < g.w-1; ci += 128) { const b = geo(ci, cj, 64, 2); b.setIndex(I[2]); const o = new T.Mesh(b, m); o.matrixAutoUpdate = false; W.s.add(o); W.ch.push({ o, b, ci, cj, c: b.boundingSphere.center, r: b.boundingSphere.radius, l: 2, f: null, u: 0 }); }
  let tk = 0; W.lod = near => { const p = W.cam.position, f = W.mob ? .6 : 1; let made = 0; tk++; for (const q of W.ch) { const D = Math.max(Math.abs(p.x-q.c.x), Math.abs(p.z-q.c.z))-670, d = p.distanceTo(q.c)-q.r, fine = near && D < (W.mob ? 250 : 900);
      if (fine && !q.f && made < 1) { made++; const b = geo(q.ci, q.cj, 128, 1); b.setIndex(F); q.f = new T.Mesh(b, m); q.f.matrixAutoUpdate = false; W.s.add(q.f); } if (fine) q.u = tk; const on = fine && q.f; if (q.f) { q.f.visible = !!on; if (tk-q.u > 1500) { W.s.remove(q.f); q.f.geometry.dispose(); q.f = null; } } q.o.visible = !on;
      const l = d < 4500*f ? 0 : d < 11000*f ? 1 : 2; if (l !== q.l) { q.l = l; q.b.setIndex(I[l]); } } };
}
/* montagne attorno all'area: Marmolada, Catinaccio, Tofane, Sass de Putia */
function around() {
  const a = W.ar, g = W.g, P = new Float32Array(a.w*a.h*3), I = [], st = W.mob ? 2 : 1; for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) { const k = j*a.w+i; P[k*3] = a.x0+i*a.c; P[k*3+1] = a.Z[k]; P[k*3+2] = -(a.y0-j*a.c); }
  for (let j = 0; j+st < a.h; j += st) for (let i = 0; i+st < a.w; i += st) { const p = j*a.w+i, q = p+st, r = p+st*a.w; I.push(p, r, q, q, r, r+st); }
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(P, 3)); b.setIndex(I); b.computeVertexNormals(); const x1 = g.x0+(g.w-1)*g.c, y1 = g.y0-(g.h-1)*g.c;
  const m = new T.ShaderMaterial({ uniforms: Object.assign({}, W.tm.uniforms, { box: { value: new T.Vector4(g.x0+30, x1-30, -g.y0+30, -y1-30) } }), extensions: { derivatives: true }, vertexShader: 'varying vec3 w,n;varying float d;void main(){w=position;n=normal;vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: `uniform float mm;uniform vec3 sun,sc,fc,cp;uniform vec2 fr;uniform vec4 box;varying vec3 w,n;varying float d;float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){if(w.x>box.x&&w.x<box.y&&w.z>box.z&&w.z<box.w)discard;vec3 N=normalize(n);float a=ns(w.xz/900.)*.6+ns(w.xz/260.)*.4,e=ns(w.xz/90.);vec3 c=vec3(.95,.965,.985);
    float f=smoothstep(.36,.46,a)*(1.-smoothstep(1950.,2150.,w.y+a*300.));c=mix(c,vec3(.19,.27,.26)*(.8+.4*e),f*.92);float r=smoothstep(.86,.70,N.y+e*.06)*smoothstep(1500.,2100.,w.y);c=mix(c,vec3(.58,.53,.50)*(.85+.3*e),r*.9);
    c*=vec3(.64,.70,.80)*(.62+.38*N.y)+sc*min(max(0.,dot(N,sun))/max(.35,sun.y+.25),1.15)*.40;float mL=dot(c,vec3(.3,.55,.15));c=mix(c,mix(vec3(.60,.70,.70),vec3(.975,.985,1.),smoothstep(.12,.78,mL)),.78*mm);vec3 V=normalize(cp-w);vec3 fg=mix(fc,sc*1.02,pow(max(0.,dot(-V,sun)),6.)*.5);gl_FragColor=vec4(mix(c,fg,smoothstep(fr.x,fr.y,d)*.95),1.);}` });
  const o = new T.Mesh(b, m); o.matrixAutoUpdate = false; W.s.add(o);
}
function sky() {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { sun: W.tm.uniforms.sun, sc: W.tm.uniforms.sc }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;uniform vec3 sun,sc;float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 v=normalize(p);float y=v.y;vec3 c=mix(vec3(.76,.85,.92),vec3(.20,.45,.76),pow(smoothstep(-.03,.75,y),.7));float s=max(0.,dot(v,sun));c=mix(c,sc,pow(s,7.)*.32);c+=sc*(pow(s,380.)*.55+smoothstep(.99965,.9998,s));
    if(y>.03){vec2 q=v.xz/(y+.12);float f=ns(q*vec2(1.4,3.6))*.5+ns(q*vec2(3.1,8.)+4.)*.3+ns(q*vec2(8.,17.))*.2;c=mix(c,vec3(1.),smoothstep(.52,.86,f)*.5*smoothstep(.03,.2,y));}gl_FragColor=vec4(c,1.);}` });
  W.sky = new T.Mesh(new T.SphereGeometry(100000, 24, 16), m); W.sky.renderOrder = -10; W.s.add(W.sky);
}
/* ---- nastri: larghezza che si adatta alla distanza ---- */
const RV = `attribute vec3 dir;attribute vec4 dat;uniform float px,mn,mx,lift;varying float v,L,dd;varying vec3 col;attribute vec3 color;
  void main(){vec4 c=modelViewMatrix*vec4(position,1.);float d=max(1.,-c.z);float w=clamp(d*px,mn,mx);vec3 p=position+dir*dat.x*w;p.y+=dat.x*w*dat.y+lift;vec4 e=modelViewMatrix*vec4(p,1.);float k=min(.35,(w*.55+d*.004)/d);e.xyz*=1.-k;v=dat.x;L=dat.z;dd=d;col=color;gl_Position=projectionMatrix*e;}`;
const RF = `uniform float op,near,time,mode;varying float v,L,dd;varying vec3 col;void main(){float a=abs(v),fw=max(fwidth(v),.0001),aa=smoothstep(0.,1.6*fw,1.-a);
  if(mode>1.5){float s=fract(L/90.-time*.6-a*.35);vec3 c=mix(vec3(1.,.80,0.),vec3(1.,.95,.55),smoothstep(.55,.6,s)*(1.-smoothstep(.8,.85,s)));gl_FragColor=vec4(c,op*aa);return;}
  if(mode>.5){gl_FragColor=vec4(col,op*aa);return;}
  float n=near*(1.-smoothstep(500.,1400.,dd));float e=smoothstep(.72-fw,.72+fw,a);vec3 c=mix(col,vec3(1.),e*(1.-n));float E=smoothstep(.955,.97,a);float cd=1.-smoothstep(12.,120.,dd);float st=.5+.5*sin(v*170.);float ed=1.-smoothstep(.80,.93,a);vec3 nc=mix(mix(vec3(.58,.67,.82),vec3(.86,.91,.98),st),col,E);float al=mix(op,max(E*.55,ed*(.07+.13*cd)),n);if(n>.5)c=nc;gl_FragColor=vec4(c,al*aa);}`;
function rib(lines, o) {
  const P = [], D = [], A = [], C = [], I = []; const H = o.H || W.H;
  for (const l of lines) { const p = l.p, n = p.length; if (n < 2) continue; const b = P.length/3; let s = 0;
    for (let i = 0; i < n; i++) { const wd = Math.min(4, Math.max(1, i), Math.max(1, n-1-i)), a = p[Math.max(0, i-wd)], z = p[Math.min(n-1, i+wd)]; let dx = z[0]-a[0], dy = z[1]-a[1], q = hyp(dx, dy) || 1; dx /= q; dy /= q; if (i) s += hyp(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]);
      const nx = -dy, ny = dx, y = p[i][3] ? p[i][2] : H(p[i][0], p[i][1]), t = p[i][3] ? 0 : (H(p[i][0]+nx*10, p[i][1]+ny*10)-H(p[i][0]-nx*10, p[i][1]-ny*10))/20;
      for (const sd of [-1, 1]) { P.push(p[i][0], y, -p[i][1]); D.push(nx, 0, -ny); A.push(sd, t, s, 0); C.push(l.c[0], l.c[1], l.c[2]); } if (i) { const k = b+i*2; I.push(k-2, k-1, k, k, k-1, k+1); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('dir', new T.Float32BufferAttribute(D, 3)); g.setAttribute('dat', new T.Float32BufferAttribute(A, 4)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new T.ShaderMaterial({ vertexShader: RV, fragmentShader: RF, extensions: { derivatives: true }, transparent: true, side: T.DoubleSide, depthWrite: false, uniforms: { px: { value: o.px }, mn: { value: o.mn }, mx: { value: o.mx }, lift: { value: o.lift || .4 }, op: { value: o.op || 1 }, near: { value: 0 }, time: { value: 0 }, mode: { value: o.mode || 0 } } });
  const r = new T.Mesh(g, m); r.renderOrder = o.ro || 1; r.frustumCulled = false; W.s.add(r); return r;
}
const rgb = h => [(h>>16&255)/255, (h>>8&255)/255, (h&255)/255];
const parts = W.parts = e => e.runs.length && e.sm !== e.p ? e.runs.map(([a, b, z]) => ({ p: e.sm.slice(a*2, b*2+2), k: z ? 0 : e.c, c: rgb(PC[z ? 0 : e.c]) })) : [{ p: e.sm, k: e.c, c: rgb(PC[e.c]) }];
/* pezzo di pista tra due distanze, sulla linea disegnata */
const cut = (e, a, z) => { const p = e.sm, c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i-1] + hyp(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1])); const k = c[c.length-1]/e.L, at = d => { let i = 1; while (i < p.length-1 && c[i] < d) i++; const t = Math.max(0, Math.min(1, (d-c[i-1])/((c[i]-c[i-1]) || 1))); return p[i].map((v, j) => p[i-1][j]+(v-p[i-1][j])*t); }; a *= k; z *= k; return [at(a), ...p.filter((_, i) => c[i] > a+1 && c[i] < z-1), at(z)]; };
const steep = E => E.flatMap(e => e.st.map(q => ({ p: cut(e, q.a, q.z), c: [1, .48, 0] })));
function ribbons() {
  const all = W.net.edges.filter(e => e.k === 'p').flatMap(parts);
  W.rp = [0, 1, 2].map(c => rib(all.filter(q => q.k === c), { px: W.mob ? .0072 : .0046, mn: 13, mx: 75, ro: 3-c }));
  W.rs = rib(steep(W.net.edges.filter(e => e.k === 'p')), { px: W.mob ? .0050 : .0032, mn: 9, mx: 52, ro: 4.7, mode: 1, lift: .55 });
}
/* piste scelte da te: bordo giallo, sempre ben visibili, dentro o fuori dal giro */
W.mark = E => { for (const k of ['rm', 'rn', 'ro']) if (W[k]) { W.s.remove(W[k]); W[k].geometry.dispose(); W[k].material.dispose(); W[k] = null; } if (!E.length) return;
  W.rm = rib(E.map(e => ({ p: e.sm, c: [1, .78, 0] })), { px: W.mob ? .029 : .018, mn: 14, mx: 160, ro: 4, lift: .45 }); W.rn = rib(E.flatMap(parts), { px: W.mob ? .0111 : .0065, mn: 10, mx: 74, ro: 4.5, lift: .48 }); W.ro = rib(steep(E), { px: W.mob ? .0111 : .0065, mn: 10, mx: 74, ro: 4.8, mode: 1, lift: .6 }); };
W.setRoute = function (steps, hot) {
  for (const k of ['rg', 'rr', 'rl', 'rh']) if (W[k]) { W.s.remove(W[k]); W[k].geometry.dispose(); W[k].material.dispose(); W[k] = null; }
  for (const r of W.rp) r.material.uniforms.op.value = steps ? .36 : 1; W.rs.material.uniforms.op.value = steps ? .4 : 1; W.ll.material.uniforms.op.value = steps ? .4 : .95;
  if (!steps) return; const px = W.mob ? .0150 : .0088, ln = steps.filter(s => s.pts.length > 1 && s.k !== 'r');
  W.rg = rib(ln.filter(s => s.k !== 'u').map(s => ({ p: s.k === 'p' ? s.line || s.pts : s.pts, c: [.06, .125, .17] })), { px, mn: 11, mx: 100, mode: 2, ro: 5, lift: .5 });
  W.rl = rib(ln.filter(s => s.k === 'u').map(s => ({ p: cable(s.l, s.rev), c: [.06, .125, .17] })), { px: px*.42, mn: .6, mx: 30, mode: 1, ro: 5 });
  W.rr = rib(ln.filter(s => s.k === 'p').flatMap(s => s.arcs.flatMap(a => parts(a.e))), { px: px*.74, mn: 13, mx: 74, ro: 6, mode: 0, lift: .7 }); W.flat(W.map2 !== false);
  const hs = steep([...new Set(ln.filter(s => s.k === 'p').flatMap(s => s.arcs.map(a => a.e)))]); if (hs.length) W.rh = rib(hs, { px: px*.56, mn: 9, mx: 56, ro: 7, mode: 1, lift: .9 });
};
/* sulla mappa il giro ha il bordo bianco, seguendo lo sciatore diventa la riga gialla da seguire */
W.live = on => { W.rs.visible = !on; W.lv = on; W.nav.visible = on; W.me.visible = !on; for (const r of W.rp) r.material.uniforms.op.value = on ? .8 : .14; if (W.rr) W.rr.visible = !on; W.ll.material.uniforms.op.value = on ? .8 : .18; W.flat(!on); };
W.flat = on => { W.map2 = on; if (W.tm) W.tm.uniforms.mm.value = on ? .22 : 0; if (W.rg) W.rg.material.uniforms.mode.value = on ? 1 : 2; if (W.rl) W.rl.material.uniforms.mode.value = on ? 1 : 2; };
/* ---- paletti colorati ai bordi, come in pista ---- */
function poles() {
  const M = W.mob ? 700 : 1500, pg = new T.CylinderGeometry(.045, .055, 2.3, 6), bg = new T.CylinderGeometry(.42, .42, .07, 18); pg.translate(0, 1.15, 0); bg.rotateZ(Math.PI/2); bg.translate(0, 2.25, 0);
  const a = new T.InstancedMesh(pg, new T.MeshLambertMaterial({ color: 0xd98a2b, emissive: 0x3a2208 }), M), b = new T.InstancedMesh(bg, new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222222 }), M), o = new T.Object3D(), C = PC.map(c => new T.Color(c)); a.frustumCulled = b.frustumCulled = false; a.count = b.count = 0; W.s.add(a, b); let lx = 1e9, ly = 0; b.setColorAt(0, C[0]);
  W.stake = (x, y, on) => { a.visible = b.visible = on; if (!on || hyp(x-lx, y-ly) < 140) return; lx = x; ly = y; let n = 0; const R = W.mob ? 480 : 760, E = W.net.edges.filter(e => e.k === 'p' && e.L > 30 && e.sm.some(q => Math.abs(q[0]-x) < R && Math.abs(q[1]-y) < R)), cl = E.flatMap(e => e.sm.filter((q, i) => i%2 === 0).map(q => [q[0], q[1], e.i])).filter(q => hyp(q[0]-x, q[1]-y) < R+30);
    for (const e of E) { let s = 12; for (let i = 1; i < e.sm.length && n < M-2; i++) { const p = e.sm[i-1], q = e.sm[i], d = hyp(q[0]-p[0], q[1]-p[1]) || 1e-6; while (s < d) { const t = s/d, X = p[0]+(q[0]-p[0])*t, Y = p[1]+(q[1]-p[1])*t, nx = -(q[1]-p[1])/d, ny = (q[0]-p[0])/d; s += 32; if (hyp(X-x, Y-y) > R) continue; for (const k of [-13.2, 13.2]) { const u = X+nx*k, v = Y+ny*k; if (cl.some(c => Math.abs(c[0]-u) < 12.4 && Math.abs(c[1]-v) < 12.4 && hyp(c[0]-u, c[1]-v) < 12.2)) continue; o.position.set(u, W.H(u, v)-.1, -v); o.rotation.set(0, Math.atan2(ny, nx)+Math.PI/2, 0); o.updateMatrix(); a.setMatrixAt(n, o.matrix); b.setMatrixAt(n, o.matrix); b.setColorAt(n++, C[e.c]); } } s -= d; } }
    a.count = b.count = n; a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = b.instanceColor.needsUpdate = true; };
}
/* unione di pezzi con colore per vertice */
function merge(parts) { const P = [], N = [], C = [], I = []; for (const [g, c, c2] of parts) { const p = g.attributes.position, n = g.attributes.normal, b = P.length/3, ix = g.index; let lo = 1e9, hi = -1e9; for (let i = 0; i < p.count; i++) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); } const A = new T.Color(c), B = new T.Color(c2 ?? c); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); const t = Math.pow((p.getY(i)-lo)/(hi-lo || 1), .8); C.push(A.r+(B.r-A.r)*t, A.g+(B.g-A.g)*t, A.b+(B.b-A.b)*t); } if (ix) for (let i = 0; i < ix.count; i++) I.push(b+ix.getX(i)); else for (let i = 0; i < p.count; i++) I.push(b+i); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; }
const bx = (w, h, d, x = 0, y = 0, z = 0, rz = 0) => { const g = new T.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; }, cyl = (a, b, h, x = 0, y = 0, z = 0, s = 8) => { const g = new T.CylinderGeometry(a, b, h, s); g.translate(x, y, z); return g; };
const vcm = o => new T.MeshLambertMaterial(Object.assign({ vertexColors: true, emissive: 0x1c2126 }, o));
const cabin = () => merge([[cyl(1.15, 1.0, .9, 0, -.55, 0, 14), 0xc9262f], [cyl(1.18, 1.15, 1.15, 0, .45, 0, 14), 0x20303c, 0x4a6474], [cyl(.75, 1.2, .28, 0, 1.15, 0, 14), 0xeef2f5], [cyl(.06, .06, 1.9, 0, 2.2, 0, 6), 0x59626c]]);
const chair = () => merge([[bx(.5, .1, 2.5, 0, -.45, 0), 0x252c33], [bx(.1, .75, 2.5, -.28, -.08, 0, .15), 0x252c33], [bx(.07, .07, 2.6, .35, -.1, 0), 0x9aa5ae], [bx(.07, 2, .07, -.3, 1.15, 0), 0x7d8790], [bx(.4, .07, .07, -.12, 2.12, 0), 0x7d8790], [bx(.35, .05, 2.4, .42, -.85, 0), 0x9aa5ae]]);
/* ---- impianti ---- */
function cable(l, rev) {
  if (l._c) return rev ? l._c.slice().reverse() : l._c; const out = [], ground = l.ty === 'platter' || l.ty === 'bus' || l.ty === 'funicular' || l.ty === 'rope_tow' || l.ty === 'magic_carpet', hi = l.ty === 'gondola' || l.ty === 'cable_car' ? 13 : 9, p = l.p;
  const top = i => W.H(p[i][0], p[i][1]) + (ground ? 4 : i === 0 || i === p.length-1 ? 5 : hi);
  for (let i = 1; i < p.length; i++) { const d = hyp(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]), n = Math.max(1, Math.ceil(d/45)), a = top(i-1), b = top(i); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k/n, x = p[i-1][0]+(p[i][0]-p[i-1][0])*t, y = p[i-1][1]+(p[i][1]-p[i-1][1])*t, h = W.H(x, y); out.push([x, y, ground ? h+(l.ty === 'platter' ? 5 : 1.5) : Math.max(a+(b-a)*t-d*.018*4*t*(1-t), h+4), 1]); } }
  l._c = out; return rev ? out.slice().reverse() : out;
}
W.cable = cable;
function lifts() {
  const L = W.net.lifts.filter(l => l.ty !== 'magic_carpet' && l.ty !== 'rope_tow'); W.ll = rib(L.map(l => ({ p: cable(l), c: l.ty === 'bus' ? [.45, .3, .6] : [.24, .28, .33] })), { px: W.mob ? .0017 : .0012, mn: .12, mx: 11, mode: 1, ro: 4, op: .95 });
  const py = [], cb = []; for (const l of L) { if (['bus', 'funicular'].includes(l.ty)) continue; l.p.forEach((q, i) => { if (i && i < l.p.length-1) { const h = W.H(q[0], q[1]); py.push([q[0], h, q[1], l.ty === 'platter' ? 5.5 : l.ty === 'gondola' ? 14 : 10, l]); } });
    const c = cable(l); let s = 0; l._s = c.map((q, i) => i ? s += hyp(q[0]-c[i-1][0], q[1]-c[i-1][1]) : 0); const gap = l.ty === 'cable_car' ? s : l.ty === 'gondola' ? 170 : 75; for (let d = 0; d < 2*s; d += gap*(W.mob ? 2 : 1)) cb.push({ l, d, s, v: l.ty === 'cable_car' ? 8 : l.ty === 'gondola' ? 5.5 : 4 }); }
  const mk = (g, c, n) => { const m = new T.InstancedMesh(g, new T.MeshLambertMaterial({ color: c }), n); m.frustumCulled = false; W.s.add(m); return m; }, o = new T.Object3D();
  const pm = mk(new T.CylinderGeometry(.35, .6, 1, 6), 0x59626c, py.length), am = mk(new T.BoxGeometry(6, .4, .5), 0x59626c, py.length);
  py.forEach(([x, z, y, h, l], i) => { const a = l.p[0], b = l.p[l.p.length-1], an = Math.atan2(b[1]-a[1], b[0]-a[0]); o.rotation.set(0, an, 0); o.position.set(x, z+h/2, -y); o.scale.set(1, h, 1); o.updateMatrix(); pm.setMatrixAt(i, o.matrix); o.rotation.set(0, an+Math.PI/2, 0); o.position.y = z+h; o.scale.set(1, 1, 1); o.updateMatrix(); am.setMatrixAt(i, o.matrix); });
  const G = cb.filter(c => /gondola|cable/.test(c.l.ty)), K = cb.filter(c => !/gondola|cable/.test(c.l.ty)), mv = (g, n) => { const m = new T.InstancedMesh(g, vcm(), n); m.frustumCulled = false; W.s.add(m); return m; }, gm = mv(cabin(), G.length), km = mv(chair(), K.length);
  const at = (c, d, off, drop) => { const l = c.l, p = l._c, S = l._s; let a = 0, b = S.length-1; while (b-a > 1) { const m = (a+b)>>1; S[m] <= d ? a = m : b = m; } const t = (d-S[a])/((S[b]-S[a]) || 1), dx = p[b][0]-p[a][0], dy = p[b][1]-p[a][1], q = hyp(dx, dy) || 1; o.position.set(p[a][0]+dx*t-dy/q*off, p[a][2]+(p[b][2]-p[a][2])*t-drop, -(p[a][1]+dy*t+dx/q*off)); o.rotation.set(0, Math.atan2(dy, dx), 0); };
  W.moveCab = t => { const cp = W.cam.position, f = (arr, m, drop) => { let n = 0; for (const c of arr) { let d = (c.d+t*c.v)%(2*c.s), off = -2.5; if (d > c.s) { d = 2*c.s-d; off = 2.5; } at(c, d, off, drop); const D = cp.distanceTo(o.position); if (D > 5200) continue; const k = Math.max(1, D/750); if (D < 14 && W.riding) continue; o.scale.set(k, k, k); o.updateMatrix(); m.setMatrixAt(n++, o.matrix); } m.count = n; m.instanceMatrix.needsUpdate = true; }; f(G, gm, 3); f(K, km, 2.2); };
  // stazioni
  const st = mk(new T.BoxGeometry(15, 6, 9), 0x4a545e, L.length*2), rf = mk(new T.BoxGeometry(17, .9, 11), 0xf4f7fb, L.length*2); let i = 0;
  for (const l of L) for (const q of [l.p[0], l.p[l.p.length-1]]) { const a = l.p[0], b = l.p[l.p.length-1], k = l.ty === 'platter' ? .3 : l.ty === 'chair_lift' ? .7 : 1; o.rotation.set(0, Math.atan2(b[1]-a[1], b[0]-a[0]), 0); o.scale.set(k, k, k); const h = W.H(q[0], q[1]); o.position.set(q[0], h+3*k, -q[1]); o.updateMatrix(); st.setMatrixAt(i, o.matrix); o.position.y = h+6.4*k; o.updateMatrix(); rf.setMatrixAt(i++, o.matrix); }
}
function houses() {
  const B = W.land.houses, o = new T.Object3D(), sh = new T.Shape([new T.Vector2(-.56, 0), new T.Vector2(0, .5), new T.Vector2(.56, 0)]), rg = new T.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: false }); rg.translate(0, 0, -.55); rg.rotateY(Math.PI/2);
  const w = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a332c }), B.length), r = new T.InstancedMesh(rg, new T.MeshLambertMaterial({ color: 0xf5f8fc, side: T.DoubleSide }), B.length), pal = [0xe9dcc6, 0xb98a63, 0xf3ece0, 0x9b6b48, 0xd9b48c].map(c => new T.Color(c));
  B.forEach(([x, y, a, b, t], i) => { const h = Math.min(11, 4+Math.sqrt(a*b)*.28), z = W.H(x, y); o.rotation.set(0, t, 0); o.position.set(x, z+h/2-1, -y); o.scale.set(a, h+2, b); o.updateMatrix(); w.setMatrixAt(i, o.matrix); w.setColorAt(i, pal[i%5]); o.position.y = z+h; o.scale.set(a, Math.min(a, b)*.8, b); o.updateMatrix(); r.setMatrixAt(i, o.matrix); });
  w.frustumCulled = r.frustumCulled = false; W.s.add(w, r); W.hs = [w, r];
  // da vicino spariscono le case sul percorso (le stazioni) e quelle addosso alla telecamera: altrimenti coprono tutto
  const full = [w, r].map(q => q.instanceMatrix.array.slice()), off = new Uint8Array(B.length); let on = null, key = null;
  const rect = (h, x, y) => { const c = Math.cos(h[4]), s = Math.sin(h[4]), dx = x-h[0], dy = y-h[1]; return Math.hypot(Math.max(0, Math.abs(dx*c+dy*s)-h[2]/2), Math.max(0, Math.abs(-dx*s+dy*c)-h[3]/2)); };
  W.clearH = (path, x, y, act) => { if (path !== key) { key = path; on = null; if (path) { const g = new Set(); for (let i = 0; i < path.X.length; i++) g.add((path.X[i]/60|0)+','+(path.Y[i]/60|0)); on = new Uint8Array(B.length); B.forEach((h, i) => { const a = h[0]/60|0, b = h[1]/60|0; let nr = 0; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) nr |= g.has((a+u)+','+(b+v)); if (nr) for (let k = 0; k < path.X.length; k++) if (Math.abs(path.X[k]-h[0]) < 60 && Math.abs(path.Y[k]-h[1]) < 60 && rect(h, path.X[k], path.Y[k]) < 9) { on[i] = 1; break; } }); } }
    let ch = 0; for (let i = 0; i < B.length; i++) { const h = B[i], v = act && (on && on[i] || Math.abs(h[0]-x) < 70 && Math.abs(h[1]-y) < 70 && rect(h, x, y) < 24) ? 1 : 0; if (v !== off[i]) { off[i] = v; ch = 1; [w, r].forEach((q, j) => { for (let k = 0; k < 16; k++) q.instanceMatrix.array[i*16+k] = v ? 0 : full[j][i*16+k]; }); } } if (ch) w.instanceMatrix.needsUpdate = r.instanceMatrix.needsUpdate = true; };
}
/* ---- bosco vicino alla telecamera ---- */
function trees() {
  const M = W.mob ? 4500 : 13000, cn = (r, h, y, s = 7) => { const g = new T.ConeGeometry(r, h, s, 1, true); g.translate(0, y+h/2, 0); return g; };
  const a = new T.InstancedMesh(merge([[cyl(.16, .24, 1.8, 0, .9, 0, 5), 0x4a3a2e], [cn(2.5, 4.2, 1.2), 0x1f3a33, 0xa9bcc0], [cn(2.0, 3.7, 3.5), 0x24423a, 0xc3d2d6], [cn(1.45, 3.3, 5.7), 0x2a4a41, 0xdde7ea], [cn(.85, 2.9, 7.9), 0x33544b, 0xf4f8fa]]), vcm({ side: T.DoubleSide, emissive: 0x10181a }), M), o = new T.Object3D(); a.frustumCulled = false; a.count = 0;
  const sc = document.createElement('canvas'); sc.width = 32; sc.height = 64; { const x = sc.getContext('2d'), g = x.createImageData(32, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 32; i++) { const t = j/63, w = .95*(1-t*.92), u = Math.abs(i/15.5-1), k = (j*32+i)*4; g.data[k] = 38; g.data[k+1] = 58; g.data[k+2] = 98; g.data[k+3] = Math.max(0, Math.min(1, (w-u)*5+.2))*(1-t*.55)*118*(w > u ? 1 : .0); } x.putImageData(g, 0, 0); }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 0, 1, .5, 0, 1], 3)); sg.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); sg.setIndex([0, 2, 1, 1, 2, 3]); const st_ = new T.CanvasTexture(sc); st_.flipY = false;
  const b = new T.InstancedMesh(sg, new T.MeshBasicMaterial({ map: st_, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), M); b.frustumCulled = false; b.count = 0; b.renderOrder = 1; W.s.add(a, b); const mx = new T.Matrix4(), A_ = new T.Vector3(), B_ = new T.Vector3(), U_ = new T.Vector3(0, 1, 0), cl = new T.Color();
  W.shade = (m, i, x, y, wd, h) => { const su = W.su, L = Math.min(34, h/Math.tan(Math.max(.12, su.alt))), ex = x-su.x*L, ey = y-su.y*L, z = W.H(x, y)+.18; B_.set(ex-x, W.H(ex, ey)+.18-z, -(ey-y)); A_.set(-su.y, 0, -su.x).normalize().multiplyScalar(wd); mx.makeBasis(A_, U_, B_); mx.setPosition(x, z, -y); m.setMatrixAt(i, mx); };
  W.inSun = (x, y) => { const g = W.g, i = (x-g.x0)/g.c/4|0, j = (g.y0-y)/g.c/4|0; return shA[j*shW+i] > 100; }; W.blob = st_; W.sg = sg;
  let lx = 1e9, ly = 0; const hs = (i, j, k) => { const s = Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453; return s-Math.floor(s); };
  W.plant = (x, y, on) => { if (!on) { a.visible = b.visible = false; lx = 1e9; return; } a.visible = b.visible = true; if (hyp(x-lx, y-ly) < 130) return; lx = x; ly = y; const R = W.mob ? 620 : 1000, st = 11; let n = 0, ns = 0; const ci = Math.round(x/st), cj = Math.round(y/st), q = Math.ceil(R/st), pts = [];
    for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const d = i*i+j*j; if (d > q*q) continue; const I = ci+i, J = cj+j; if (d > q*q*.2 && hs(I, J, 3) > .45) continue; const X = I*st+hs(I, J, 1)*9-4, Y = J*st+hs(I, J, 2)*9-4; if (W.forest(X, Y)) pts.push([d, X, Y, hs(I, J, 5)]); }
    if (pts.length > M) { pts.sort((u, v) => u[0]-v[0]); pts.length = M; }
    for (const [, X, Y, s] of pts) { o.position.set(X, W.H(X, Y)-.6, -Y); const k = .75+s*.95; o.scale.set(k, k*(1+s*.3), k); o.updateMatrix(); o.rotation.y = s*6; a.setMatrixAt(n, o.matrix); cl.setScalar(.82+s*.3); a.setColorAt(n++, cl); if (ns < 6000 && hyp(X-x, Y-y) < 480 && W.inSun(X, Y)) W.shade(b, ns++, X, Y, 4.4*k, 10*k); } a.count = n; b.count = ns; a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true; if (a.instanceColor) a.instanceColor.needsUpdate = true; };
}
/* ---- pallino "tu" e sciatore ---- */
function hero() {
  const G = W.me = new T.Group(), M = c => new T.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: .25 });
  const cp = (r, l, a, b, c) => { const g = new T.CapsuleGeometry(r, 1, 4, 10), A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A); g.scale(1, Math.max(.01, d.length())/1, 1); const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); g.applyQuaternion(q); g.translate((a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2); return [g, c]; };
  const fig = sit => { const J = 0xff6a00, D = 0x1b2733, k = sit ? .55 : 0, L = []; for (const s of [-1, 1]) { const z = s*.15; L.push([bx(1.65, .035, .09, sit ? .55 : .08, sit ? -.42 : .03, z), 0x0f1418], [bx(.22, .035, .08, sit ? 1.45 : .98, sit ? -.36 : .08, z, .35), 0x0f1418], [bx(.34, .2, .13, sit ? .5 : .02, sit ? -.3 : .14, z), 0xe8ecef], cp(.085, 0, sit ? [.42, -.18, z] : [-.02, .24, z], sit ? [.4, .2, z] : [.16, .55, z*1.05], D), cp(.105, 0, sit ? [.4, .2, z] : [.16, .55, z*1.05], sit ? [-.05, .22, z] : [-.12, .86, z*.8], D), cp(.07, 0, [sit ? 0 : .12, sit ? .68 : 1.3, s*.27], [sit ? .22 : .28, sit ? .42 : 1.03, s*.4], J), cp(.06, 0, [sit ? .22 : .28, sit ? .42 : 1.03, s*.4], [sit ? .42 : .55, sit ? .42 : 1.08, s*.34], J), cp(.075, 0, [sit ? .42 : .56, sit ? .42 : 1.08, s*.34], [sit ? .46 : .6, sit ? .42 : 1.08, s*.34], 0x14181c)); if (!sit) L.push(cp(.012, 0, [.6, 1.1, s*.34], [-.35, .28, s*.5], 0x9aa5ae)); }
    const y = sit ? .22 : .88; L.push(cp(.2, 0, [sit ? -.05 : -.1, y, 0], [sit ? .02 : .14, y+.42, 0], J), cp(.1, 0, [sit ? .02 : .15, y+.45, 0], [sit ? .04 : .2, y+.6, 0], 0x14181c)); const hd = new T.SphereGeometry(.165, 18, 14); hd.translate(sit ? .05 : .22, y+.75, 0); L.push([hd, 0xf4f6f8]); const gg = new T.SphereGeometry(.13, 14, 10); gg.scale(.7, .55, 1.05); gg.translate(sit ? .15 : .32, y+.74, 0); L.push([gg, 0x23435c]); const m = new T.Mesh(merge(L), vcm({ transparent: true, emissive: 0x2a2420 })); m.renderOrder = 12; m.scale.setScalar(1.35); return m; };
  const b = W.sk = new T.Group(); W.up = fig(0); W.sit = fig(1); W.sit.position.y = -.35; W.rch = new T.Mesh(chair(), vcm({ transparent: true })); W.rcb = new T.Mesh(cabin(), vcm({ transparent: true, opacity: .55 })); W.rch.renderOrder = 11; W.rcb.renderOrder = 13; W.rch.position.y = .35; W.rcb.position.y = .4; b.add(W.up, W.sit, W.rch, W.rcb); G.add(b);
  W.sh1 = new T.InstancedMesh(W.sg, new T.MeshBasicMaterial({ map: W.blob, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }), 1); W.sh1.frustumCulled = false; W.sh1.renderOrder = 7; W.s.add(W.sh1);
  // spruzzi di neve in curva
  const PN = 160, pp = new Float32Array(PN*3).fill(-1e5), pv = Array.from({ length: PN }, () => [0, 0, 0, 0]), pgm = new T.BufferGeometry(); pgm.setAttribute('position', new T.BufferAttribute(pp, 3)); const pts = W.pts = new T.Points(pgm, new T.PointsMaterial({ color: 0xffffff, size: .34, transparent: true, opacity: .8, depthWrite: false })); pts.frustumCulled = false; pts.renderOrder = 13; W.s.add(pts); let pi = 0;
  W.spray = (dt, x, y, z, vx, vy, k) => { for (let i = 0; i < k; i++) { const q = pv[pi]; pp[pi*3] = x+(Math.random()-.5)*.8; pp[pi*3+1] = z+.1; pp[pi*3+2] = -y+(Math.random()-.5)*.8; q[0] = vx+(Math.random()-.5)*2; q[1] = 1+Math.random()*2.4; q[2] = -vy+(Math.random()-.5)*2; q[3] = .7; pi = (pi+1)%PN; } for (let i = 0; i < PN; i++) { const q = pv[i]; if (q[3] <= 0) { pp[i*3+1] = -1e5; continue; } q[3] -= dt; q[1] -= 9*dt; pp[i*3] += q[0]*dt; pp[i*3+1] += q[1]*dt; pp[i*3+2] += q[2]*dt; } pgm.attributes.position.needsUpdate = true; };
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = 'rgba(16,32,43,.9)'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.fill(); x.fillStyle = '#ff7a00'; x.beginPath(); x.arc(64, 64, 38, 0, 7); x.fill();
  W.dot = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), depthTest: false, sizeAttenuation: false, transparent: true })); W.dot.renderOrder = 20; W.dot.scale.setScalar(.05); G.add(W.dot);
  const rc = document.createElement('canvas'); rc.width = rc.height = 128; const y = rc.getContext('2d'); y.strokeStyle = '#ff7a00'; y.lineWidth = 8; y.beginPath(); y.arc(64, 64, 56, 0, 7); y.stroke(); W.ring = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(rc), depthTest: false, sizeAttenuation: false, transparent: true })); W.ring.renderOrder = 19; G.add(W.ring);
  // freccia del navigatore, appoggiata sulla neve
  { const mk = (k, c, ro) => { const s = new T.Shape(); s.moveTo(0, 11*k); s.lineTo(8*k, -8*k); s.lineTo(0, -4*k); s.lineTo(-8*k, -8*k); s.closePath(); const g = new T.ShapeGeometry(s); g.rotateX(-Math.PI/2); g.rotateY(-Math.PI/2); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, side: T.DoubleSide })); m.renderOrder = ro; return m; }; W.nav = new T.Group(); W.nav.add(mk(1.35, 0xffffff, 30), mk(1, 0x1769ff, 31)); W.nav.visible = false; W.s.add(W.nav); }
  G.visible = false; W.s.add(G);
}
/* schermo -> terreno */
W.pick = function (nx, ny) { const v = new T.Vector3(nx, ny, .5).unproject(W.cam).sub(W.cam.position).normalize(), p = W.cam.position.clone(); let st = 30; for (let d = 0; d < 45000; d += st) { p.addScaledVector(v, st); const h = p.y-W.H(p.x, -p.z); if (h < 0) { for (let k = 0; k < 8; k++) { st /= 2; p.addScaledVector(v, p.y < W.H(p.x, -p.z) ? -st : st); } return { x: p.x, y: -p.z, d: p.distanceTo(W.cam.position) }; } st = Math.max(8, Math.min(200, h*.6)); } return null; };
W.size = (w, h) => { W.r.setSize(w, h, false); W.cam.aspect = w/h; W.cam.updateProjectionMatrix(); };
window.W3 = W;
})();
