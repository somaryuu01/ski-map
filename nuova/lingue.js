/* Lingue. Il programma scrive in italiano; qui ogni scritta diventa la lingua del telefono subito prima di apparire.
   lingue/xx.json: [["Fra {}: {}","In {}: {}"], ...]. I {} sono nomi, numeri o altre scritte, tradotte a loro volta. In italiano non si attiva niente. */
(function () {
const L = { it: 'Italiano', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', pt: 'Português', nl: 'Nederlands', sv: 'Svenska', pl: 'Polski', cs: 'Čeština', ro: 'Română', ru: 'Русский', zh: '中文', ja: '日本語' };
const LOC = { it: 'it-IT', en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', pt: 'pt-PT', nl: 'nl-NL', sv: 'sv-SE', pl: 'pl-PL', cs: 'cs-CZ', ro: 'ro-RO', ru: 'ru-RU', zh: 'zh-CN', ja: 'ja-JP' };
const pick = () => { let s = ''; try { s = localStorage.getItem('ski-map-lingua') || ''; } catch {} if (L[s]) return s; for (const q of navigator.languages || [navigator.language || 'it']) { const k = q.slice(0, 2).toLowerCase(); if (L[k]) return k; } return 'en'; };
const id = pick(), loc = LOC[id], H = /\{m?\}/, lett = s => s.replace(/\{m?\}/g, '').replace(/[^\p{L}]/gu, '').length; let D = null, P = [], names = new Set(), C = new Map(), miss = new Set();
const cap = s => s && s[0].toUpperCase()+s.slice(1), low = s => s && s[0].toLowerCase()+s.slice(1);
function put(A) { D = new Map(); P = []; for (const [k, v] of A) { if (!v) continue; if (!H.test(k)) { D.set(k, v); continue; } const q = k.split(H), g = k.match(/\{m?\}/g); P.push({ d: /\. /.test(k), n: lett(k), h: q.reduce((a, s) => s.trim().length > a.length ? s.trim() : a, ''), r: new RegExp('^' + q.map((s, i) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s') + (i < g.length ? g[i] === '{m}' ? '([\\d.,\\s]+k?m)' : '(.*?)' : '')).join('') + '$', 's'), v }); } P.sort((a, b) => b.n-a.n); C.clear(); }
const one = k => D.get(k) ?? (D.has(low(k)) ? cap(D.get(low(k))) : D.has(cap(k)) ? low(D.get(cap(k))) : null);
const plain = k => names.has(k) || !/\p{L}{2}/u.test(k.replace(/\b(km|km\/h|mm|min|GPS|Tel|CAVA|WC)\b/g, ''));
function core(k, dep) {
  if (plain(k)) return k; const x = one(k); if (x !== null) return x; const kc = cap(k), Z = k.split(/(?<!\b(?:n|S|P|Rist))\. (?=[\p{Lu}È«\d])/u);
  for (const p of P) { if (!p.n || Z.length > 1 && !p.d || !k.includes(p.h) && !kc.includes(p.h)) continue; const c = p.r.test(k), m = p.r.exec(c ? k : kc); if (!m) continue; const a = m.slice(1); let i = 0; const v = p.v.replace(/\{(\d?)m?\}/g, (_, n) => T(a[n ? +n-1 : i++] ?? '', dep+1)); return c ? v : low(v); }
  if (Z.length > 1) return Z.map(z => T(z, dep+1)).join('. ');
  for (const s of [': ', '; ', ', ', ' e ', ' o ', ' (']) if (k.includes(s)) { const q = k.split(s), r = q.map(z => T(z, dep+1)); const j = s === ' e ' || s === ' o ' ? ` ${D.get(s.trim()) || s.trim()} ` : s; return r.join(j); }
  if (dep < 9) miss.add(k); return k;
}
/* traduce una scritta, lasciando com'e la punteggiatura ai bordi */
function T(s, dep = 0) { if (!D || !s) return s; if (names.has(s.trim())) return s; if (C.has(s)) return C.get(s); const m = /^([\s.,;:(✓✕]*)([\s\S]*?)([\s.,;:)*…×]*)$/.exec(s); let v = s; if (m[2]) { const e = m[3].trim()[0], full = e === '…' && one(m[2]+'…'); v = full ? m[1]+full : m[1]+core(m[2].replace(/\s+/g, ' '), dep)+m[3]; } if (C.size > 4000) C.clear(); C.set(s, v); return v; }
const done = new WeakMap(), AT = ['aria-label', 'placeholder', 'title', 'alt', 'label'], SK = /^(SCRIPT|STYLE|CANVAS|TEXTAREA)$/;
function text(n) { const t = n.data; if (done.get(n) === t || !n.parentElement || SK.test(n.parentElement.tagName) || n.parentElement.closest('[translate=no]')) return; const v = T(t); done.set(n, v); if (v !== t) n.data = v; }
function attr(e, a) { const t = e.getAttribute(a); if (!t) return; let m = done.get(e); if (!m) done.set(e, m = {}); if (m[a] === t) return; m[a] = T(t); if (m[a] !== t) e.setAttribute(a, m[a]); }
function walk(n) { if (n.nodeType === 3) return text(n); if (n.nodeType !== 1 || SK.test(n.tagName)) return; for (const a of AT) if (n.hasAttribute(a)) attr(n, a); for (let c = n.firstChild; c; c = c.nextSibling) walk(c); }
function start() { document.documentElement.lang = loc; walk(document.body); new MutationObserver(R => { for (const r of R) r.type === 'childList' ? r.addedNodes.forEach(walk) : r.type === 'attributes' ? attr(r.target, r.attributeName) : text(r.target); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: AT }); }
const ready = id === 'it' ? Promise.resolve() : fetch(`lingue/${id}.json`).then(r => { if (!r.ok) throw r.status; return r.json(); }).then(A => { put(A); start(); }).catch(() => {});
const sel = document.getElementById('ling'); if (sel) { sel.innerHTML = Object.entries(L).map(([k, n]) => `<option value="${k}"${k === id ? ' selected' : ''}>${n}</option>`).join(''); sel.addEventListener('change', () => { try { localStorage.setItem('ski-map-lingua', sel.value); } catch {} location.reload(); }); }
window.Lingua = { id, get loc() { return D || id === 'it' ? loc : 'it-IT'; }, want: loc, T, ready, put, start, names(A) { for (const n of A) if (n) names.add(String(n).trim()); C.clear(); }, miss };
})();
