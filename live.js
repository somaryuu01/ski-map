/* Dal vivo: fotocamera, bussola e GPS, con le frecce del giro disegnate sulla neve.
   Il giro arriva gia pronto (Live.save) e resta nel telefono, cosi si riapre anche dopo un ricaricamento. */
(function () {
const $ = i => document.getElementById(i), hyp = Math.hypot, D2 = Math.PI/180, KEY = 'giro-live';
const m10 = m => m >= 950 ? (m/1000).toFixed(1).replace('.', ',') + ' km' : Math.max(10, Math.round(m/10)*10) + ' m';
const DECL = 4; // la bussola segna il nord magnetico: qui il nord vero e circa 4 gradi piu a ovest
let cam3 = false, wrong = null, wrN = 0, forceH = 0, A = null, prog = 0, act = 0, fix = null, off = 0, side = '', manual = true, stream = null, watch = null, raf = 0, lock = null, voice = true, said = new Set(), M = null, aOff = null, hasC = false, fast = 0, lastFix = 0, wp = [], camOk = false, offN = 0;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
/* r: {date,title,lat0,lon0,K,X,Y,Z,st:[{k,n,d,c,i0,i1,L,no:[{d,k,t,side}],to}]} */
function prep(r) {
  r.C = [0]; for (let i = 1; i < r.X.length; i++) r.C.push(r.C[i-1] + (r.own[i] === r.own[i-1] || hyp(r.X[i]-r.X[i-1], r.Y[i]-r.Y[i-1]) < 400 ? hyp(r.X[i]-r.X[i-1], r.Y[i]-r.Y[i-1]) : 0));
  r.own = r.own.map(i => r.st[i].k === 'r' ? (i < r.st.length-1 ? i+1 : i-1) : i);
  wp = []; r.st.forEach((s, i) => { if (s.k === 'r') return; s.a = r.C[s.i0]; s.b = r.C[s.i1]; wp.push({ d: s.a, i }); for (const n of s.no) { n.at = s.a + n.d/(s.L || 1)*(s.b-s.a); if (n.k === 'fork' || n.k === 'steep') wp.push({ d: Math.max(s.a, n.at-20), i }); } }); wp.sort((a, b) => a.i-b.i || a.d-b.d); return r;
}
const at = d => { const C = A.C; let a = 0, b = C.length-1; d = Math.max(0, Math.min(C[b], d)); while (b-a > 1) { const m = (a+b)>>1; C[m] <= d ? a = m : b = m; } const f = (d-C[a])/((C[b]-C[a]) || 1); return { x: A.X[a]+(A.X[b]-A.X[a])*f, y: A.Y[a]+(A.Y[b]-A.Y[a])*f, z: A.Z[a]+(A.Z[b]-A.Z[a])*f, i: A.own[f > .5 ? b : a] }; };
const xy = (la, lo) => [(lo-A.lon0)*D2*A.K, (Math.asinh(Math.tan(la*D2))-Math.asinh(Math.tan(A.lat0*D2)))*A.K];
/* punto del giro piu vicino: prima vicino a dove ero, poi ovunque. Il giro ripassa dagli stessi posti, quindi conta l'ordine */
function match(x, y, acc) {
  const scan = (lo, hi, w) => { let b = null; for (let i = 1; i < A.X.length; i++) { if (A.C[i] < lo || A.C[i-1] > hi || A.C[i] === A.C[i-1]) continue; const dx = A.X[i]-A.X[i-1], dy = A.Y[i]-A.Y[i-1], t = Math.max(0, Math.min(1, ((x-A.X[i-1])*dx+(y-A.Y[i-1])*dy)/(dx*dx+dy*dy))), d = hyp(x-A.X[i-1]-dx*t, y-A.Y[i-1]-dy*t), p = A.C[i-1]+t*(A.C[i]-A.C[i-1]), v = d + w(p); if (!b || v < b.v) b = { v, d, p, s: Math.sign(dx*(y-A.Y[i-1])-dy*(x-A.X[i-1])) }; } return b; };
  const near = lastFix ? scan(prog-80, prog+700, p => Math.abs(p-prog)*.02) : null; if (near && near.d < 45 + acc) return near;
  const lif = p => { const s = A.st[at(p).i]; return s.k === 'u' && p-s.a > 60 && s.b-p > 60 ? 150 : 0; }, all = scan(-1, 1e9, p => lif(p) + (lastFix ? (p < prog ? 60 : 0) + Math.min(60, Math.abs(p-prog)*.004) : p*.002)); return all.d < 30 + acc && all.v < 150 || !near ? all : near.d < all.d + 40 ? near : all;
}
function onGps(p) {
  const c = p.coords, [x, y] = xy(c.latitude, c.longitude), acc = Math.min(60, c.accuracy || 20); fix = { x, y, acc, v: c.speed, h: c.heading, la: c.latitude, lo: c.longitude, al: c.altitude, t: Date.now() }; const m = match(x, y, acc);
  if (m.d > 5000) { manual = true; fix.far = m.d; sos(); ui(); return; } sos(); if (manual) { manual = false; if (!lastFix) said.clear(); }
  const wh = window.__where ? window.__where(x, y) : null; wrN = wh && acc < 35 && m.d > 16 + acc*.4 && wh.d < 22 + acc*.3 && wh.d < Math.min(m.d, wh.m) - 10 && A.st[act].k !== 'u' ? wrN+1 : 0; wrong = wrN > 1 ? wh : null; offN = m.d > 55 + acc*.7 || wrong ? Math.max(offN+1, wrong ? 2 : 0) : 0; off = offN > 1 ? m.d : 0; side = m; if (!off) { prog = m.p; act = at(prog).i; } lastFix = Date.now(); fast = (c.speed || 0) > 2.5 ? Date.now() : fast;
  if (!hasC && c.heading != null && c.speed > 1.5) aOff = null; talk(); ui();
}
/* ---------- bussola: matrice telefono -> terra (est, nord, alto) ---------- */
function onOri(e) {
  if (e.alpha == null || e.beta == null) return; let a = e.alpha, ok = 0;
  if (e.webkitCompassHeading != null && e.webkitCompassHeading >= 0) { let o = 360-e.webkitCompassHeading-DECL-e.alpha; o = Math.atan2(Math.sin(o*D2), Math.cos(o*D2))/D2; if (aOff === null) aOff = o; else { const q = Math.atan2(Math.sin((o-aOff)*D2), Math.cos((o-aOff)*D2))/D2; aOff += q*.08; } a += aOff; ok = 1; } else if (e.type === 'deviceorientationabsolute' || e.absolute) { a -= DECL; ok = 1; }
  if (!ok) return; hasC = true; const A1 = a*D2, B = e.beta*D2, G = e.gamma*D2, ca = Math.cos(A1), sa = Math.sin(A1), cb = Math.cos(B), sb = Math.sin(B), cg = Math.cos(G), sg = Math.sin(G);
  const N = [ca*cg-sa*sb*sg, -sa*cb, ca*sg+sa*sb*cg, sa*cg+ca*sb*sg, ca*cb, sa*sg-ca*sb*cg, -cb*sg, sb, cb*cg]; M = M ? M.map((v, i) => v+(N[i]-v)*.3) : N;
}
const scrA = () => ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0)*D2;
/* direzione della fotocamera, in gradi da nord in senso orario */
function heading() { if (!M) return null; const f = [-M[2], -M[5]], t = scrA(), u = [M[0]*Math.sin(t)+M[1]*Math.cos(t), M[3]*Math.sin(t)+M[4]*Math.cos(t)], q = hyp(...f) > .4 ? f : u; return Math.atan2(q[0], q[1])/D2; }
const turn = d => Math.atan2(Math.sin(d*D2), Math.cos(d*D2))/D2;
/* dove andare adesso: gradi da nord */
function bearing() { const p = off && fix ? fix : at(prog), q = off ? at(side.p) : at(prog+22); return Math.atan2(q.x-p.x, q.y-p.y)/D2; }
/* ---------- testo ---------- */
/* bivio che sta proprio all'inizio della tappa dopo */
function nextFork() { let i = act+1, stop = false; while (A.st[i] && A.st[i].k === 'r') { stop = true; i++; } const q = A.st[i], n = q && q.k === 'p' && q.no.find(v => v.k === 'fork' && v.d < 15); return n ? { ...n, stop } : null; }
function say() {
  const s = A.st[act], left = Math.max(0, s.b-prog); if (off) return wrong ? { t: 'Fermati: pista sbagliata', x: `Sei su ${wrong.n} (${wrong.cn}), non è nel tuo giro. ${wrong.hard ? 'È più difficile di quanto hai scelto. ' : ''}La tua è a ${m10(off)}`, w: 1 } : { t: 'Sei fuori dal giro', x: `La tua pista è a ${m10(off)}`, w: 1 };
  if (s.k === 'u') return { t: s.n, x: prog-s.a < 40 && !(fix && fix.v > 1) ? `Sali qui. ${s.d}` : `${s.d}. ${s.to}` };
  const n = s.no.find(n => n.at > prog-15 && n.at-prog < 220 && n.k !== 'easy'); if (n) { const d = n.at-prog; return { t: s.n, x: (d < 25 ? 'Adesso ' : `Fra ${m10(d)} `) + n.t, w: n.k === 'steep', side: n.side && d < 60 ? n.side : '' }; }
  const nf = nextFork(); if (nf && left < 90) return { t: s.n, x: `${left < 25 ? 'Adesso' : 'Fra ' + m10(left)}${nf.stop ? ', dopo la sosta,' : ''} ${nf.t}`, side: nf.side };
  return { t: s.n, x: left < 25 ? s.to : `Fra ${m10(left)}: ${s.to[0].toLowerCase()+s.to.slice(1)}` };
}
function speak(id, t) { if (!voice || said.has(id)) return; said.add(id); if (navigator.vibrate) navigator.vibrate(200); try { const u = new SpeechSynthesisUtterance(t); u.lang = 'it-IT'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} }
function talk() {
  const s = A.st[act]; if (off) { if (wrong) speak('w' + wrong.n, `Fermati. Sei su ${wrong.n}, pista ${wrong.cn}, che non è nel tuo giro. La tua è a ${m10(off)}.`); else speak('off' + Math.round(prog/300), `Sei fuori dal giro di ${m10(off)}. Fermati e guarda il telefono.`); return; }
  speak('s' + act, `${s.k === 'p' ? 'Pista ' : ''}${s.n}`); for (const n of s.no) { const d = n.at-prog; if (d > -15 && d < 170 && (n.k === 'fork' || n.k === 'steep')) speak(act + n.k + n.d, `${d < 25 ? 'Adesso' : 'Fra ' + m10(d)} ${n.t}`); if (n.k === 'fork' && d > -5 && d < 45 && n.d > 90) speak(act + 'f2' + n.d, `Adesso ${n.t}`); }
  if (s.k !== 'u' && s.b-prog < 140 && s.b-s.a > 200) speak('e' + act, `Fra ${m10(s.b-prog)}. ${s.to}${nextFork() ? '. Poi ' + nextFork().t : ''}`);
}
function ui() {
  if (!A || $('lv').hidden) return; const s = A.st[act], q = say(), ski = Date.now()-fast < 4000 && s.k === 'p'; $('lvI').className = 'sg ' + (s.k === 'p' ? 'c'+s.c : 'sq'); $('lvI').textContent = q.w && off ? '!' : q.side === 'sinistra' ? '↖' : q.side === 'destra' ? '↗' : s.k === 'w' ? 'P' : '↑'; $('lvT').textContent = q.t; $('lvX').textContent = q.x; $('lvX').classList.toggle('w', !!q.w); $('lvS').hidden = !ski || !cam3; $('lvH').classList.toggle('al', !!off); $('lvM').hidden = !manual;
  $('lvG').textContent = manual && !cam3 && !(fix && fix.far) ? 'Senza GPS: tocca Avanti a ogni punto' : ski && !cam3 ? 'Guarda la pista: ti avviso con la voce' : !manual ? `GPS attivo, precisione ${Math.round(fix.acc)} m${hasC ? '' : ''}` : fix && fix.far ? `Sei a ${Math.round(fix.far/1000)} km dal giro. Prova le tappe con Avanti` : `Senza GPS: tocca Avanti a ogni punto${hasC ? '' : '. Senza bussola: inquadra la pista davanti a te'}`;
  const k = wp.findIndex(w => w.i > act || w.i === act && w.d > prog+1); $('lvB').disabled = prog <= 0 && !act; $('lvN').disabled = k < 0;
}
function step(v) { let i = wp.findIndex(w => w.i > act || w.i === act && w.d > prog+1); if (i < 0) i = wp.length; i = v > 0 ? i : i-2; const w = wp[Math.max(0, Math.min(wp.length-1, i))]; prog = w.d+.5; act = w.i; off = 0; if (v > 0) { said.delete('s'+act); talk(); } ui(); }
/* ---------- disegno ---------- */
function draw(t) {
  raf = requestAnimationFrame(draw); if (!cam3) return; const c = $('lvC'), w = c.clientWidth, h = c.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!w) return; if (c.width !== Math.round(w*k) || c.height !== Math.round(h*k)) { c.width = Math.round(w*k); c.height = Math.round(h*k); } const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h);
  const s = A.st[act], p0 = off && fix ? { x: fix.x, y: fix.y, z: at(side.p).z } : at(prog), H = heading(), bg = bearing(), foc = Math.max(w, h)/2/Math.tan(33*D2), th = scrA();
  // senza bussola si suppone che il telefono guardi lungo il giro
  const proj = (e, n, u) => { let sx, sy, d; if (M) { const a = M[0]*e+M[3]*n+M[6]*u, b = M[1]*e+M[4]*n+M[7]*u; d = -(M[2]*e+M[5]*n+M[8]*u); sx = a*Math.cos(th)-b*Math.sin(th); sy = a*Math.sin(th)+b*Math.cos(th); } else { const q = bg*D2, f = e*Math.sin(q)+n*Math.cos(q), r = e*Math.cos(q)-n*Math.sin(q), pi = 12*D2; d = f*Math.cos(pi)-u*Math.sin(pi); sx = r; sy = u*Math.cos(pi)+f*Math.sin(pi); } return d < .8 ? null : [w/2+sx/d*foc, h/2-sy/d*foc, d]; };
  const chev = (px, py, pz, dx, dy, gz, a) => { const L = hyp(dx, dy) || 1; dx /= L; dy /= L; const P = [[0, 3], [1.5, .4], [1.5, -1.6], [0, 1], [-1.5, -1.6], [-1.5, .4]].map(([r, f]) => proj(px-p0.x+dx*f+dy*r, py-p0.y+dy*f-dx*r, pz-p0.z+gz*f-1.5)); if (P.some(q => !q)) return; x.beginPath(); P.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); x.globalAlpha = a; x.fillStyle = off ? '#ff7a00' : '#ffcc00'; x.strokeStyle = '#10202b'; x.lineWidth = Math.max(1, Math.min(5, 26/P[0][2])); x.lineJoin = 'round'; x.stroke(); x.fill(); x.globalAlpha = 1; };
  const mv = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : t/1000*3 % 7;
  if (off) { const q = at(side.p), L = hyp(q.x-p0.x, q.y-p0.y); for (let d = Math.min(60, L); d > 3; d -= 7) { const e = d-7+mv; if (e > 7) chev(p0.x+(q.x-p0.x)*e/L, p0.y+(q.y-p0.y)*e/L, p0.z, q.x-p0.x, q.y-p0.y, 0, Math.min(1, (62-e)/25)); } }
  else if (s.k !== 'u') for (let d = 77; d >= 0; d -= 7) { const e = d+mv; if (e < 7) continue; const q = at(prog+e), r = at(prog+e+2), g = Math.max(-.6, Math.min(.3, (r.z-q.z)/2)); if (A.st[q.i].k === 'u') continue; chev(q.x, q.y, q.z, r.x-q.x, r.y-q.y, g, Math.min(1, (80-e)/30)); }
  // cartello della prossima tappa
  const nx = A.st.find((q, i) => i > act && q.k !== 'r'); if (!off && (nx || s.k === 'u')) { const u = s.k === 'u' && prog-s.a < 40, d = u ? s.a : s.b, q = at(d), L = hyp(q.x-p0.x, q.y-p0.y); if (L < 400 && (u || nx)) { const v = proj((q.x-p0.x) || .01, (q.y-p0.y) || 12, q.z-p0.z+3); if (v && v[0] > 0 && v[0] < w) { const T = `${u ? s.n : nx.n}${L > 15 ? ', ' + m10(L) : ''}`; x.font = '600 16px Barlow,Arial'; const tw = x.measureText(T).width+24, cx = Math.max(tw/2+8, Math.min(w-tw/2-8, v[0])), cy = Math.max(150, Math.min(h-250, v[1])); x.fillStyle = '#fff'; x.beginPath(); x.roundRect ? x.roundRect(cx-tw/2, cy-18, tw, 36, 18) : x.rect(cx-tw/2, cy-18, tw, 36); x.fill(); x.fillStyle = '#10202b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(T, cx, cy+1); } } }
  const rel = s.k === 'u' && !off && prog-s.a >= 40 ? 0 : H === null ? (say().side === 'sinistra' ? -40 : say().side === 'destra' ? 40 : 0) : turn(bg-H); $('lvA').style.transform = `rotate(${rel.toFixed(1)}deg)`; const tx = s.k === 'u' && !off ? (prog-s.a < 40 ? 'Sali sull\'impianto' : 'Sei sull\'impianto') : Math.abs(rel) < 25 ? 'Vai dritto' : Math.abs(rel) > 140 ? 'Girati' : rel > 0 ? 'Gira a destra' : 'Gira a sinistra'; if ($('lvR').textContent !== tx) $('lvR').textContent = tx;
}
/* ---------- rientro, ripeti, soccorso ---------- */
function again() { const q = say(); if (navigator.vibrate) navigator.vibrate(60); try { const u = new SpeechSynthesisUtterance(`${q.t}. ${q.x}`); u.lang = 'it-IT'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} }
async function back() { const b = $('lvC1'); b.disabled = true; b.textContent = 'Calcolo…'; await new Promise(r => setTimeout(r, 40)); const g = fix && !fix.far, p = g ? fix : at(prog), s = A.st[act]; let r = null; try { r = window.__home({ x: p.x, y: p.y, force: Date.now()-forceH < 30000, lift: s.k === 'u' && prog-s.a > 40 && !off }); } catch (e) { console.error(e); }
  b.disabled = false; b.textContent = r && r.ask ? 'Vai lo stesso' : 'Torna all\'auto'; forceH = r && r.ask ? Date.now() : 0; const m = t => { $('lvE').hidden = !t; $('lvE').textContent = t || ''; }; if (!r) { m('Da qui non trovo un rientro. Chiedi al personale degli impianti.'); return; }
  if (r.ask) { m(`Attenzione: da qui il rientro passa da ${r.ask}, più difficile di quanto hai scelto. Meglio chiedere al personale di un impianto.`); return; }
  if (r.here) { m('Sei già arrivato: il parcheggio è qui vicino.'); return; }
  mode(); A = prep(load()); prog = 0; act = wp[0].i; off = offN = 0; lastFix = 0; said.clear(); m(r.late ? 'Attenzione: a quest\'ora impianti e piste possono essere chiusi. Chiedi al personale prima di partire.' : r.black ? 'Attenzione: il rientro ha un tratto nero. Se non te la senti, chiedi al personale di un impianto.' : ''); if (g) { const q = match(fix.x, fix.y, fix.acc); wrong = null; wrN = 0; offN = q.d > 55 + fix.acc*.7 ? 2 : 0; off = offN ? q.d : 0; side = q; if (!off) { prog = q.p; act = at(prog).i; } lastFix = Date.now(); } if (voice) again(); ui(); }
function sos() { if ($('lvP').hidden) return; const s = A.st[act], ok = fix && Date.now()-fix.t < 120000; $('lvK').textContent = ok ? `${fix.la.toFixed(5)}, ${fix.lo.toFixed(5)}` : 'Posizione non disponibile'; $('lvJ').textContent = ok ? `Precisione ${Math.round(fix.acc)} m${fix.al != null ? `, quota ${Math.round(fix.al)} m` : ''}${fix.far || off ? '' : `. Sei su: ${s.n}`}` : `Senza GPS non so dove sei. ${manual ? 'Ultima tappa scelta' : 'Ultima tappa'}: ${s.n}. Dì il numero sul palo della pista più vicino.`; }
$('lvC2').addEventListener('click', again); $('lvC1').addEventListener('click', back); $('lvC3').addEventListener('click', () => { $('lvP').hidden = false; sos(); $('lvP').querySelector('a').focus({ preventScroll: true }); }); $('lvW').addEventListener('click', () => { $('lvP').hidden = true; $('lvC3').focus({ preventScroll: true }); });
/* ---------- apertura ---------- */
async function open(d) {
  A = load(); if (!A) return; prep(A); $('lv').hidden = false; prog = 0; act = wp[0].i; if (d > 0) { prog = Math.min(A.C[A.C.length-1], d); act = at(prog).i; } off = offN = 0; fix = null; manual = true; lastFix = 0; said.clear(); M = null; aOff = null; hasC = false; camOk = false; cam3 = false; wrong = null; forceH = 0; $('lvC1').textContent = 'Torna all\'auto'; $('lvE').hidden = true; mode(); ui();
  try { localStorage.setItem(KEY + '-on', String(prog)); } catch {}
  const iv = [DeviceOrient(), gps()]; await Promise.allSettled(iv); cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); try { lock = await navigator.wakeLock.request('screen'); } catch {} talk(); ui();
}
async function DeviceOrient() { // iOS chiede il permesso solo dentro il tocco
  try { const R = window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission; if (R) await R.call(DeviceOrientationEvent); } catch {}
  window.addEventListener('deviceorientationabsolute', onOri); window.addEventListener('deviceorientation', onOri);
}
const mode = () => { $('lv').classList.toggle('m3', !cam3); $('lvD').querySelector('span').textContent = cam3 ? 'Mappa' : 'Fotocamera'; window.dispatchEvent(new CustomEvent('live', { detail: cam3 ? 1 : 'map' })); };
$('lvD').addEventListener('click', async () => { cam3 = !cam3; $('lvE').hidden = true; mode(); ui(); if (cam3) { await cam(); if (!cam3) drop(); } else { drop(); $('lvV').srcObject = null; camOk = false; } });
/* posizione e direzione per la mappa */
const nav = () => { if (!A) return null; const g = fix && !fix.far && !manual, p = g && off ? fix : at(prog), s = A.st[act], h = heading(), mv = g && fix.v > 1.5 && fix.h != null && !isNaN(fix.h); return { x: p.x, y: p.y, z: s.k === 'u' && !off ? at(prog).z : 0, up: s.k === 'u' && !off && prog-s.a > 40, h: (g && off ? bearing() : mv ? fix.h : h !== null && g ? h : bearing())*D2 }; };
async function cam() {
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); if ($('lv').hidden) return drop(); const v = $('lvV'); v.srcObject = stream; await v.play().catch(() => {}); camOk = true; }
  catch (e) { $('lvE').hidden = false; $('lvE').textContent = e && e.name === 'NotFoundError' ? 'Questo dispositivo non ha una fotocamera. Le frecce funzionano lo stesso.' : 'La fotocamera non è disponibile qui. Se sei nell\'app Claude, apri il link in Safari o Chrome e consenti la fotocamera. Le frecce funzionano lo stesso.'; }
}
function gps() { return new Promise(r => { if (!navigator.geolocation) return r(); const z = setTimeout(r, 6000); watch = navigator.geolocation.watchPosition(p => { clearTimeout(z); if (!$('lv').hidden) onGps(p); r(); }, () => { clearTimeout(z); if (!lastFix) manual = true; ui(); r(); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }); }); }
const drop = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
function close() { $('lv').hidden = $('lvP').hidden = true; cancelAnimationFrame(raf); drop(); $('lvV').srcObject = null; if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; window.removeEventListener('deviceorientationabsolute', onOri); window.removeEventListener('deviceorientation', onOri); if (lock) lock.release().catch(() => {}); lock = null; try { speechSynthesis.cancel(); localStorage.removeItem(KEY + '-on'); } catch {} window.dispatchEvent(new CustomEvent('live', { detail: 0 })); }
$('lvQ').addEventListener('click', close); $('lvN').addEventListener('click', () => step(1)); $('lvB').addEventListener('click', () => step(-1));
$('lvV2').addEventListener('click', () => { voice = !voice; $('lvV2').textContent = voice ? 'Voce attiva' : 'Voce spenta'; $('lvV2').setAttribute('aria-pressed', voice); if (!voice) try { speechSynthesis.cancel(); } catch {} });
document.addEventListener('visibilitychange', async () => { if (!document.hidden && !$('lv').hidden) try { lock = await navigator.wakeLock.request('screen'); } catch {} });
setInterval(() => { if (!$('lv').hidden) ui(); }, 1000);
/* chiusura durante il giro: solo cio che devi ancora fare */
window.addEventListener('stato', () => { if (!A || $('lv').hidden || !window.__check) return; const c = window.__check(act); if (!c || !c.no.length) return; const t = `${c.no.slice(0, 2).join(' e ')}: risulta chiuso. Tocca Torna all'auto o chiedi al personale.`; $('lvE').hidden = false; $('lvE').textContent = t; speak('ct' + c.no[0], 'Attenzione. ' + t); });
window.Live = { nav, open, close, load, save(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); return true; } catch { return false; } }, was() { try { return localStorage.getItem(KEY + '-on'); } catch { return null; } }, clear() { try { localStorage.removeItem(KEY + '-on'); } catch {} }, get state() { return { prog, act, off, manual, hasC, camOk, cam3, wrong, head: heading(), bg: A && bearing(), txt: A && say(), n: A && A.st[act].n }; } };
})();
