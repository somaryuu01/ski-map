/* Motore del giro: rete piste/impianti, tempi, orari, ricerca del percorso. Funziona in pagina e in Node. */
(function (root) {
const hyp = Math.hypot, D2 = Math.PI / 180;
function prep(net) {
  net.edges.forEach((e, i) => {
    e.i = i; const p = e.p; let s = 0; e.s = [0];
    for (let j = 1; j < p.length; j++) { s += hyp(p[j][0] - p[j-1][0], p[j][1] - p[j-1][1]); e.s.push(s); }
    e.L = s; e.drop = p[0][2] - p[p.length-1][2]; e.max = 0;
    // pendenza su una finestra di circa 36 m
    e.g = p.map((_, j) => { const a = Math.max(0, j-1), b = Math.min(p.length-1, j+2), d = e.s[b] - e.s[a]; return d > 8 ? (p[a][2] - p[b][2]) / d * 100 : 0; });
    e.g = e.g.map((v, j, G) => j && j < G.length-1 ? Math.max(Math.min(G[j-1], v), Math.min(Math.max(G[j-1], v), G[j+1])) : G.length > 2 ? Math.min(v, Math.max(G[j ? j-1 : 1], 0) + 6) : v);
    if (s > 40) e.max = Math.max(...e.g);
    // tratti oltre il 25%: inizio, fine (interpolati tra i punti) e massimo
    e.st = []; if (e.k === 'p' && s >= 15 && s <= 40 && e.drop / s > .25) e.st.push({ a: 0, z: s, m: e.drop / s * 100 }); if (e.k === 'p' && s > 40) { let b = null; for (let j = 0; j < p.length; j++) { const g = e.g[j], u = j ? e.g[j-1] : g, x = j && (g > 25) !== (u > 25) ? e.s[j-1] + (e.s[j]-e.s[j-1])*(25-u)/(g-u) : e.s[j]; if (g > 25) { if (!b) b = { a: x, z: x, m: g }; b.m = Math.max(b.m, g); b.z = e.s[j]; } else if (b) { b.z = x; e.st.push(b); b = null; } } if (b) e.st.push(b);
      e.st = e.st.reduce((r, q) => { const l = r[r.length-1]; if (l && q.a - l.z < 15) { l.z = q.z; l.m = Math.max(l.m, q.m); } else r.push(q); return r; }, []).filter(q => q.z - q.a >= 15); }
    e.mx = e.st.reduce((m, q) => Math.max(m, q.m), 0); // massimo dei tratti segnati: stesso numero che si legge sulla mappa
    // tratti dolci di una rossa: almeno 300 m di fila mai oltre il 22%, facili come una blu
    e.runs = []; e.ez = 0; if (e.k === 'p' && e.c === 1) { let j0 = 0, last = 0; for (let j = 0; j <= p.length; j++) if (j === p.length || e.g[j] > 22) { const z = Math.min(j, p.length-1); if (e.s[z] - e.s[j0] > 300) { if (j0 > last) e.runs.push([last, j0, 0]); e.runs.push([j0, z, 1]); e.ez += e.s[z] - e.s[j0]; last = z; } j0 = j + 1; } if (e.runs.length && last < p.length-1) e.runs.push([last, p.length-1, 0]); e.ez /= s || 1; }
  });
  net.pos = Array(net.n);
  for (const e of net.edges) { net.pos[e.a] = e.p[0]; net.pos[e.b] = e.p[e.p.length-1]; }
  net.lifts.forEach((l, i) => {
    l.i = i; const p = l.p; let s = 0; l.sd = [0];
    for (let j = 1; j < p.length; j++) { s += hyp(p[j][0]-p[j-1][0], p[j][1]-p[j-1][1]); l.sd.push(s); }
    l.L = s; net.pos[l.a] = p[0]; net.pos[l.b] = p[p.length-1];
  });
  const huts = net.poi.filter(q => q[0] === 'hut'); net.hut = {}; net.vp = {};
  for (const q of net.poi) if (q[0] === 'view') { const o = net.vp[q[5]]; if (!o || q[7] > o[7]) net.vp[q[5]] = q; }
  net.pos.forEach((p, n) => { if (!p) return; let b = null; for (const h of huts) { const d = hyp(h[2]-p[0], h[3]-p[1]); if (d < 220 && (!b || d < b.d)) b = { d, h }; } if (b) net.hut[n] = b.h; });
  // nome "di famiglia" di una pista
  for (const e of net.edges) if (e.k === 'p') e.id = e.n || (e.r ? 'Pista ' + e.r : '');
  // piste impegnative: punteggio da tratto lungo (300 m), metri oltre il 28% e muro (90 m). Da 1 in su e dura; Pilat, troppo difficile per chi scia qui, fa da limite
  { const G = {}; for (const e of net.edges) if (e.k === 'p') { const p = e.p; let m = 0, w = 0, b = 0; for (let j = 1, i = 0, k = 0; j < p.length; j++) { while (e.s[j] - e.s[k+1] >= 85) k++; if (e.s[j] - e.s[k] >= 85) b = Math.max(b, (p[k][2] - p[j][2]) / (e.s[j] - e.s[k]) * 100); if ((e.g[j] + e.g[j-1]) / 2 > 28) m += e.s[j] - e.s[j-1]; while (e.s[j] - e.s[i+1] >= 270) i++; const x = e.s[j] - e.s[i]; if (x >= 270) w = Math.max(w, (p[i][2] - p[j][2]) / x * 100); } e.w3 = w; e.m28 = m; const g = G[e.id || '#' + e.i] = G[e.id || '#' + e.i] || { m: 0, w: 0, L: 0, b: 0 }; g.b = Math.max(g.b, b); g.m += m; g.w = Math.max(g.w, w); g.L += e.L; }
    for (const e of net.edges) if (e.k === 'p') { const g = G[e.id || '#' + e.i]; e.gk = e.id || '#' + e.i; e.sc = Math.max(g.w / 25, g.m / 300, g.b / 30); e.tough = e.sc >= 1; if (e.id === 'Pilat') net.lim = e.sc; } }
  return net;
}
const PACE = { calmo: [4.2, 4.8, 4.2], medio: [6.2, 7.2, 6.6], veloce: [9, 11, 11] };
const QUEUE = { poca: 60, normale: 240, tanta: 540 };
function pisteTime(e, pace, board) {
  const v = PACE[pace][e.c]; let t = 0;
  for (let j = 1; j < e.p.length; j++) {
    const d = e.s[j] - e.s[j-1], g = (e.p[j-1][2] - e.p[j][2]) / (d || 1) * 100;
    t += d / (g > 8 ? v : g > 3 ? v * .75 : g > 0 ? v * (board ? .3 : .45) : g > -2 ? (board ? .7 : 1.3) : .7);
  }
  return t;
}
function build(net, o) {
  const out = Array.from({ length: net.n }, () => []), avoid = new Set(o.avoid || []);
  const add = (a, b, x) => out[a].push(Object.assign({ from: a, to: b }, x));
  for (const e of net.edges) {
    if (e.k === 'p') {
      const hard = e.c > o.color || e.mx > (o.cap || 999) && !(o.must || []).includes(e.id); if (hard || avoid.has(e.id) || o.soft && e.tough && !(o.must || []).includes(e.id) && !(o.okp || []).includes(e.gk)) continue; // mai un colore oltre la scelta, nemmeno per un raccordo corto
      const t = pisteTime(e, o.pace, o.board); const pf = (o.pref && e.c ? 1 + 1.6 * (1 - e.ez) : 1) * (o.relax && e.max > 36 ? 3 : 1); add(e.a, e.b, { k: 'p', e, t, c: t * pf + (pf > 1 ? e.L * .12 * (1 - e.ez) : 0) });
      const up = Math.max(0, e.drop);
      if (e.L < 350 && up < 6 && e.max < 7) { const r = e.L / 1.1 + up * 4; add(e.b, e.a, { k: 'w', e, rev: 1, t: r, c: r * 2.2 }); }
    } else {
      const dz = Math.abs(e.drop); if (e.k === 'l' && dz > 25 && dz / (e.L || 1) > .35) continue;
      const t1 = e.L / 1 + Math.max(0, -e.drop) * 4 + 4, t2 = e.L / 1 + Math.max(0, e.drop) * 4 + 4;
      add(e.a, e.b, { k: 'w', e, t: t1, c: t1 * 2 }); add(e.b, e.a, { k: 'w', e, rev: 1, t: t2, c: t2 * 2 });
    }
  }
  for (const l of net.lifts) {
    if (l.ty === 'bus' && !o.bus) continue;
    if (o.date && l.end && o.date > l.end) continue;
    if (o.closed && o.closed.includes(l.i)) continue;
    if (o.zone && !o.zone.includes(l.r) || o.zone && l.ty === 'bus') continue;
    if (o.board && l.ty === 'platter') continue;
    if (l.ty === 'magic_carpet' || l.ty === 'rope_tow') continue;
    const big = l.ty === 'gondola' || l.ty === 'cable_car', w = o.wait && o.wait[l.i] >= 0 ? Math.max(30, o.wait[l.i]) : l.ty === 'bus' ? 900 : QUEUE[o.queue] * (l.ty === 'platter' ? .5 : big ? 1.2 : 1) + (l.ty === 'cable_car' ? 180 : l.ty === 'funicular' ? 150 : 0);
    const wire = l.ty !== 'bus' && l.r !== '11';
    add(l.a, l.b, { k: 'u', l, w, t: l.s + w, c: l.s + w + (l.ty === 'bus' ? 900 : 0) });
    if (l.both) add(l.b, l.a, { k: 'u', l, rev: 1, w: w * .4, t: l.s + w * .4, c: l.s + w * .4 + (wire ? 900 : l.ty === 'bus' ? 900 : 0), down: wire ? 1 : 0 });
  }
  return out;
}
function sssp(out, s) {
  const n = out.length, d = new Float64Array(n).fill(Infinity), tm = new Float64Array(n).fill(Infinity), pv = Array(n), h = [[0, s]]; d[s] = 0; tm[s] = 0;
  while (h.length) {
    const top = h[0], last = h.pop();
    if (h.length) { let i = 0; h[0] = last; for (;;) { let l = 2*i+1, r = l+1, m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
    const [du, u] = top; if (du > d[u]) continue;
    for (const a of out[u]) { const nd = du + a.c; if (nd < d[a.to] - 1e-9) { d[a.to] = nd; tm[a.to] = tm[u] + a.t; pv[a.to] = a; h.push([nd, a.to]); let i = h.length - 1; while (i) { const q = (i-1) >> 1; if (h[q][0] <= h[i][0]) break; [h[q], h[i]] = [h[i], h[q]]; i = q; } } }
  }
  return { d, tm, pv };
}
function rngf(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* o: {start,end,t0,t1 (minuti),color,cap,pace,queue,board,bus,date,must:[idPista],areas:[nodo],avoid,reopen,seed,ms} */
async function plan(net, o, tick) {
  o = Object.assign({ color: 1, cap: 999, pace: 'medio', queue: 'normale', t0: 540, t1: 960, must: [], areas: [], avoid: [], ms: 1400, seed: 7, margin: 15 }, o);
  await yl(); const C_ = o._c || { out: build(net, o), memo: new Map(), pair: new Map() }, out = C_.out, memo = C_.memo, S = s => { let r = memo.get(s); if (!r) memo.set(s, r = sssp(out, s)); return r; };
  const end = o.end ?? o.start, rnd = rngf(o.seed), budget = (o.t1 - o.t0 - (o.lunch && o.t0 < 780 && o.t1 > 750 ? o.lunch : 0) - (o.relax ? (o.t1 - o.t0) / 60 * 9 : 0)) * 60;
  const reach = S(o.start), path = (a, b) => { const r = S(a); if (r.d[b] === Infinity) return null; const p = []; for (let x = b; x !== a;) { const q = r.pv[x]; p.push(q); x = q.from; } return p.reverse(); };
  const seenPair = C_.pair, P = (a, b) => { const k = a * 4096 + b; let r = seenPair.get(k); if (r === undefined) seenPair.set(k, r = path(a, b)); return r; };
  const arcs = []; for (const l of out) for (const a of l) if (a.k === 'p' && reach.d[a.from] < Infinity && S(a.to).d[end] < Infinity) arcs.push(a);
  const cand = arcs.filter(a => a.e.L > 90 && !(o.pref && a.e.c && a.e.ez < .5)).map(a => ({ in: a.from, out: a.to, t: a.t, arcs: [a] }));
  const expand = seq => { let cur = o.start; const r = []; for (const x of seq) { const p = P(cur, x.in); if (!p) return null; for (const q of p) r.push(q); for (const q of x.arcs) r.push(q); cur = x.out; } const p = P(cur, end); if (!p) return null; for (const q of p) r.push(q); return r; };
  const time = seq => { let cur = o.start, t = 0; for (const x of seq) { t += S(cur).tm[x.in] + x.t; cur = x.out; } return t + S(cur).tm[end]; };
  let bonus = 0; const clock = arcsL => { let t = o.t0 * 60; const st = stops(net, o); bonus = 0; for (const a of arcsL) { if (a.l) { if (t < a.l.h[0] * 60) t = a.l.h[0] * 60; if (t + a.w > (a.l.h[1] - o.margin) * 60) return Infinity; } t += a.t; const s = st(a, t); if (s) { t += s.dur; bonus += s.v * 1700; } } return t; };
  const worth = e => (o.pref && e.c ? (o.relax ? -.35 : -.12) * (1 - e.ez) + .85 * e.ez : 1) * (o.relax ? .3 + 1.5 * (e.v || 0) : 1);
  const score = arcsL => { const se = new Map(o.used || []), nm = new Set(o.names || []), up = new Map(); let v = 0; for (const a of arcsL) { if (a.k === 'p') { const k = se.get(a.e.i) || 0; se.set(a.e.i, k + 1); if (!k) { const q = worth(a.e); v += a.e.L * q; if (a.e.L > 200 && a.e.id && !nm.has(a.e.id)) { nm.add(a.e.id); v += 350 * Math.max(0, q); } } else v += a.e.L * (o.pref && a.e.c && a.e.ez < .5 ? -.3 : k === 1 ? (o.relax ? .25 : .4) : k === 2 ? .12 : -.1); } else if (a.k === 'w') v -= a.e.L * (o.relax ? 9 : 5); else { const n = up.get(a.l.i) || 0; up.set(a.l.i, n + 1); if (o.relax && !n) v += (a.l.v || 0) * 500; if (o.relax) v -= 520; v -= Math.min(n, 4) * (o.relax ? 300 : o.color ? 90 : 20) + (a.down ? 300 : 0) + (a.l.ty === 'platter' ? 150 : 0); } } return v; };
  // tappe obbligatorie
  const must = [], missing = [];
  for (const id of o.must) { const a = arcs.filter(a => a.e.id === id); if (!a.length) { missing.push(id); continue; }
    // percorre la pista intera: catena piu lunga di tratti con quel nome
    let best = null; for (const s of a) { const ch = [s]; let g = 1; while (g) { g = 0; const nx = a.filter(q => q.from === ch[ch.length-1].to && !ch.includes(q)).sort((x, y) => y.e.L - x.e.L)[0]; if (nx) { ch.push(nx); g = 1; } } const L = ch.reduce((t, q) => t + q.e.L, 0); if (!best || L > best.L) best = { L, ch }; }
    must.push({ in: best.ch[0].from, out: best.ch[best.ch.length-1].to, t: best.ch.reduce((t, q) => t + q.t, 0), arcs: best.ch, must: 1 }); }
  for (const n of o.areas) { if (n === o.start) continue; if (reach.d[n] < Infinity && S(n).d[end] < Infinity) must.push({ in: n, out: n, t: 0, arcs: [], must: 1 }); else missing.push(n); }
  if (reach.d[end] === Infinity) return { fail: 'ritorno', missing };
  const okT = seq => { const e = expand(seq); if (!e) return null; const c = clock(e); return c <= o.t1 * 60 ? { e, c, v: score(e) + bonus + (c - o.t0 * 60) * (o.relax ? 1.1 : .7) } : null; };
  let base = []; const tooLate = [], lock = o.first != null && S(o.start).d[o.first] < Infinity && S(o.first).d[end] < Infinity ? 1 : 0;
  if (lock) base = [{ in: o.first, out: o.first, t: 0, arcs: [], must: 1 }];
  for (const m of must) { let b = null; for (let i = lock; i <= base.length; i++) { const s = [...base.slice(0, i), m, ...base.slice(i)], t = time(s); if (!b || t < b.t) b = { t, s }; } const r = okT(b.s); if (r) base = b.s; else tooLate.push(m); }
  for (let k = 0; k < 40 && base.length > 2 + lock; k++) { const i = lock + (rnd() * (base.length - lock) | 0), s = base.slice(), [m] = s.splice(i, 1); s.splice(lock + (rnd() * (s.length + 1 - lock) | 0), 0, m); if (time(s) < time(base) && okT(s)) base = s; }
  const fill = seq => {
    let cur = okT(seq); if (!cur) return null;
    for (;;) {
      const T0 = time(seq), used = new Map(); for (const a of cur.e) if (a.k === 'p') used.set(a.e.i, (used.get(a.e.i) || 0) + 1); let best = null; const nodes = [o.start, ...seq.map(x => x.out)], nx = [...seq.map(x => x.in), end];
      const L = [];
      for (const c of cand) { const u = used.get(c.arcs[0].e.i) || 0; if (u > 2) continue; const w = [1, .3, .12][u]; for (let i = lock; i < nodes.length; i++) { const dt = S(nodes[i]).tm[c.in] + c.t + S(c.out).tm[nx[i]] - S(nodes[i]).tm[nx[i]]; if (T0 + dt > budget) continue; L.push([w * worth(c.arcs[0].e) * c.arcs[0].e.L / Math.max(60, dt) * (.75 + rnd() * .5), c, i]); } }
      L.sort((a, b) => b[0] - a[0]);
      for (const [, c, i] of L.slice(0, 26)) { const s = [...seq.slice(0, i), c, ...seq.slice(i)], r = okT(s); if (!r) continue; const q = (r.v - cur.v) / Math.max(60, r.c - cur.c); if (r.v > cur.v + (o.color ? 60 : 5) && (!best || q > best.q)) best = { q, s, r }; }
      if (!best) return { seq, ...cur }; seq = best.s; cur = best.r;
    }
  };
  let best = fill(base); if (!best) return { fail: 'orario', missing, tooLate: tooLate.length };
  const T = Date.now(); let cur = best, n = 0;
  while (Date.now() - T < o.ms && n < (o.iters || 1e9)) {
    n++; const kill = .15 + rnd() * .45, a = rnd() * cur.seq.length, w = cur.seq.length * kill;
    const seq = cur.seq.filter((x, i) => x.must || !(rnd() < .5 ? i >= a && i < a + w : rnd() < kill));
    const r = fill(seq); if (r && (r.v > cur.v || rnd() < .08)) cur = r; if (r && r.v > best.v) best = r;
    if (tick && n % 2 === 0) await tick((Date.now() - T) / o.ms);
  }
  if (o.relax) for (const k of [2.4, 2, 1.6, 1.3]) { o.stay = k; const c = clock(best.e); if (c <= o.t1 * 60) break; o.stay = 1; }
  return { t: clock(best.e), arcs: best.e, score: best.v, missing, tooLate: tooLate.length, iters: n, o };
}
/* nodo della rete piu vicino a un rifugio, raggiungibile da a e che porta a b */
function hutNode(net, out, h, a, b) {
  const A = sssp(out, a), c = []; net.pos.forEach((p, i) => { if (p) { const d = hyp(p[0]-h[2], p[1]-h[3]); if (d < 280 && A.d[i] < Infinity) c.push([d + Math.abs(p[2]-h[4]), i]); } });
  c.sort((x, y) => x[0]-y[0]); for (const [d, i] of c) if (sssp(out, i).d[b] < Infinity) return { i, d }; return null;
}
/* come si torna a valle da n: con gli sci oppure prendendo cabinovie e funivie anche in discesa */
function descents(net, o, n, end) {
  const mk = (cab) => { const out = build(net, Object.assign({}, o, { pref: 0, queue: 'poca' })).map(l => l.map(a => { const e = a.e; let c; if (a.k === 'p') c = a.t * (e.c === 2 ? 12 : cab ? (e.c ? 3.5 : 1.4) : (e.c ? 1.25 : 1)) + (cab && e.max > 28 ? 260 : 0); else if (a.k === 'w') c = a.t * 2.2; else c = a.down || a.rev ? a.t + (cab ? 0 : 5400) : a.t + (cab ? 240 : 420); return Object.assign({}, a, { c }); }));
    const r = sssp(out, n); if (r.d[end] === Infinity) return null; const arcs = []; for (let x = end; x !== n;) { const q = r.pv[x]; arcs.push(q); x = q.from; } arcs.reverse();
    let t = 0, late = cab ? 1005 : 990, d = [0, 0, 0], mx = 0, mp = '', dn = [], up = 0, w = 0; for (const a of arcs) { if (a.l) { late = Math.min(late, a.l.h[1] - 10 - (t + a.w)/60); if (a.rev) dn.push(a.l); else up++; } else if (a.k === 'p') { d[a.e.c] += a.e.L; if (a.e.max > mx) { mx = a.e.max; mp = a.e.id; } } else w += a.e.L; t += a.t; }
    if (!cab) late = Math.min(late, 990 - t/60); return { cab, arcs, t, late, km: d.map(v => v/1000), max: mx, mp, dn, up, w }; };
  const sci = mk(false), cab = mk(true); return { sci, cab: cab && cab.dn.length ? cab : null };
}
/* il pranzo e gia in uno dei tratti fatti? */
const ate = (net, segs) => segs.some(s => { if (!s.o.lunch) return false; let t = s.o.t0*60, hit = false; const st = stops(net, s.o); for (const a of s.arcs) { if (a.l && t < a.l.h[0]*60) t = a.l.h[0]*60; t += a.t; const r = st(a, t); if (r) { t += r.dur; if (r.kind === 'pranzo') hit = true; } } return hit; });
/* giornata intera: mattina, pranzo scelto, pomeriggio, aperitivo, discesa */
async function day(net, o, tick) {
  o = Object.assign({ color: 1, cap: 999, pace: 'medio', queue: 'normale', t0: 540, t1: 975, must: [], areas: [], avoid: [], ms: 1500 }, o);
  const end = o.end ?? o.start, out = build(net, o), _c = { out, memo: new Map(), pair: new Map() }, segs = [], miss = [], used = new Map(), names = new Set(); let cur = o.start, t = o.t0, k = 0, down = null, lost = [], late = 0;
  const E = o.eat && hutNode(net, out, o.eat, o.start, end), A = o.ape && hutNode(net, out, o.ape, E ? E.i : o.start, end); if (o.eat && !E) miss.push(o.eat[1]); if (o.ape && !A) miss.push(o.ape[1]);
  let apeT = o.apeT || 900, tail = null; if (A) { down = descents(net, o, A.i, end); const { sci, cab } = down; tail = o.down === 'cabina' ? cab || sci : o.down === 'sci' ? sci || cab : sci && sci.km[2] < .05 && sci.max < (o.relax ? 31 : o.color ? 40 : 26) && sci.dn.length === 0 && sci.late >= apeT + o.apeD - 25 ? sci : cab || sci; if (tail) { const m = tail.late - o.apeD - 5; if (m < apeT) { apeT = m; down.early = 1; } down.use = tail; } }
  const legs = []; if (E) legs.push({ end: E.i, t1: Math.min(745, (A && tail ? apeT - sssp(out, E.i).tm[A.i] / 60 * 1.1 : o.t1 - 30) - (o.lunch || 60) - 10), stop: { kind: 'pranzo', h: o.eat, dur: (o.lunch || 60) * 60, from: 700 } }); if (A && tail) legs.push({ end: A.i, t1: apeT, stop: { kind: 'aperitivo', h: o.ape, dur: o.apeD * 60, from: apeT - 12 }, last: 1 }); if (!tail) legs.push({ end, t1: o.t1 });
  for (const g of legs) { await yl(); const q = Object.assign({}, o, { start: cur, end: g.end, t0: t, t1: g.t1, used, names, _c, lunch: E ? 0 : o.lunch, first: k ? null : o.first, must: k ? lost : o.must, areas: k ? [] : o.areas, ms: o.ms / legs.length, margin: 15 }), j = k++;
    if (g.end !== cur || g.t1 - t > 45) { const r = await plan(net, q, tick && (p => tick((j + p) / legs.length))); if (r.fail) { if (r.fail === 'orario' && g.stop) { const s = sssp(out, cur), arcs = []; for (let x = g.end; x !== cur;) { const v = s.pv[x]; arcs.push(v); x = v.from; } arcs.reverse(); segs.push({ arcs, o: q }); t += s.tm[g.end] / 60; late = 1; } else return r; } else { lost = r.missing.filter(v => typeof v === 'string'); if (!g.stop) miss.push(...lost); late += r.tooLate; segs.push({ arcs: r.arcs, o: r.o }); t = r.t / 60; for (const a of r.arcs) if (a.k === 'p') { used.set(a.e.i, (used.get(a.e.i) || 0) + 1); if (a.e.id) names.add(a.e.id); }
      // ancora tempo: aggiunge altri anelli invece di finire presto
      for (let z = 0; z < (o.quick ? 3 : 6) && g.t1 - t > 40; z++) { await yl(); const t9 = t, go = u => plan(net, Object.assign({}, q, { start: g.end, t0: t, lunch: t < 770 && !ate(net, segs) ? q.lunch : 0, first: null, must: [], areas: [], ms: o.quick ? 90 : 260 }, u)), some = r => !r.fail && r.arcs.some(a => a.k === 'p');
        // zona piccola: le piste nuove sono finite, ripete le migliori
        let r2 = z < 3 ? await go({}) : { fail: 1 }; if (!some(r2) && !o.quick) r2 = await go({ used: new Map(), names: new Set() }); if (!some(r2) && !o.quick) r2 = await go({ used: new Map(), names: new Set(), relax: 0 }); if (!some(r2)) break; segs.push({ arcs: r2.arcs, o: r2.o }); t = r2.t / 60; for (const a of r2.arcs) if (a.k === 'p') used.set(a.e.i, (used.get(a.e.i) || 0) + 1); if (t - t9 < 5) break; } } }
    else segs.push({ arcs: [], o: q });
    if (g.stop) { const w = Math.max(0, g.stop.from - t); g.stop.dur += w * 60; g.stop.at = g.end; segs[segs.length-1].stop = g.stop; t += g.stop.dur / 60; if (g.last && t > tail.late) { const x = t - tail.late; if (x < 25) { g.stop.dur -= x * 60; t = tail.late; } else return Object.assign(await day(net, Object.assign({}, o, { ape: null }), tick), { noApe: o.ape[1] }); } } cur = g.end; }
  if (tail) segs.push({ arcs: tail.arcs, o: Object.assign({}, o, { relax: 0, lunch: 0 }) });
  return { segs, arcs: segs.flatMap(s => s.arcs), missing: miss, tooLate: late, o, down };
}
/* Soste: pranzo in rifugio e, nel giro panoramico, fermate dove la vista e davvero aperta */
function stops(net, o) {
  let lunch = !!o.lunch && o.t0 < 780, next = o.t0 * 60 + 1500, n = 0; const seen = [o.ape, o.eat].filter(Boolean).map(h => [h[2], h[3]]);
  return (a, t) => {
    if (a.k === 'w') return null; const p = net.pos[a.to], nv = net.nv && net.nv[a.to], h = net.hut[a.to];
    if (lunch && lunchAt(net, a, t)) { lunch = false; next = Math.max(next, t + o.lunch * 60 + 2400); return { k: 'r', kind: 'pranzo', name: h ? h[1] : 'Pausa pranzo', ph: h && h[5], dur: o.lunch * 60, see: nv ? nv[1] : [], v: 0 }; }
    if (!o.relax || !nv || t < next || n > 5 || t > (o.t1 - 25) * 60) return null;
    const need = t > next + 2400 ? .42 : .6; if (nv[0] < need || seen.some(q => hyp(q[0]-p[0], q[1]-p[1]) < 1100)) return null;
    const v = net.vp[a.to], w = v ? v[6] : 0; seen.push(p); n++; next = t + 2700;
    return { k: 'r', kind: 'vista', name: v ? v[1] : h ? 'Terrazza di ' + h[1] : 'Sosta panoramica', dur: 900 * (o.stay || 1) + w * 2 / .9, see: [...new Set([...(v ? v[8] : []), ...nv[1]])], vp: v ? [v[2], v[3], v[4]] : null, walk: w, hut: h ? h[1] : '', v: Math.max(nv[0], v ? v[7] : 0) };
  };
}
const lunchAt = (net, a, t) => t > 12.1 * 3600 && net.hut[a.to] && (a.k !== 'w') || t > 12.9 * 3600;
const NAMES = ['blu', 'rossa', 'nera'];
const turn = (u, v) => Math.atan2(u[0]*v[1] - u[1]*v[0], u[0]*v[0] + u[1]*v[1]) / D2;   // >0 sinistra
const dirAt = (p, from, len) => { // direzione dei primi/ultimi metri
  const q = from ? p : p.slice().reverse(); let j = 1, s = 0; while (j < q.length - 1 && (s += hyp(q[j][0]-q[j-1][0], q[j][1]-q[j-1][1])) < len) j++;
  const v = [q[j][0]-q[0][0], q[j][1]-q[0][1]]; return from ? v : [-v[0], -v[1]]; };
const apts = a => a.k === 'u' ? (a.rev ? a.l.p.slice().reverse() : a.l.p) : (a.rev ? a.e.p.slice().reverse() : a.e.p);
/* Trasforma gli archi in tappe leggibili, con orario, pendenze, bivi, avvisi */
function describe(net, res) {
  const o = res.o, steps = [], segs = res.segs || [{ arcs: res.arcs, o }]; let t = o.t0 * 60, st;
  const outP = net._out || (net._out = (() => { const m = Array.from({ length: net.n }, () => []); for (const e of net.edges) if (e.k === 'p') m[e.a].push(e); return m; })());
  const eat = a => { const r = st(a, t); if (!r) return; const p = net.pos[a.to]; steps.push(Object.assign(r, { t, pts: [p, p], L: 0, arcs: [], notes: [], names: r.see.map(i => net.vn[i]) })); t += r.dur; };
  for (const g of segs) { st = stops(net, g.o); g.arcs.forEach(a => {
    const pts = apts(a); let s = steps[steps.length-1];
    if (a.k === 'u') { const open = a.l.h[0]*60; let wait = a.w; if (t < open) { wait += open - t; } const st = { k: 'u', l: a.l, rev: a.rev, down: a.down, name: a.l.n, t, wait, dur: wait + a.l.s, pts: pts.slice(), L: a.l.L, dz: pts[pts.length-1][2] - pts[0][2], arcs: [a] }; steps.push(st); t += st.dur; eat(a); return; }
    if (a.k === 'w') { if (s && s.k === 'w') { s.pts.push(...pts.slice(1)); s.dur += a.t; s.L += a.e.L; s.arcs.push(a); } else steps.push({ k: 'w', name: a.e.n || '', t, dur: a.t, pts: pts.slice(), L: a.e.L, arcs: [a] }); t += a.t; eat(a); return; }
    const same = s && s.k === 'p' && (s.id === a.e.id || !a.e.id && a.e.L < 260 || !s.id && s.L < 260);
    if (same && (s.c === a.e.c || a.e.L < 200 || s.L < 200)) { if (!s.id) s.id = a.e.id; if (!s.r) s.r = a.e.r; s.pts.push(...pts.slice(1)); s.dur += a.t; s.L += a.e.L; s.c = Math.max(s.c, a.e.c); s.arcs.push(a); }
    else steps.push({ k: 'p', id: a.e.id, r: a.e.r, c: a.e.c, t, dur: a.t, pts: pts.slice(), L: a.e.L, arcs: [a] });
    t += a.t; eat(a);
  }); if (g.stop) { const s = g.stop, h = s.h, p = net.pos[s.at], nv = net.nv && net.nv[s.at]; steps.push({ k: 'r', kind: s.kind, name: h[1], ph: h[5], dur: s.dur, t, pts: [p, p], L: 0, arcs: [], notes: [], walk: hyp(h[2]-p[0], h[3]-p[1]), names: (nv ? nv[1] : []).map(i => net.vn[i]) }); t += s.dur; } }
  // assorbe gli spostamenti minuscoli nella tappa vicina
  const S2 = []; for (const s of steps) { const p = S2[S2.length-1]; if (s.k === 'w' && s.L < 45 && p) { p.pts.push(...s.pts.slice(1)); p.dur += s.dur; p.extra = 1; } else if (p && s.k === 'p' && p.k === 'p' && p.id && p.id === s.id) { p.pts.push(...s.pts); p.dur += s.dur; p.L += s.L; p.c = Math.max(p.c, s.c); p.arcs.push(...s.arcs); } else S2.push(s); }
  if (S2.length > 1 && S2[0].k === 'w' && S2[0].L < 45) { S2[1].t = S2[0].t; S2[1].dur += S2[0].dur; S2[1].pts.unshift(...S2[0].pts); S2.shift(); }
  // tratti cortissimi: entrano nella pista accanto
  for (let i = 0; i < S2.length; i++) { const s = S2[i]; if (s.k !== 'p' || s.L >= 130) continue; const n = S2[i+1], q = S2[i-1];
    if (n && n.k === 'p') { n.pts.unshift(...s.pts); n.arcs.unshift(...s.arcs); n.L += s.L; n.dur += s.dur; n.t = s.t; n.c = Math.max(n.c, s.c); S2.splice(i--, 1); }
    else if (q && q.k === 'p') { q.pts.push(...s.pts); q.arcs.push(...s.arcs); q.L += s.L; q.dur += s.dur; q.c = Math.max(q.c, s.c); S2.splice(i--, 1); } }
  S2.forEach((s, i) => {
    if (s.k !== 'p') { s.notes = []; if (s.k === 'w') { s.name = s.name || 'Spostamento a piedi'; } return; }
    const by = [0, 0, 0]; s.arcs.forEach(a => by[a.e.c] += a.e.L); s.c = by[2] > 90 ? 2 : by[1] > 90 ? 1 : by.indexOf(Math.max(...by));
    s.name = s.id || 'Raccordo'; s.color = NAMES[s.c]; s.notes = [];
    // profilo della tappa
    let d = 0; s.prof = []; for (const a of s.arcs) { a.e.p.forEach((q, j) => { if (j || !s.prof.length) s.prof.push({ d: d + a.e.s[j], z: q[2], g: a.e.g[j], x: q[0], y: q[1] }); }); d += a.e.L; }
    s.drop = Math.max(0, s.prof[0].z - s.prof[s.prof.length-1].z); s.max = Math.max(0, ...s.prof.map(q => q.g)); s.avg = s.drop / s.L * 100;
    const seg = (test, min) => { const r = []; let b = null; s.prof.forEach((q, j) => { if (test(q)) { if (!b) b = { a: q.d, m: q.g, z: q.d, j }; b.z = q.d; b.m = Math.max(b.m, q.g); b.mid = s.prof[(b.j + j) >> 1]; } else if (b) { r.push(b); b = null; } }); if (b) r.push(b); return r.filter(q => q.z - q.a >= min); };
    const lim = 25; s.steep = []; { let d = 0; for (const a of s.arcs) { for (const q of a.e.st) { const l = s.steep[s.steep.length-1]; if (l && d + q.a - l.z < 30) { l.z = d + q.z; l.m = Math.max(l.m, q.m); } else s.steep.push({ a: d + q.a, z: d + q.z, m: q.m }); } d += a.e.L; } for (const q of s.steep) { const m = (q.a + q.z) / 2; q.mid = s.prof.reduce((b, v) => Math.abs(v.d - m) < Math.abs(b.d - m) ? v : b); } }
    s.max = s.steep.length ? Math.max(...s.steep.map(q => q.m)) : Math.min(s.max, lim);
    for (const q of s.steep) s.notes.push({ k: 'steep', d: q.a, len: q.z - q.a, m: q.m, p: q.mid });
    for (const q of seg(q => q.g < 4, 110).slice(0, 2)) s.notes.push({ k: 'flat', d: q.a, len: q.z - q.a, up: q.m < 0, p: q.mid });
    if (s.c) { let d0 = 0; for (const q of s.prof) if (q.g > 22) d0 = q.d; if (s.L - d0 > 350) s.notes.push({ k: 'easy', d: d0, len: s.L - d0, all: d0 < 40 }); }
    // bivi: altre piste che partono dal nodo in cui passo
    const other = (n, own) => outP[n].filter(e => e.i !== own.i && (e.L > 120 || outP[e.b].some(q => q.L > 120 && !s.arcs.some(a => a.e.i === q.i))) && (!(e.id && e.id === own.id) || e.c > own.c)).map(e => { let q = e; if (e.L <= 120 && !e.id) q = outP[e.b].filter(v => v.L > 120).sort((a, b) => b.c - a.c)[0] || e; let k = 0; while (k < e.p.length-1 && e.s[k] < 55) k++; return { e, n: q.id ? q.id === own.id ? 'l\'altro ramo' : q.id : 'un raccordo', c: Math.max(e.c, q.c), p: e.p[k] }; });
    const fork = (d, inn, own, node, last) => { const al = other(node, own); if (!al.length) return; const mine = turn(inn, dirAt(own.p, true, 60)); for (const a of al) a.t = turn(inn, dirAt(a.e.p, true, 60)); const lf = al.some(a => a.t > mine+7), rt = al.some(a => a.t < mine-7), near = al.some(a => Math.abs(a.t-mine) <= 7), side = near ? '' : lf && rt ? 'centro' : lf ? 'destra' : 'sinistra'; al.sort((a, b) => b.c-a.c);
      const no = [...new Map(al.map(a => [a.n + a.c, { n: a.n, c: a.c, p: a.p }])).values()]; let k = 0; while (k < own.p.length-1 && own.s[k] < 55) k++;
      s.notes.push({ k: 'fork', d, side, into: own.id && own.id !== s.id ? own.id : '', me: own.id || 'il raccordo', mc: own.c, mp: own.p[k], no, other: no[0].n, oc: no[0].c, p: own.p[0], danger: no.some(a => a.c > o.color), last }); };
    { let h = i-1; while (h >= 0 && S2[h].k === 'r') h--; const b = S2[h]; if (!S2[i-1] || S2[i-1].k !== 'p') fork(0, b && b.pts.length > 1 ? dirAt(b.pts, false, 60) : dirAt(s.pts, true, 60), s.arcs[0].e, s.arcs[0].from); }
    d = 0; s.arcs.forEach((a, j) => { const own = s.arcs[j+1] || (S2[i+1] && S2[i+1].k === 'p' ? S2[i+1].arcs[0] : null); d += a.e.L; if (own && own.k === 'p') fork(d, dirAt(a.e.p, false, 40), own.e, own.from); });
    { const w = Math.max(...s.arcs.map(a => a.e.c)), m = s.arcs.reduce((v, a) => v + (a.e.c === w ? a.e.L : 0), 0); if (w > s.c && m > 5) s.notes.push({ k: 'mix', d: 0, c: w, len: m }); }
    s.notes.sort((a, b) => a.d - b.d);
    const pr = S2[i-1]; if (pr && pr.k === 'u' && pr.pts.length > 1) { const g = turn(dirAt(pr.pts, false, 60), dirAt(s.pts, true, 50)); s.exit = Math.abs(g) > 140 ? 'girati e scendi verso valle' : g > 25 ? 'esci a sinistra' : g < -25 ? 'esci a destra' : 'esci dritto'; }
  });
  for (const s of S2) if (s.k === 'p') s.view = s.arcs.reduce((t, a) => t + (a.e.v || 0) * a.e.L, 0) / s.L;
  const pi = S2.filter(s => s.k === 'p'), sum = { km: 0, drop: 0, up: 0, lifts: 0, walk: 0, end: t, n: new Set(pi.filter(s => s.id).map(s => s.id)).size, byc: [0, 0, 0], bus: S2.filter(s => s.k === 'u' && s.l.ty === 'bus').length };
  for (const s of S2) { if (s.k === 'p') { sum.km += s.L / 1000; sum.drop += s.drop; s.arcs.forEach(a => sum.byc[a.e.c] += a.e.L / 1000); } else if (s.k === 'u') { if (s.l.ty !== 'bus') sum.lifts++; sum.up += Math.max(0, s.dz); } else sum.walk += s.L; }
  const hot = []; for (const s of S2) if (s.k === 'p') for (const q of s.steep) if (!hot.some(h => hyp(h.q.mid.x-q.mid.x, h.q.mid.y-q.mid.y) < 90)) hot.push({ s, q, line: s.prof.filter(v => v.d >= q.a && v.d <= q.z).map(v => [v.x, v.y, v.z]) });
  sum.hot = hot.sort((a, b) => b.q.m - a.q.m); sum.hot.forEach((h, i) => h.n = i + 1); sum.easy = pi.reduce((t, s) => t + s.arcs.reduce((u, a) => u + a.e.ez * a.e.L, 0), 0) / 1000;
  // ultimo impianto critico per il rientro
  let crit = null; S2.forEach(s => { if (s.k === 'u') { const m = s.l.h[1] - (s.t + s.wait) / 60; s.slack = m; if (!crit || m < crit.slack) crit = s; } }); sum.crit = crit;
  return { steps: S2, sum };
}
/* rimette in fila gli orari dopo una modifica: un solo pranzo, e le attese prima di una sosta fissa si accorciano */
function retime(net, q, segs, old) {
  let t = q.o.t0 * 60, had = false, k = 0; const want = segs.some(g => g.o.lunch);
  return segs.map(g => { const o = { ...g.o, t0: t/60, lunch: had ? 0 : g.o.lunch }; if (want && !had && o.lunch && o.t0 >= 780) o.t0 = 779; const st = stops(net, o);
    for (const a of g.arcs) { if (a.l && t < a.l.h[0]*60) t = a.l.h[0]*60; t += a.t; const s = st(a, t); if (s) { t += s.dur; if (s.kind === 'pranzo') had = true; } }
    const n = { ...g, o }; if (g.stop) { const b = (g.stop.kind === 'pranzo' ? q.o.lunch || 60 : q.o.apeD || 45)*60, p = old[k++], from = p ? p.t + p.dur - b : t; n.stop = { ...g.stop, dur: Math.min(g.stop.dur, b + Math.max(0, from-t)) }; t += n.stop.dur; } return n; });
}
/* cambia una pista sola in un giro gia fatto: la inserisce (add) o la toglie (cut) e lascia uguale tutto il resto */
function edit(net, q, { add, cut }) {
  const id = add || cut, segs0 = q.segs || [{ arcs: q.arcs, o: q.o }], has = a => a.k === 'p' && a.e.id === id, D0 = describe(net, q), fixed = D0.steps.filter(s => s.k === 'r' && segs0.some(g => g.stop && g.stop.h[1] === s.name)), end0 = D0.sum.end, sl0 = D0.sum.crit ? D0.sum.crit.slack : 99, vis = d => d.steps.filter(s => s.k === 'r').map(s => s.name), v0 = vis(D0), keepM = (q.o.must || []).filter(m => m !== id), lim = Math.max(end0, (q.o.t1 + 15)*60), last = segs0.reduce((m, g, i) => g.stop && g.stop.kind === 'aperitivo' ? i : m, 1e9);
  const tE = [...new Set(net.edges.filter(e => e.k === 'p' && e.tough && e.sc < (net.lim || 1.2) && !(q.o.avoid || []).includes(e.id)).map(e => e.gk))], base = { ...q.o, must: keepM, avoid: cut ? [...(q.o.avoid || []), cut] : (q.o.avoid || []).filter(x => x !== id) };
  const lev = [base]; if (add) { if (q.o.soft) lev.push({ ...base, okp: [...new Set([...(q.o.okp || []), ...tE])] }); if (q.o.zone) lev.push(...lev.map(o => ({ ...o, zone: null }))); }
  for (const o of lev) {
    const out = build(net, o); let ch = [];
    if (add) { // la pista chiesta entra anche se e fuori dai limiti, i collegamenti no
      const A = build(net, { ...o, color: 2, cap: 999, soft: false }).flat().filter(has); for (const a of A) if (!out[a.from].some(b => b.k === 'p' && b.e === a.e)) out[a.from].push(a);
      let L = 0; for (const s of A) { const c = [s]; for (;;) { const nx = A.filter(x => x.from === c[c.length-1].to && !c.includes(x)).sort((x, y) => y.e.L-x.e.L)[0]; if (!nx) break; c.push(nx); } const l = c.reduce((t, a) => t+a.e.L, 0); if (l > L) { L = l; ch = c; } } if (!ch.length) return null; }
    const own = new Set(o.okp || []), okp0 = new Set(q.o.okp || []); if (o.soft) for (const l of out) for (const a of l) if (a.k === 'p' && a.e.tough && own.has(a.e.gk) && !okp0.has(a.e.gk) && !has(a)) a.c += 900;
    const memo = new Map(), S = n => { let x = memo.get(n); if (!x) memo.set(n, x = sssp(out, n)); return x; }, P = (a, b) => { const x = S(a), p = []; if (x.d[b] === Infinity) return null; for (let n = b; n !== a;) { const v = x.pv[n]; p.push(v); n = v.from; } return p.reverse(); };
    const cnt = new Map(); for (const a of q.arcs) if (a.k === 'p') cnt.set(a.e.i, (cnt.get(a.e.i) || 0) + 1);
    let cur = q; const grp = L => { const R = [[]]; L.forEach((g, i) => { R[R.length-1].push(i); if (g.stop && i < L.length-1) R.push([]); }); return R; }, more = () => add ? cur === q : (cur.segs || segs0).some(g => g.arcs.some(has));
    for (let z9 = 0; z9 < 20 && more(); z9++) { const G = cur.segs || [{ arcs: cur.arcs, o: cur.o }], C = [];
      const GR = grp(G).map(l => ({ l, arcs: l.flatMap(k => G[k].arcs), own: l.flatMap(k => G[k].arcs.map(() => k)) }));
      GR.forEach((g, si) => { if (!g.arcs.length || add && g.l[0] > last || cut && si !== GR.findIndex(x => x.arcs.some(has))) return; const n = g.arcs.length, N = [g.arcs[0].from, ...g.arcs.map(a => a.to)], T = [0], M = [0]; g.arcs.forEach((a, i) => { T.push(T[i]+a.t); M.push(M[i]+(a.k === 'p' && keepM.includes(a.e.id) ? 1 : 0)); }); const f = g.arcs.findIndex(has), z = f + g.arcs.slice(f).findIndex(a => !has(a)) + (g.arcs.slice(f).every(has) ? n-f+1 : 0);
        for (let i = 0; i <= (cut ? f : n); i++) for (let j = cut ? z : i; j <= n; j++) { if (M[j] > M[i]) continue; const a = add ? S(N[i]) : null, e = add ? S(ch[ch.length-1].to) : S(N[i]), d = add ? a.d[ch[0].from] + e.d[N[j]] : e.d[N[j]]; if (d === Infinity) continue;
          const dt = (add ? a.tm[ch[0].from] + ch.reduce((t, v) => t+v.t, 0) + e.tm[N[j]] : e.tm[N[j]]) - (T[j]-T[i]), extra = add ? d - a.tm[ch[0].from] - e.tm[N[j]] : 0; if (end0 + dt > lim + 1200) continue;
          // togliere una pista che nel giro si ripete costa poco, toglierne una unica costa molto
          let kv = 0; const u = new Map(); for (let k = i; k < j; k++) { const x = g.arcs[k]; if (x.k !== 'p' || has(x)) continue; const w = (u.get(x.e.i) || 0) + 1; u.set(x.e.i, w); kv += x.t * (cnt.get(x.e.i) > w ? .5 : 4); } C.push({ si, i, j, v: (add ? Math.max(0, dt) : Math.abs(dt)*.6) + kv + extra*.5 }); } });
      C.sort((a, b) => a.v-b.v); let best = null, n = 0; const seen = new Set();
      for (const c of C) { if (n > 400 || best && c.v > best.v) break; const g = GR[c.si], at = i => i ? g.arcs[i-1].to : g.arcs[0].from, a = at(c.i), b = at(c.j), mid = add ? [...P(a, ch[0].from), ...ch, ...P(ch[ch.length-1].to, b)] : P(a, b), home = c.i ? g.own[c.i-1] : g.own[0], arcs = [...g.arcs.slice(0, c.i), ...mid, ...g.arcs.slice(c.j)]; const key = home + '.' + c.si + arcs.map(x => x.k+(x.e ? x.e.i : x.l.i)).join(); if (seen.has(key)) continue; seen.add(key); n++;
        if (!arcs.some(x => x.k === 'p')) continue; const sg = retime(net, q, G.map((x, k) => g.l.includes(k) ? { ...x, arcs: [...g.arcs.filter((_, h) => h < c.i && g.own[h] === k), ...(k === home ? mid : []), ...g.arcs.filter((_, h) => h >= c.j && g.own[h] === k)] } : x), fixed), nq = { ...cur, segs: sg, arcs: sg.flatMap(x => x.arcs) }, d = describe(net, nq);
        if (d.sum.end > lim || d.sum.crit && d.sum.crit.slack < Math.min(15, sl0) || d.steps.some(s => s.k === 'u' && s.t + s.wait > s.l.h[1]*60)) continue; const vs = vis(d), lost = v0.filter(x => !vs.includes(x)).length, v = c.v + lost*500; if (!best || v < best.v) best = { v, q: nq, d }; }
      if (!best) { cur = null; break; } cur = best.q; }
    if (!cur || more()) continue; const ok = [...new Set([...okp0, ...cur.arcs.filter(a => a.k === 'p' && a.e.tough && own.has(a.e.gk)).map(a => a.e.gk)])], nm = l => [...new Set(l.filter(a => a.k === 'p' && a.e.id && a.e.L > 150).map(a => a.e.id))], n1 = nm(cur.arcs), n0 = nm(q.arcs);
    return { q: { ...cur, o: { ...q.o, must: add ? [...keepM, id] : keepM, avoid: base.avoid, okp: ok, zone: o.zone }, missing: (q.missing || []).filter(x => x !== id) }, lost: n0.filter(x => !n1.includes(x) && x !== id), more: n1.filter(x => !n0.includes(x) && x !== id) };
  }
  return null;
}
/* Zone in cui si vuole sciare. l: impianti da cui si entra (il primo e il principale), z: impianti che ne fanno parte */
const ZONES = [
  { id: 'seceda', n: 'Seceda', d: 'Con Col Raiser', top: ['3', 'b'], l: [['2', 'a'], ['14', 'a']], z: ['2', '3', '8', '81', '14', '12'] },
  { id: 'siusi', n: 'Alpe di Siusi', d: 'Con Mont Sëuc', top: ['62', 'a'], l: [['83', 'a'], ['1', 'a'], ['64', 'a'], ['73', 'a'], ['62', 'a'], ['83', 'b']], z: ['1', '83', '59', '60', '61', '62', '63', '64', '65', '66', '67', '68', '69', '70', '71', '73', '74', '75', '76', '77', '78'] },
  { id: 'pana', n: 'Monte Pana', d: 'Con Saslong e Ciampinoi', top: ['23', 'a'], l: [['15', 'a'], ['23', 'a'], ['24', 'a'], ['28', 'a'], ['27', 'a']], z: ['15', '23', '24', '26', '27', '28', '16', '11', '29', '17', '18', '19', '21', '22', '31', '33', '38', '44', '45', '47', '51', '52'] },
  { id: 'ciampi', n: 'Ciampinoi e Saslong', d: 'Selva e S. Cristina', top: ['29', 'b'], l: [['29', 'a'], ['17', 'a'], ['31', 'a'], ['38', 'a'], ['33', 'a']], z: ['29', '17', '18', '19', '21', '22', '31', '33', '38', '44', '45', '47', '51', '52'] },
  { id: 'dante', n: 'Dantercepies', d: 'Con Passo Gardena e Ciampinoi', top: ['30', 'b'], l: [['30', 'a'], ['37', 'a'], ['41', 'a'], ['42', 'a']], z: ['30', '37', '32', '34', '35', '36', '25', '40', '41', '42', '43', '29', '17', '18', '19', '21', '22', '31', '33', '38', '44', '45', '47', '51', '52'] },
  { id: 'sella', n: 'Passo Sella', d: 'Con Plan de Gralba', top: ['55', 'a'], l: [['45', 'a'], ['47', 'a'], ['44', 'a'], ['55', 'a']], z: ['44', '45', '46', '47', '48', '49', '50', '51', '52', '53', '55', '151', '152', '153', '154', '156', '21', '22'] }
];
/* rifugi per l'aperitivo sul tragitto q: quelli che si incontrano verso l'ora voluta, meglio se con musica o noti per l'apres-ski */
function onRoute(net, o, q, music) {
  const d = describe(net, q), T = (o.apeT || 900) * 60, best = new Map(), huts = net.poi.filter(h => h[0] === 'hut' && !(o.eat && o.eat[1] === h[1])), m2 = s => { const [a, b] = s.split(':').map(Number); return (a * 60 + b) * 60; };
  const lun = d.steps.filter(s => s.kind === 'pranzo').map(s => s.name);
  for (const s of d.steps) { if (s.k !== 'p' && s.k !== 'u') continue; let x = 0; const tot = s.arcs.reduce((t, a) => t + a.t, 0) || 1;
    for (const a of s.arcs) { x += a.t; const t = s.t + s.dur * x / tot, p = net.pos[a.to]; if (t < T - 5400 || t > T + 3600) continue;
      for (const h of huts) { if (lun.includes(h[1])) continue; const r = hyp(h[2] - p[0], h[3] - p[1]); if (r > 260 || Math.abs(h[4] - p[2]) > 60) continue;
        const mu = music.find(m => m[0] === h[1] && m2(m[2]) <= t + 1800 && m2(m[3]) >= t + 1200), v = (mu ? 3 : 0) + (h[6] ? 2 : 0) - Math.abs(t - T) / 1800 - r / 200, b = best.get(h[1]); if (!b || v > b.v) best.set(h[1], { h, t, v, mu: mu ? 1 : 0 }); } } }
  return [...best.values()].sort((a, b) => b.v - a.v);
}
/* cosa fare a un bivio: quale prendere e quale no */
const forkTx = (v, no = 1) => `${v.side === 'centro' ? 'vai dritto' : v.side ? 'tieni la ' + v.side : 'bivio stretto, segui i cartelli'} per ${v.me} (${NAMES[v.mc]})${no ? '. Non ' + v.no.slice(0, 2).map(a => `${a.n} (${NAMES[a.c]})`).join(' o ') : ''}`;
/* giro tranquillo: se senza piste dure non si gira, ammette solo i passaggi indispensabili, sempre piu facili di Pilat */
/* respiro: il calcolo lascia spazio alla pagina almeno ogni 40 ms, cosi il telefono non resta mai fermo */
let yT = 0; const yl = async () => { const t = Date.now(); if (t - yT < 40) return; await new Promise(r => setTimeout(r)); yT = Date.now(); };
async function ease(net, o) { if (o.soft && (o.must || []).length && !o.nomust && !o.chk) { const q = await ease(net, { ...o, nomust: 1 }); if (q) return q;
    // non entrano tutte insieme: tiene quelle che entrano, a partire dall'ultima scelta, invece di perderle tutte
    let M = [], k = null, i = 0; const L = o.must.slice(-6).reverse(); if (o.must.length > 1) for (const id of L) { if (o.on) o.on(i++ / L.length); const r = await ease(net, { ...o, must: [...M, id], nomust: 1, try: k }); if (r) { M.push(id); k = r; } } if (k) { k.keep = M; return k; } return ease(net, { ...o, must: [], nomust: 1 }); } const run = async okp => { await yl(); const q = await day(net, { ...o, okp, ms: 90, quick: 1, eat: null, ape: null }, () => 0); return !q.fail && !((o.must || []).length && (q.missing.length || q.tooLate)) && q.arcs.reduce((t, a) => t + (a.k === 'p' ? a.e.L : 0), 0) > 9000 ? q : null; };
  if (!o.soft && !o.chk || await run([])) return []; if (o.chk) return null; if (o.try && o.try.length && await run(o.try)) return o.try.slice(); const T = new Map(); for (const e of net.edges) if (e.k === 'p' && e.tough && e.sc < (net.lim || 1.2) && (e.c <= o.color) && !(o.avoid || []).includes(e.id)) T.set(e.gk, e.sc);
  const A = sssp(build(net, { ...o, soft: false }), o.start), C = [...T].filter(([k]) => net.edges.some(e => e.gk === k && A.d[e.a] < Infinity)).sort((a, b) => a[1]-b[1]).map(q => q[0]); if (!C.length) return null; let q = await run(C); if (!q) return null;
  // il gruppo piu facile che basta, poi solo quelle davvero usate
  let a = 1, b = C.length; while (a < b) { const m = a + b >> 1, t = await run(C.slice(0, m)); if (t) { b = m; q = t; } else a = m + 1; }
  let ok = C.slice(0, b); const us = ok.filter(k => q.arcs.some(v => v.k === 'p' && v.e.gk === k)); if (us.length < ok.length && await run(us)) ok = us; if (ok.length > 1) for (const k of ok.slice().reverse()) { const r = ok.filter(v => v !== k); if (await run(r)) ok = r; } return ok; }
/* piste rosse solo per chi scia meglio: lascia il giro in un punto, fa una pista che nel giro non c'e e ritrova l'altra persona piu avanti, in orario */
function solo(net, o, D, n = 4) {
  const q = Object.assign({}, o, { soft: false, color: 1, cap: 999, pref: false, relax: false, must: [], okp: [], _c: null }), out = build(net, q), rev = out.map(() => []); for (const l of out) for (const a of l) rev[a.to].push(Object.assign({}, a, { from: a.to, to: a.from, o: a }));
  const ids = new Set(D.steps.flatMap(s => s.k === 'p' ? s.arcs.map(a => a.e.id) : [])), pos = []; let nd = null;
  D.steps.forEach((s, i) => { const f = s.arcs && s.arcs[0]; if (f) nd = f.from; if (nd != null && !s.car) pos.push({ n: nd, t: s.t, i }); if (s.arcs && s.arcs.length) nd = s.arcs[s.arcs.length-1].to; });
  const by = new Map(); for (const l of out) for (const a of l) if (a.k === 'p' && a.e.id && !ids.has(a.e.id)) by.has(a.e.id) ? by.get(a.e.id).push(a) : by.set(a.e.id, [a]);
  const X = []; for (const [id, A] of by) { let b = null; for (const s of A) { const ch = [s]; let g = 1; while (g) { g = 0; const nx = A.filter(v => v.from === ch[ch.length-1].to && !ch.includes(v)).sort((x, y) => y.e.L-x.e.L)[0]; if (nx) { ch.push(nx); g = 1; } } const L = ch.reduce((t, v) => t+v.e.L, 0); if (!b || L > b.L) b = { L, ch }; } if (b.L >= 400 && b.ch.reduce((t, v) => t+(v.e.c === 1 ? v.e.L : 0), 0) > b.L*.4) X.push({ id, L: b.L, ch: b.ch, a: b.ch[0].from, b: b.ch[b.ch.length-1].to, t: b.ch.reduce((t, v) => t+v.t, 0), tough: b.ch.some(v => v.e.tough) }); }
  const mF = new Map(), mB = new Map(), F = k => mF.get(k) || (mF.set(k, sssp(out, k)), mF.get(k)), B = k => mB.get(k) || (mB.set(k, sssp(rev, k)), mB.get(k)), C = [];
  for (let i = 0; i < pos.length; i++) for (let j = i+1; j < pos.length; j++) { const p = pos[i], e = pos[j], dt = e.t-p.t; if (dt < 300) continue; if (dt > 5100 || D.steps[e.i-1].kind === 'pranzo') break; const f = F(p.n), b = B(e.n), seg = D.steps.slice(p.i, e.i), rest = seg.some(s => s.k === 'r'), stay = p.n === e.n && D.steps.slice(p.i, e.i).every(s => s.k === 'r');
    for (const x of X) { const t = f.tm[x.a]+x.t+b.tm[x.b], sl = dt-t; if (!(sl >= 300) || sl > 1800 && !stay) continue; C.push({ x, p, e, sl, stay, v: x.L*(x.tough ? 1.3 : 1) - dt*.35 - sl*.5 + (stay ? 1500 : rest ? 300 : 0) }); } }
  C.sort((a, b) => b.v-a.v); const R = [], tries = new Map();
  for (const c of C) { if (R.length >= n) break; if (c.v < 0) break; if (R.some(r => r.id === c.x.id || c.p.t < r.t1 && c.e.t > r.t0)) continue; const k = c.x.id; if ((tries.get(k) || 0) > 40) continue; tries.set(k, (tries.get(k) || 0)+1);
    const f = F(c.p.n), b = B(c.e.n), A = []; for (let v = c.x.a; v !== c.p.n;) { const a = f.pv[v]; A.push(a); v = a.from; } A.reverse(); A.push(...c.x.ch); for (let v = c.x.b; v !== c.e.n;) { const a = b.pv[v].o; A.push(a); v = a.to; }
    let t = c.p.t, ok = 1, wk = 0; for (const a of A) { if (a.l) { if (t < a.l.h[0]*60) t = a.l.h[0]*60; if (t+a.w > (a.l.h[1]-20)*60) ok = 0; } if (a.k === 'w') wk += a.e ? a.e.L : 0; t += a.t; } if (!ok || wk > 450 || t > c.e.t-300) continue;
    R.push({ id: c.x.id, L: c.x.L, max: Math.max(...c.x.ch.map(v => v.e.max)), tough: c.x.tough, arcs: A, t0: c.p.t, t1: c.e.t, slack: c.e.t-t, a: c.p.n, b: c.e.n, i: c.p.i, j: c.e.i, stay: c.stay, o: Object.assign({}, q, { t0: c.p.t/60, t1: c.e.t/60+30, start: c.p.n, end: c.e.n, first: null, lunch: 0, eat: null, ape: null }) }); }
  return R.sort((a, b) => a.t0-b.t0); }
/* cima di ogni pista (punto piu alto) e cella di 1 km della previsione del vento in cui cade */
function tops(net) { if (net._tp) return net._tp; const top = {}, C = [], M = new Map(), D = 180 / Math.PI; for (const e of net.edges) if (e.k === 'p' && e.id) for (const p of e.p) if (!top[e.id] || p[2] > top[e.id].p[2]) top[e.id] = { p };
  for (const id in top) { const [x, y] = top[id].p, lo = net.lon0 + x / net.K * D, la = Math.atan(Math.sinh(y / net.K + Math.asinh(Math.tan(net.lat0 / D)))) * D, k = Math.round((la - 43.002) / .009) + ',' + Math.round((lo - 5.0317) / .0135); if (!M.has(k)) { M.set(k, C.length); C.push([+la.toFixed(4), +lo.toFixed(4)]); } top[id].c = M.get(k); }
  return net._tp = { top, C }; }
root.Ski = { tops, edit, solo, ease, forkTx, ZONES, onRoute, prep, plan, day, descents, hutNode, describe, build, sssp, apts };
})(typeof window !== 'undefined' ? window : globalThis);
