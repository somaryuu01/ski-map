/* Allenatore: conta le curve con i sensori del telefono in tasca e a fine discesa dice com'e andata.
   Usa solo la variazione di direzione tra due letture, quindi non importa come e messo il telefono. */
(function () {
const D = Math.PI/180;
const mat = (a, b, g) => { a *= D; b *= D; g *= D; const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g); return [ca*cg-sa*sb*sg, -sa*cb, ca*sg+sa*sb*cg, sa*cg+ca*sb*sg, ca*cb, sa*sg-ca*sb*cg, -cb*sg, sb, cb*cg]; };
/* quanto si e girato attorno alla verticale, in gradi: + a sinistra, - a destra */
const dyaw = (A, B) => { const e = (i, j) => B[i*3]*A[j*3] + B[i*3+1]*A[j*3+1] + B[i*3+2]*A[j*3+2]; return Math.atan2(e(1, 0)-e(0, 1), e(0, 0)+e(1, 1))/D; };
function make() {
  let P = null, tp = 0, w = 0, s = 0, t0 = 0, sum = 0, T = [];
  const end = t => { const d = (t-t0)/1000; if (s && Math.abs(sum) >= 25 && d >= .4 && d <= 7) T.push({ s, d, a: Math.abs(sum) }); };
  return {
    add(t, a, b, g) { const M = mat(a, b, g); if (!P || t-tp > 500) { if (P) { end(tp); s = 0; } P = M; tp = t; w = 0; return; } const dt = (t-tp)/1000; if (dt < .012) return; const r = dyaw(P, M); P = M; tp = t; if (Math.abs(r/dt) > 500) return; w += (r/dt-w)*Math.min(1, dt/.18);
      const n = w > 9 ? 1 : w < -9 ? -1 : 0; if (n && n !== s) { end(t); s = n; t0 = t; sum = 0; } if (s) sum += r; },
    stop() { end(tp); s = 0; P = null; },
    get T() { return T; }
  };
}
/* da una lista di curve ai tre fatti che servono: quante, che ritmo, quale lato e piu corto */
function judge(T) {
  const n = T.length; if (n < 8) return n ? { n } : null; const m = T.reduce((a, q) => a+q.d, 0)/n, cv = Math.sqrt(T.reduce((a, q) => a+(q.d-m)**2, 0)/n)/m;
  const L = T.filter(q => q.s > 0), R = T.filter(q => q.s < 0), av = A => A.reduce((a, q) => a+q.a, 0)/(A.length || 1), k = L.length > 3 && R.length > 3 ? (av(L)-av(R))/Math.max(av(L), av(R)) : 0;
  return { n, m, r: cv < .25 ? 2 : cv < .4 ? 1 : 0, lato: k > .25 ? 'destra' : k < -.25 ? 'sinistra' : '' };
}
const say = q => !q ? '' : q.m === undefined ? `${q.n} curve: troppo poche per un consiglio.` : `${q.n} curve. ${['Ritmo irregolare: conta fino a due in ogni curva.', 'Ritmo abbastanza regolare.', 'Ritmo regolare, molto bene.'][q.r]}${q.lato ? ` A ${q.lato} giri di meno: aspetta un attimo in più prima di cambiare.` : q.r ? ' Destra e sinistra sono uguali.' : ''}`;
window.Coach = { make, judge, say };
})();
