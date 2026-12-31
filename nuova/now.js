/* Adesso: posti liberi nei parcheggi, vento e meteo. Prima dal vivo, altrimenti l'ultima lettura salvata in now.json.
   Fonti: Open Data Hub Alto Adige (Val Gardena, skidata, Meteo Provincia di Bolzano), MET Norway per il cielo ora per ora. */
(function (root) {
const PB = 'https://mobility.api.opendatahub.com/v2/flat/ParkingStation/free/latest?limit=-1&where=sactive.eq.true,sorigin.in.(GARDENA,skidata_dynamicdata)&select=sname,scode,mvalue,mvalidtime';
const WB = 'https://tourism.api.opendatahub.com/v1/Weather', MB = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
/* parcheggio dell'app -> codici ufficiali. Passo Gardena manca apposta: il suo contatore segna sempre pieno */
const G = 'GARDENA:', PM = { msg: 'alpe di siusi', setil: 'setil', sec: 'seceda', cav: 'centrum', mps: 'monte_pana_lift', ima: 'iman-auto', mac: 'maciaconi', cri: 'cristauta', col: 'colraiser-seceda', mp1: 'monte_pana', dan: 'dantercepies', val: 'vallunga', gra: 'plan_de_gralba', sel: 'passo_sella' };
const ZW = { seceda: [46.5986, 11.7243], siusi: [46.5534, 11.6637], pana: [46.539, 11.7266], ciampi: [46.5386, 11.7534], dante: [46.5537, 11.7998], sella: [46.5057, 11.7439] };
const ST = { '61720WS': 'Cima Pisciadù', '74200MS': 'Zallinger, Alpe di Siusi', '73500MS': 'Selva' };
const num = v => v == null || v === '' || v === '--' || isNaN(+v) ? null : +v;
const J = async (f, u) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await f(u, { signal: c.signal }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
const parks = async f => { const d = (await J(f, PB)).data, o = {}, ts = s => Date.parse(s.replace(' ', 'T').replace('+0000', 'Z')), sum = L => L.length ? [L.reduce((a, s) => a + Math.max(0, s.mvalue), 0), Math.min(...L.map(s => ts(s.mvalidtime)))] : null;
  for (const k in PM) { const v = sum(d.filter(s => s.scode === G + PM[k])); if (v) o[k] = v; }
  const si = sum(d.filter(s => /Alpe di Siusi \(P/.test(s.sname))), cb = sum(d.filter(s => /Costabella/.test(s.sname))); if (si) o.sif = o.sig = si; if (cb) o.cen = cb; return o; };
const stns = async f => { const d = await J(f, WB + '/Realtime?language=it'), L = Array.isArray(d) ? d : d.Items; return Object.keys(ST).map(c => { const s = L.find(q => q.code === c); return s && { c, n: ST[c], alt: s.altitude, at: s.lastUpdated, t: num(s.t), v: num(s.ff), g: num(s.wMax), d: s.dd === '--' ? '' : s.dd, hs: num(s.hs) }; }).filter(Boolean); };
const bull = async f => { const q = await J(f, WB + '?language=it'), d = Array.isArray(q) ? q[0] : q, day = s => s.slice(0, 10); return { at: d.Date, evo: d.EvolutionTitle || '', evoT: d.Evolution || '', mt: (d.Mountain || []).map(m => ({ d: day(m.Date), ti: m.Title, tx: m.WeatherDesc, w: m.WindDesc, t2: num(m.Temp2000), t3: num(m.Temp3000) })), fc: (d.Forecast || []).map(m => ({ d: day(m.Date), ti: m.WeatherDesc })) }; };
/* bollettino nella lingua di chi legge: la fonte scrive in italiano, tedesco e inglese. Il vento resta anche in italiano perche serve ai controlli */
const LG = root.Lingua ? root.Lingua.id : 'it', muto = b => LG === 'it' || !b || b.lg ? b : { ...b, evo: '', evoT: '', mt: b.mt.map(m => ({ ...m, ti: '', tx: '', wv: ' ' })), fc: b.fc.map(m => ({ ...m, ti: '' })) };
const bullL = async f => { const b = await bull(f); if (LG === 'it') return b; try { const q = await J(f, WB + '?language=' + (LG === 'de' ? 'de' : 'en')), d = Array.isArray(q) ? q[0] : q; b.lg = 1; b.evo = d.EvolutionTitle || ''; b.evoT = d.Evolution || ''; b.mt.forEach((m, i) => { const x = d.Mountain[i]; m.ti = x.Title; m.tx = x.WeatherDesc; m.wv = x.WindDesc; }); b.fc.forEach((m, i) => { m.ti = d.Forecast[i].WeatherDesc; }); return b; } catch { delete b.lg; return muto(b); } };
/* impianti e piste in servizio: codici ufficiali Dolomiti Superski dal portale aperto, abbinati in ids.json */
const OB = t => `https://tourism.api.opendatahub.com/v1/ODHActivityPoi?pagesize=500&source=dss&latitude=46.55&longitude=11.72&radius=13000&fields=Id,IsOpen&tagfilter=${t}`;
const state = async f => { const g = async t => { const I = (await J(f, OB(t))).Items; if (!I || I.length < 50) throw Error('stato incompleto'); const o = { ok: [], no: [] }; for (const i of I) o[i.IsOpen ? 'ok' : 'no'].push(i.Id.split(':').pop()); return o; }; const [l, p] = await Promise.all([g('lifts'), g('slopes')]); return { at: Date.now(), l, p }; };
const RO = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const sky = async (f, z) => { const [a, b] = ZW[z], d = await J(f, `${MB}?lat=${a.toFixed(3)}&lon=${b.toFixed(3)}`), H = []; for (const s of d.properties.timeseries) { const n = s.data.next_1_hours; if (!n) continue; const [dd, h] = RO.format(new Date(s.time)).split(' '); if (+h >= 8 && +h <= 17) H.push([dd, +h, n.summary.symbol_code.replace(/_.*/, ''), n.details.precipitation_amount || 0]); } return { at: Date.parse(d.properties.meta.updated_at), H }; };
/* raffiche previste ora per ora in cima alle piste, modello a 1 km di GeoSphere Austria (CC BY 4.0). C: [lat, lon] da Ski.tops. Il valore delle 15 e la raffica piu forte tra le 14 e le 15 */
const GA = 'https://dataset.api.hub.geosphere.at/v1/timeseries/forecast/nwp-v2-1h-1km?parameters=10fg&output_format=geojson';
const gale = async (f, C) => { const d = await J(f, GA + C.map(c => `&lat_lon=${c[0]},${c[1]}`).join('')), F = d.features; if (!F || F.length !== C.length || F.some((q, i) => Math.abs(q.geometry.coordinates[1] - C[i][0]) > .02 || Math.abs(q.geometry.coordinates[0] - C[i][1]) > .02)) throw Error('vento incompleto');
  return { at: Date.parse(d.reference_time), rd: Date.now(), n: C.length, T: d.timestamps.map(t => Date.parse(t)), g: F.map(q => q.properties.parameters['10fg'].data.map(v => v === null ? null : Math.round(v * 3.6))) }; };
const SK = c => { const w = /snow/.test(c) ? 'Neve' : /sleet/.test(c) ? 'Neve e pioggia' : /rain/.test(c) ? 'Pioggia' : ''; return w ? w + (/^light/.test(c) ? ' debole' : /^heavy/.test(c) ? ' forte' : '') + (/thunder/.test(c) ? ' con temporali' : '') : { clearsky: 'Sereno', fair: 'Quasi sereno', partlycloudy: 'Nuvole e sole', cloudy: 'Coperto', fog: 'Nebbia' }[c] || 'Variabile'; };
const Now = { D: { pk: {}, sky: {} }, live: false, on: null, C: null, SK, ZW,
  /* tutto in un colpo, per now.json */
  async snap(f, C) { const [pk, st, bu, op, wi] = await Promise.all([parks(f), stns(f), bull(f), state(f), gale(f, C)]), s = {}; for (const z in ZW) s[z] = await sky(f, z); return { at: Date.now(), pk, st, bu, op, wi, sky: s }; },
  async start(zone) { const f = root.fetch.bind(root); J(f, 'ids.json').then(v => { Now.ids = v; Now.on && Now.on(); }).catch(() => {}); try { const s = await J(f, 'now.json'); s.bu = muto(s.bu); if (!Now.live) Now.D = s; Now.on && Now.on(); } catch {} Now.poll(zone); },
  async poll(zone) { const f = root.fetch.bind(root), z = zone(), put = (k, p) => p.then(v => { Now.D = { ...Now.D, [k]: v }; Now.live = true; return 1; }).catch(() => 0), old = Now.D.sky && Now.D.sky[z], L = [put('pk', parks(f))];
    if (!Now.tW || Date.now() - Now.tW > 6e5) L.push(put('st', stns(f)).then(v => { if (v) Now.tW = Date.now(); return v; }), put('bu', bullL(f)), put('op', state(f))); if (Now.C && Date.now() - (Now.tG || 0) > 18e5) { Now.tG = Date.now(); put('wi', gale(f, Now.C)).then(v => { if (v) Now.on && Now.on(); else Now.tG = 0; }); } if (!old || Date.now() - old.at > 72e5) L.push(sky(f, z).then(v => { Now.D = { ...Now.D, sky: { ...Now.D.sky, [z]: v } }; return 1; }).catch(() => 0));
    if ((await Promise.all(L)).some(Boolean) && Now.on) Now.on(); },
  /* posti liberi: [liberi, minuti fa, ora della lettura] */
  free(id) { const v = Now.D.pk && Now.D.pk[id]; return v ? { n: v[0], min: (Date.now() - v[1]) / 60000, at: v[1] } : null; },
  /* raffiche in una cella: [ora di inizio, km/h] per il giorno chiesto, dalle 8 alle 17. null se manca o e troppo vecchia */
  gust(c, day) { const w = Now.D.wi; if (!w || !Now.C || w.n !== Now.C.length || Date.now() - w.at > 1296e5) return null; const o = []; w.T.forEach((t, i) => { const [d, h] = RO.format(new Date(t - 36e5)).split(' '), v = w.g[c][i]; if (d === day && +h >= 8 && +h <= 16 && v !== null) o.push([+h, v]); }); return o.length ? o : null; },
  /* stato di un impianto (indice) o di una pista (nome): true aperto, false chiuso, null non verificabile */
  open(k, id) { const o = Now.D.op, c = Now.ids && Now.ids[k][id]; return !o || !c ? null : o[k].no.includes(c) ? false : o[k].ok.includes(c) ? true : null; },
  opAge() { return Now.D.op ? (Date.now() - Now.D.op.at) / 36e5 : 1e9; },
  full(id) { const v = Now.free(id); return !!v && v.n === 0 && v.min < 30; }
};
root.Now = Now; if (typeof module !== 'undefined') module.exports = Now;
})(typeof window !== 'undefined' ? window : globalThis);
