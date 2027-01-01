{
const M = Music, $ = i => document.getElementById(i), VF = window.Vex && Vex.Flow;
const KN = {'-7':'Cb','-6':'Gb','-5':'Db','-4':'Ab','-3':'Eb','-2':'Bb','-1':'F',0:'C',1:'G',2:'D',3:'A',4:'E',5:'B',6:'F#',7:'C#'};
const TIMES = ['4/4','3/4','2/4','2/2','6/8','9/8','12/8','3/2','6/4','4/2','3/8'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const web = !window.claude && !/claude/.test(location.hostname);   // true on the public site, false inside Claude
const clone = o => JSON.parse(JSON.stringify(o));
const blank = () => ({v: 2, id: uid(), title: 'Untitled', by: '', key: {f: 0, minor: false}, time: [4, 4], tempo: 100, len: 8, staves: [[], []], chords: [], dyn: [], words: []});

function sample() {
  const S = {...blank(), title: 'Ode to Joy', by: 'Ludwig van Beethoven', tempo: 108};
  const tune = 'E E F G|G F E D|C C D E|E. D, D-|E E F G|G F E D|C C D E|D. C, C-'; let t = 0;
  for (const w of tune.split(/[ |]/)) { const d = {'.': 36, ',': 12, '-': 48}[w[1]] || 24; S.staves[0].push({t, d, p: [M.inKey(28 + M.STEP.indexOf(w[0]), 0)]}); t += d; }
  for (const x of M.progression('C | G | C | C G | C | G | Am F | G C', S.key, S.time, 0).out) fillOne(S, x, 'block');
  S.dyn = [{t: 0, v: 'mf'}, {t: 576, v: 'f'}];
  return S;
}
function fillOne(S, {c, t, d}, how) {
  M.carve(S, 1, t, t + d);
  for (const n of M.pattern(c, how, t, d, S.time, +ui.inv)) M.put(S, 1, n);
  S.chords = S.chords.filter(x => x.t < t || x.t >= t + d); S.chords.push({t, text: c.text}); S.chords.sort((a, b) => a.t - b.t);
}

// ---------- state ----------
let S, sel = {st: 0, a: 0, b: 0, both: false}, ui = {d: 24, dot: false, trip: false, inv: '0', stack: false, tab: 'notes', zoom: innerWidth < 600 ? '.65' : '.85', pat: 'block', clen: 'bar', roman: false, metro: false, loop: false};
let undo = [], redo = [], clip = null, geo = null, octv = 4;
const valid = o => o && Array.isArray(o.staves) && o.staves.length === 2 && Array.isArray(o.chords) && TIMES.includes((o.time || []).join('/')) && o.key && Math.abs(o.key.f) <= 7 && Number.isInteger(o.key.f) && o.tempo > 0 && o.tempo <= 300 && o.len > 0 && o.len <= 2000 && o.staves.flat().length < 2e4 && o.chords.length < 5e3 &&
  o.staves.every(s => s.every((n, i) => !i || n.t >= s[i - 1].t + s[i - 1].d)) &&
  (!M.hasTrip(o) || M.beatOf(o.time) !== 36) && o.dyn.every(x => Number.isInteger(x.t) && x.t >= 0 && x.t < 3e5 && x.v in M.DYN) && o.dyn.length < 2e3 &&
  o.words.length <= 12 && o.words.every(v => Array.isArray(v) && v.length < 3e3 && v.every(x => Number.isInteger(x[0]) && x[0] >= 0 && x[0] < 3e5 && typeof x[1] === 'string' && x[1].length < 60)) &&
  o.staves.flat().every(n => Number.isInteger(n.t) && n.t >= 0 && n.t < 3e5 && Number.isInteger(n.d) && n.d > 0 && n.d < 3e4 && Array.isArray(n.p) && n.p.length && n.p.every(([m, f]) => m > 20 && m < 109 && Number.isInteger(f) && Math.abs(M.alter(f)) < 3 && M.mod(f * 7 - m, 12) === 0)) &&
  o.chords.every(c => Number.isInteger(c.t) && c.t >= 0 && c.t < 3e5 && typeof c.text === 'string');
// Brings a stored score up to date (version 1 had a third of the ticks) and checks it. Null when unusable.
const fix = o => {
  try {
    o = {...blank(), v: 0, ...clone(o)}; o.title = String(o.title || 'Untitled'); o.by = String(o.by || ''); o.id = String(o.id).replace(/[^\w-]/g, '') || uid();
    if (!Array.isArray(o.dyn)) o.dyn = []; if (!Array.isArray(o.words)) o.words = [];
    o.h = o.h && Number.isInteger(o.h.n) && /^(book|alt|page)$/.test(o.h.v) ? {n: o.h.n, v: o.h.v} : undefined; o.chk = Array.isArray(o.chk) ? o.chk.filter(Number.isInteger).slice(0, 999) : undefined;
    if (o.v !== 2) { o.v = 2; for (const n of o.staves.flat()) { n.t *= 3; n.d *= 3; } for (const c of o.chords) c.t *= 3; }
    return valid(o) ? o : null;
  } catch { return null; }
};
const store = () => { try { localStorage.setItem('score-draft', JSON.stringify({S, ui})); } catch {} };
const edit = fn => { const was = JSON.stringify(S); if (fn() === false) { S = JSON.parse(was); return false; }
  M.tidy(S); if (M.hasTrip(S) && M.beatOf(S.time) === 36) { S = JSON.parse(was); draw(); say('Triplets need a simple time such as 4/4 or 3/4.'); return false; }
  if (S.chk) { const o = JSON.parse(was), B = bar(), at = (x, i) => JSON.stringify(x.staves.map(s => s.filter(n => n.t < (i + 1) * B && n.t + n.d > i * B))); if (o.len === S.len) S.chk = S.chk.filter(i => at(o, i) === at(S, i)); }   // a corrected bar loses its mark
  if (JSON.stringify(S) !== was) { undo.push(was); if (undo.length > 200) undo.shift(); redo = []; } S.len = M.bars(S); store(); draw(); return true; };
let mt; const say = s => { $('msg').textContent = s; $('msg').hidden = false; clearTimeout(mt); mt = setTimeout(() => $('msg').hidden = true, 3200); };
const bar = () => M.barOf(S.time), end = () => S.len * bar();
const dur = () => ui.trip && ui.d < 96 && M.beatOf(S.time) !== 36 ? ui.d * 2 / 3 : ui.dot ? ui.d * 1.5 : ui.d;

// ---------- engraving ----------
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, at, par, txt) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; par.append(e); return e; };
function engrave(host, W, pageH) {
  const N = S.len, B = bar(), keyName = KN[S.key.f], ts = S.time.join('/'), kw = Math.abs(S.key.f) * 11;
  const ms = [];
  for (let i = 0; i < N; i++) {
    const m = {i, st: []};
    for (const st of [0, 1]) {
      const clef = st ? 'bass' : 'treble', seen = {}, items = M.segs(S, st, i).map(g => {
        const whole = !g.n && g.d === B, [d, dot] = whole ? ['w', 0] : (g.tup ? M.TDUR : M.DUR)[g.d];
        const ps = g.n ? [...g.n.p].sort((x, y) => M.line(x) - M.line(y) || x[0] - y[0]) : [];
        const v = new VF.StaveNote({clef, duration: d + (g.n ? '' : 'r'), dots: dot, auto_stem: true, align_center: whole,
          keys: g.n ? ps.map(p => `${M.name(p[1]).toLowerCase()}/${M.oct(p)}`) : [st ? 'd/3' : 'b/4']});
        ps.forEach((p, k) => {
          const L = M.line(p), a = M.alter(p[1]), now = L in seen ? seen[L] : M.alter(M.inKey(L, S.key.f)[1]);
          if (a !== now && !g.from && !(g.n && M.heldIn(S, st, g.n, p))) { v.addModifier(new VF.Accidental({'-2':'bb','-1':'b',0:'n',1:'#',2:'##'}[a]), k); seen[L] = a; }
        });
        if (dot) VF.Dot.buildAndAttach([v], {all: true});
        return {...g, v, st, whole, ps};
      });
      const tups = [...new Set(items.map(x => x.tup).filter(Boolean))].map(t => new VF.Tuplet(items.filter(x => x.tup === t).map(x => x.v), {num_notes: t.num, notes_occupied: t.of, ratioed: false}));
      const voice = new VF.Voice({num_beats: S.time[0], beat_value: S.time[1]}).setMode(VF.Voice.Mode.SOFT).addTickables(items.map(x => x.v));
      const groups = M.beatOf(S.time) === 36 ? [new VF.Fraction(3, 8)] : [new VF.Fraction(1, 4)];
      const beams = VF.Beam.generateBeams(items.filter(x => !x.whole).map(x => x.v), {groups});
      for (const t of tups) { const ns = t.getNotes(); t.setBracketed(ns.some(n => !n.hasBeam())); const up = ns.filter(n => !n.isRest()); t.setTupletLocation(up.length && up.every(n => n.getStemDirection() < 0) ? -1 : 1); }
      // highest and lowest staff positions used, stems included
      const ends = items.filter(x => x.n).map(x => { const L = x.n.p.map(M.line), stem = x.d < 96 ? x.v.getStemDirection() : 0; return [Math.max(...L) + (stem > 0 ? 7 : 0), Math.min(...L) - (stem < 0 ? 7 : 0)]; });
      m.st.push({items, voice, beams, tups, hi: Math.max(0, ...ends.map(e => e[0])), lo: Math.min(99, ...ends.map(e => e[1]))});
    }
    m.f = new VF.Formatter(); for (const s of m.st) m.f.joinVoices([s.voice]);
    m.vs = m.st.map(s => s.voice);
    m.min = Math.max(70, m.f.preCalculateMinTotalWidth(m.vs) * 1.15 + 22, ...[S.chords.filter(c => Math.floor(c.t / B) === i).length * 58]);
    ms.push(m);
  }
  const verse = S.words[0] || [], wide = w => w.length * 6.2 + 7;
  for (const m of ms) { const ws = verse.filter(w => Math.floor(w[0] / B) === m.i); if (ws.length) m.min = Math.max(m.min, ws.reduce((a, w) => a + wide(w[1]), 0) * 1.12 + 30); }
  const X = 26, R = W - 10, lead = first => 44 + kw + (first ? 26 : 0), sys = [];
  for (const m of ms) { let s = sys[sys.length - 1]; if (!s || s.w + m.min > R - X) sys.push(s = {ms: [], w: lead(!sys.length)}); s.ms.push(m); s.w += m.min; }
  // vertical room from the notes themselves
  let y = 104, page = 0; const tops = [[]];
  for (const s of sys) {
    const t = s.ms.flatMap(m => [m.st[0].hi, m.st[0].lo].filter(x => x && x < 99)), b = s.ms.flatMap(m => [m.st[1].hi, m.st[1].lo].filter(x => x && x < 99));
    s.up = Math.max(34, (Math.max(0, ...t) - 38) * 5 + 28);
    s.dy = S.dyn.some(d => s.ms.some(m => m.i === Math.floor(d.t / B))) ? 16 : 0; s.mid = Math.max(62, 12 + s.dy + Math.max(0, (30 - Math.min(99, ...t)) * 5) + Math.max(0, (Math.max(0, ...b) - 26) * 5));
    s.sung = verse.some(w => s.ms.some(m => m.i === Math.floor(w[0] / B)));
    if (s.sung) { s.ly = 40 + Math.max(19, (30 - Math.min(99, ...t)) * 5 + 18); s.mid = Math.max(s.mid, s.ly - 40 + 14 + Math.max(8, (Math.max(0, ...b) - 26) * 5) + s.dy); }
    const h = s.up + 40 + s.mid + 40 + 40 + Math.max(0, (14 - Math.min(99, ...b)) * 5);
    if (pageH && y + h > pageH - 30 && tops[page].length) { page++; tops.push([]); y = 40; }
    s.page = page; s.y0 = y; s.t = y + s.up; s.b = s.t + 40 + s.mid; y += h; s.y1 = y; tops[page].push(s);
  }
  host.textContent = '';
  const svgs = tops.map((_, p) => {
    const d = document.createElement('div'); host.append(d);
    const r = new VF.Renderer(d, VF.Renderer.Backends.SVG), H = pageH || y + 10; r.resize(W, H);
    const svg = d.querySelector('svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); return {svg, ctx: r.getContext(), back: null};
  });
  for (const p of svgs) { p.back = document.createElementNS(NS, 'g'); p.svg.prepend(p.back); }
  const serif = 'Georgia, "Times New Roman", serif', head = svgs[0].svg;
  mk('text', {x: W / 2, y: 40, 'text-anchor': 'middle', 'font-size': 25, 'font-family': serif, fill: '#111'}, head, S.title);
  mk('text', {x: R, y: 66, 'text-anchor': 'end', 'font-size': Math.min(13, (W - 40) / Math.max(1, S.by.length) / .47), 'font-family': serif, fill: '#111'}, head, S.by);
  mk('text', {x: X, y: 92, 'font-size': 14, 'font-family': serif, 'font-weight': 700, fill: '#111'}, head, `${M.beatOf(S.time) === 36 ? '♩.' : S.time[1] === 2 ? 'Half note' : '♩'} = ${S.tempo}`);
  const G = {W, sys, bars: [], items: [], svgs}, last = [null, null];
  sys.forEach((s, si) => {
    const {ctx, svg} = svgs[s.page], extra = R - X - s.w, sum = s.ms.reduce((a, m) => a + m.min, 0);
    const full = si < sys.length - 1 || extra < (R - X) * .45, add = full ? extra : Math.min(extra, sum * .3);
    let x = X;
    s.ms.forEach((m, k) => {
      const L = k ? 0 : lead(!si), w = L + m.min + add * m.min / sum;
      const stv = [s.t, s.b].map((yy, st) => {
        const v = new VF.Stave(x, yy, w, {space_above_staff_ln: 0}); v.setStyle({strokeStyle: '#555', fillStyle: '#111'});
        if (!k) { v.addClef(st ? 'bass' : 'treble').addKeySignature(keyName); if (!si) v.addTimeSignature(ts); }
        if (m.i === N - 1) v.setEndBarType(VF.Barline.type.END);
        return v;
      });
      const ns = Math.max(...stv.map(v => v.getNoteStartX())); stv.forEach(v => { v.setNoteStartX(ns); v.setContext(ctx).draw(); });
      const con = t => new VF.StaveConnector(stv[0], stv[1]).setType(t).setContext(ctx).draw();
      if (!k) { con('brace'); con('singleLeft'); }
      con(m.i === N - 1 ? 'boldDoubleRight' : 'singleRight');
      m.st.forEach((q, st) => q.voice.setStave(stv[st]));
      m.f.format(m.vs, x + w - ns - 16);
      const pts = {};
      m.st.forEach((q, st) => {
        q.voice.draw(ctx, stv[st]); q.beams.forEach(b => b.setContext(ctx).draw()); q.tups.forEach(b => b.setContext(ctx).draw());
        for (const it of q.items) {
          it.x = it.v.getAbsoluteX() + (it.whole ? 0 : 6); it.s = s; it.bar = m.i;
          if (!it.whole) pts[it.t] = Math.min(pts[it.t] ?? 1e9, it.x);
          const on = it.n && last[st] ? it.ps.filter(p => it.from || M.heldIn(S, st, it.n, p)) : [];
          if (on.length) {
            const a = last[st], at = L => on.map(p => L.findIndex(q => q[0] === p[0])), tie = (f, l) => new VF.StaveTie({first_note: f, last_note: l, first_indices: at(a.ps), last_indices: at(it.ps)});
            if (a.s === s) tie(a.v, it.v).setContext(ctx).draw();
            else { tie(a.v, null).setContext(svgs[a.s.page].ctx).draw(); tie(null, it.v).setContext(ctx).draw(); }
          }
          last[st] = it.n ? it : null; G.items.push(it);
        }
      });
      const A = m.i * B; pts[A] ??= ns + 12; pts[A + B] = x + w;
      const g = {i: m.i, s, x0: x, x1: x + w, ns, pts: Object.entries(pts).map(([t, x]) => [+t, x]).sort((a, b) => a[0] - b[0])};
      G.bars.push(g);
      const top = s.t - Math.max(0, (m.st[0].hi - 38) * 5) - 8;
      for (const c of S.chords) if (c.t >= A && c.t < A + B) { const label = ui.roman ? M.numeral(c.text, S.key) : M.pretty(c.text), cx = Math.max(xAt(g, c.t) - 6, s.cEnd || 0); s.cEnd = cx + label.length * 8.6 + 5; mk('text', {x: cx, y: Math.max(s.y0 + 12, top), 'font-size': 15, 'font-weight': 700, 'font-family': serif, fill: '#111'}, svg, label); }
      for (const d of S.dyn) if (d.t >= A && d.t < A + B) mk('text', {x: xAt(g, d.t) - 6, y: s.b - Math.max(18, (m.st[1].hi - 26) * 5 + 12), 'font-size': 17, 'font-weight': 700, 'font-style': 'italic', 'font-family': serif, fill: '#111'}, svg, d.v);
      if (s.sung) for (const w of verse) if (w[0] >= A && w[0] < A + B) { const half = wide(w[1]) / 2 - 3, wx = Math.max(xAt(g, w[0]), (s.wEnd || 0) + half); s.wEnd = wx + half + 3; mk('text', {x: wx, y: s.t + s.ly, 'text-anchor': 'middle', 'font-size': 12.5, 'font-family': serif, fill: '#111'}, svg, w[1]); }
      const nr = mk('text', {x: x + (k ? 2 : -2), y: s.b + 58, 'font-size': 12, 'font-family': serif, fill: '#666'}, svg, m.i + 1); nr.dataset.bar = m.i;
      x += w;
    });
  });
  return G;
}
const xAt = (g, t) => { let p = g.pts[0]; for (const q of g.pts) { if (q[0] >= t) return q[0] === t || q[0] === p[0] ? q[1] : p[1] + (q[1] - p[1]) * (t - p[0]) / (q[0] - p[0]); p = q; } return p[1]; };
let shownW = 0;
function draw() {
  if (!VF) { $('wait').textContent = 'The notation library did not load. Check your connection and reload the page.'; return; }
  const w = $('paper').clientWidth || Math.min(1100, $('sheet').clientWidth - 20), z = +ui.zoom; shownW = w;
  geo = engrave($('paper'), w / z, 0);
  const v = geo.svgs[0].svg; v.setAttribute('width', w); v.setAttribute('height', v.viewBox.baseVal.height * z); v.style.cssText = `width:${w}px;height:${v.viewBox.baseVal.height * z}px`;
  geo.z = z; mark(); sync();
}
let pop = null;
function mark() {                                                   // selection and cursor
  const g = geo.svgs[0]; g.back.textContent = '';
  const {a, b} = sel, B = bar();
  for (const q of geo.bars) {
    const A = q.i * B, s = q.s;
    if (S.chk?.includes(q.i)) mk('rect', {x: q.x0 + 1, y: s.t - 12, width: q.x1 - q.x0 - 2, height: s.b - s.t + 64, fill: '#fff0b3', stroke: 'none'}, g.back);
    const Y = sel.both ? [s.t - 14, s.b + 54] : sel.st ? [s.b - 16, s.b + 56] : [s.t - 16, s.t + 56];
    if (b > a && a < A + B && b > A) { const x0 = a <= A ? q.x0 : xAt(q, a) - 9, x1 = b >= A + B ? q.x1 : xAt(q, b) - 9; mk('rect', {x: x0, y: Y[0], width: Math.max(4, x1 - x0), height: Y[1] - Y[0], fill: '#ffc9d2', stroke: 'none'}, g.back); }
    if (a >= A && a < A + B) mk('rect', {x: xAt(q, a) - 10, y: Y[0], width: 2.5, height: Y[1] - Y[0], fill: '#c2183a', stroke: 'none'}, g.back);
  }
  pop = mk('rect', {width: 14, height: 0, fill: '#ff6b81', stroke: 'none', opacity: .55}, g.back);
}
function reveal(t, force) {
  const q = geo.bars[Math.min(geo.bars.length - 1, Math.floor(t / bar()))], box = $('sheet'), p = $('paper').offsetTop - box.offsetTop;
  const y0 = q.s.y0 * geo.z + p, y1 = q.s.y1 * geo.z + p;
  if (force ? box.scrollTop + box.clientHeight < y1 || box.scrollTop > y0 : y0 < box.scrollTop || y1 > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, y0 - 8);
}

// ---------- editing ----------
const targets = () => {
  const hands = sel.both ? [0, 1] : [sel.st];
  if (sel.b > sel.a) return hands.flatMap(h => S.staves[h].filter(n => n.t < sel.b && n.t + n.d > sel.a));
  return S.staves[sel.st].filter(n => n.t + n.d === sel.a);
};
const go = (t, d = 0) => { sel = {st: sel.st, a: t, b: t + d, both: false}; if (geo && t < end()) { mark(); reveal(t); } sync(); };
function write(p) {
  if (ui.stack) { const n = targets()[0]; if (n) { edit(() => { n.p = n.p.some(q => q[0] === p[0]) ? n.p.length > 1 ? n.p.filter(q => q[0] !== p[0]) : n.p : [...n.p, p]; }); blip(n.p.map(q => q[0])); return; } }
  const t = sel.a, d = dur(); blip([p[0]]); sel = {st: sel.st, a: t + d, b: t + d, both: false};
  edit(() => { M.put(S, sel.st, {t, d, p: [p]}); S.len = Math.max(M.bars(S), Math.floor((t + d) / bar()) + 1); }); reveal(sel.a);
}
function rest() { const t = sel.a, d = dur(); sel = {st: sel.st, a: t + d, b: t + d, both: false}; edit(() => { M.carve(S, sel.st, t, t + d); S.len = Math.max(M.bars(S), Math.floor((t + d) / bar()) + 1); }); }
function wipe(a, b, hands) { for (const h of hands) S.staves[h] = S.staves[h].filter(n => n.t < a || n.t >= b); if (hands.includes(1)) S.chords = S.chords.filter(c => c.t < a || c.t >= b); if (hands.length === 2) S.dyn = S.dyn.filter(c => c.t < a || c.t >= b); }
function del() {
  const T = targets(); if (!T.length) { if (sel.b <= sel.a) step(-1); return; }
  const back = sel.b <= sel.a, t = Math.min(...T.map(n => n.t));
  if (back) sel = {...sel, a: t, b: t};
  edit(() => { const hs = sel.both ? [0, 1] : [sel.st]; for (const h of hs) S.staves[h] = S.staves[h].filter(n => !T.includes(n)); if (hs.includes(1)) S.chords = S.chords.filter(c => !T.some(n => n.t === c.t && !S.staves[1].includes(n)) || S.staves[1].some(n => n.t === c.t)); });
}
function nudge(n) { const T = targets(); if (!T.length) return say('Tap a note first.'); if (T.some(x => x.p.some(([m]) => m + n < 21 || m + n > 108))) return say('That is past the end of the keyboard.'); edit(() => { for (const x of T) x.p = x.p.map(p => n % 12 ? M.spell(p[0] + n, S.key.f) : [p[0] + n, p[1]]); }); blip(T[0].p.map(p => p[0])); }
function respell() { const T = targets(); if (!T.length) return say('Tap a note first.'); edit(() => { for (const x of T) x.p = x.p.map(([m, f]) => { const g = M.alter(f) > 0 ? f - 12 : M.alter(f) < 0 ? f + 12 : f; return [m, Math.abs(M.alter(g)) < 2 ? g : f]; }); }); }
function step(k) {
  const it = geo.items.filter(x => x.st === sel.st && !x.from); let q;
  if (k > 0) q = it.find(x => x.t > sel.a || (sel.b === sel.a && x.t === sel.a && x.n)); else q = it.filter(x => x.t < sel.a).pop();
  if (q) pick(q); else if (k > 0) go(end() - 1 >= sel.a ? Math.max(sel.a, it[it.length - 1].t) : sel.a);
}
function pick(it) { const a = it.n ? it.n.t : it.t; go(a, it.n ? it.n.d : it.d); if (it.n && !player) blip(it.n.p.map(p => p[0])); }
let press = null;
$('paper').addEventListener('click', e => {
  if (!geo) return;
  const r = geo.svgs[0].svg.getBoundingClientRect(), x = (e.clientX - r.left) / geo.z, y = (e.clientY - r.top) / geo.z;
  const s = geo.sys.find(s => y >= s.y0 && y < s.y1); if (!s) return;
  const bs = geo.bars.filter(b => b.s === s), q = bs.find(b => x < b.x1) || bs[bs.length - 1], B = bar();
  if (y > s.b + 46) { const a = q.i * B; sel = e.shiftKey && sel.both ? {...sel, a: Math.min(sel.a, a), b: Math.max(sel.b, a + B)} : {st: sel.st, a, b: a + B, both: true}; mark(); sync(true); return; }
  const st = y > (s.t + 40 + s.b) / 2 ? 1 : 0, c = geo.items.filter(i => i.bar === q.i && i.st === st);
  const it = c.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a);
  if (e.shiftKey) { const t0 = it.n ? it.n.t : it.t, t1 = t0 + (it.n ? it.n.d : it.d); sel = {st: sel.st, a: Math.min(sel.a, t0), b: Math.max(sel.b, t1), both: sel.both || st !== sel.st}; mark(); return sync(true); }
  sel.st = st; octv = st ? 2 : 4;
  if (ui.pen) {
    const top = st ? 26 : 38, p = M.inKey(top - Math.round((y - (st ? s.b : s.t)) / 5), S.key.f); if (p[0] < 21 || p[0] > 108) return;
    if (it.n && Math.abs(it.x - x) < 14) { blip([p[0]]); edit(() => { if (!it.n.p.some(z => z[0] === p[0])) it.n.p.push(p); }); return go(it.n.t, it.n.d); }
    let t = q.i * B; const d = ui.trip ? dur() : ui.d; for (let k = t; k < t + B; k += d) if (xAt(q, k) - 8 <= x) sel.a = k;
    const keep = ui.stack; ui.stack = false; if (sel.a < t || sel.a >= t + B) sel.a = t; write(p); ui.stack = keep; return;
  }
  pick(it);
});

// ---------- sound ----------
let ac, out, bufs = {}, loading, player = null;
function audio() {
  if (!ac) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createDynamicsCompressor(); const g = ac.createGain(); g.gain.value = .9; out.connect(g).connect(ac.destination);
    const one = n => fetch(`piano/${n}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((y, n) => ac.decodeAudioData(b, y, n))).then(b => { bufs[n] = b; }).catch(() => {});
    loading = Promise.all(Array.from({length: 26}, (_, i) => one(24 + i * 3)));
  }
  if (ac.state !== 'running') ac.resume();
}
function tone(m, at, len, vol = .8) {
  const g = ac.createGain(); g.connect(out); let n = null;
  for (const k in bufs) if (n === null || Math.abs(k - m) < Math.abs(n - m)) n = +k;
  const stop = at + len, src = [];
  if (n !== null) { const s = ac.createBufferSource(); s.buffer = bufs[n]; s.playbackRate.value = 2 ** ((m - n) / 12); s.connect(g); src.push(s); g.gain.setValueAtTime(vol, at); g.gain.setValueAtTime(vol, stop); }
  else { for (const [k, a] of [[1, .3], [2, .12], [3, .05]]) { const o = ac.createOscillator(), h = ac.createGain(); o.frequency.value = 440 * 2 ** ((m - 69) / 12) * k; h.gain.value = a; o.connect(h).connect(g); src.push(o); } g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(vol * Math.max(.05, Math.exp(-len * 1.5)), stop); }
  g.gain.setTargetAtTime(0, stop, .09); for (const s of src) { s.start(at); s.stop(stop + .7); }
  return {stop: () => { try { g.gain.cancelScheduledValues(0); g.gain.setTargetAtTime(0, ac.currentTime, .03); src.forEach(s => s.stop(ac.currentTime + .2)); } catch {} }};
}
const click = (at, hi) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hi ? 1600 : 1100; g.gain.setValueAtTime(.25, at); g.gain.exponentialRampToValueAtTime(.001, at + .05); o.connect(g).connect(out); o.start(at); o.stop(at + .06); };
function blip(ms, len = .7) { audio(); const f = () => ms.forEach(m => tone(m, ac.currentTime + .01, len, .7)); Object.keys(bufs).length ? f() : loading.then(f); }
async function play(from, to) {
  stop(); audio(); $('play').textContent = 'Loading'; const me = player = {live: []};
  await loading; if (player !== me) return;
  let spt = 60 / S.tempo / M.beatOf(S.time), beat = M.beatOf(S.time), t0 = ac.currentTime + .12, base = from, at = from;
  const ev = () => M.presses(S).filter(n => n.t >= from && n.t < to).sort((a, b) => a.t - b.t); let q = ev(), i = 0, k = Math.ceil(from / beat) * beat;
  $('play').textContent = 'Stop';
  const pump = () => {
    const lim = ac.currentTime + .25;
    for (;;) {
      while (i < q.length && t0 + (q[i].t - base) * spt < lim) { const n = q[i++], w = Math.max(ac.currentTime, t0 + (n.t - base) * spt); me.live.push(tone(n.m, w, n.d * spt * .97, M.loud(S, n.t) * (n.t % bar() ? .95 : 1.1))); }
      while (ui.metro && k < to && t0 + (k - base) * spt < lim) { click(Math.max(ac.currentTime, t0 + (k - base) * spt), k % bar() === 0); k += beat; }
      if (ui.loop && t0 + (to - base) * spt < lim) { t0 += (to - base) * spt; me.wrap = t0; i = 0; k = Math.ceil(from / beat) * beat; base = from; continue; }
      break;
    }
    if (me.live.length > 200) me.live.splice(0, 100);
  };
  const L = (to - from) * spt, start = t0; pump(); me.int = setInterval(pump, 60);
  const tick = () => {
    if (player !== me) return; const e = ac.currentTime - start;
    if (!ui.loop && e > L + .15) return stop();
    at = from + (ui.loop ? M.mod(Math.max(0, e), L) : Math.min(Math.max(0, e), L - .001)) / spt;
    const g = geo.bars[Math.floor(at / bar())];
    if (g) { const t = Math.floor(at), x = xAt(g, t) + (xAt(g, t + 1) - xAt(g, t)) * (at - t); pop.setAttribute('x', x - 7); pop.setAttribute('y', g.s.t - 14); pop.setAttribute('height', g.s.b - g.s.t + 68); if (me.s !== g.s) { me.s = g.s; reveal(t, true); } }
    me.raf = requestAnimationFrame(tick);
  }; tick();
}
function stop() { if (!player) return; clearInterval(player.int); cancelAnimationFrame(player.raf); player.live.forEach(x => x.stop()); player = null; $('play').textContent = 'Play'; pop?.setAttribute('height', 0); }
$('play').onclick = () => {
  if (player) return stop();
  const lastNote = Math.max(0, ...S.staves.flat().map(n => n.t + n.d)), wide = sel.both && sel.b > sel.a;
  if (!lastNote) return say('Nothing to play yet. Write some notes first.');
  const to = Math.ceil(lastNote / bar()) * bar();
  wide ? play(sel.a, sel.b) : play(sel.a >= lastNote ? 0 : sel.a, to);
};
$('rew').onclick = () => { const p = player; go(0); $('sheet').scrollTop = 0; if (p) { stop(); $('play').click(); } };

// ---------- controls ----------
const TABS = {notes: 'Notes', chords: 'Chords', trans: 'Transpose', score: 'Score', file: 'File'};
$('tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<button role="tab" id="t-${k}" data-k="${k}">${v}</button>`).join('');
$('tabs').onclick = e => { const k = e.target.dataset.k; if (k) { ui.tab = k; lower(false); tab(); store(); if (k === 'trans') secFromSel(); } };
// The bottom bar lowers to just its tabs: tap or drag the handle, or pick a tab to raise it.
function lower(v) { ui.low = v; $('dock').classList.toggle('low', v); $('grip').setAttribute('aria-expanded', !v); $('grip').setAttribute('aria-label', v ? 'Raise the bottom bar' : 'Lower the bottom bar'); if (!v && ui.tab === 'notes') keys(); store(); }
const side = matchMedia('(orientation:landscape) and (max-height:820px) and (min-width:640px)'), at1 = e => side.matches ? e.clientX : e.clientY;
let gripY = null;
$('grip').addEventListener('pointerdown', e => { gripY = at1(e); $('grip').setPointerCapture(e.pointerId); });
$('grip').addEventListener('pointerup', e => { if (gripY === null) return; const d = at1(e) - gripY; gripY = null; lower(Math.abs(d) < 12 ? !ui.low : d > 0); });
$('grip').addEventListener('pointercancel', () => { gripY = null; });
$('grip').addEventListener('click', e => { if (e.detail === 0) lower(!ui.low); });
const tab = () => { for (const k in TABS) { $('p-' + k).hidden = k !== ui.tab; $('t-' + k).setAttribute('aria-selected', k === ui.tab); } if (ui.tab === 'notes') keys(); if (ui.tab === 'chords') preview(); };
const NOTE = {96: '<ellipse cx="9" cy="22" rx="6" ry="4" fill="none" stroke="currentColor" stroke-width="2.5"/>', 48: '<ellipse cx="7" cy="23" rx="4.500" ry="3.200" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M11 3h1.700v20H11z"/>', 24: '<ellipse cx="7" cy="23" rx="5.500" ry="4"/><path d="M11 3h1.700v20H11z"/>'};
NOTE[12] = NOTE[24] + '<path d="M12.500 3c0 4 5 5 4 11-1-4-4-4-4-4z"/>'; NOTE[6] = NOTE[12] + '<path d="M12.500 9c0 4 5 5 4 11-1-4-4-4-4-4z"/>';
const DN = {96: 'Whole', 48: 'Half', 24: 'Quarter', 12: 'Eighth', 6: 'Sixteenth'};
$('durs').innerHTML = [96, 48, 24, 12, 6].map(d => `<button data-d="${d}" aria-label="${DN[d]} note"><svg class="n" viewBox="0 0 18 28">${NOTE[d]}</svg></button>`).join('') + '<button id="dot" aria-label="Dotted">Dot</button><button id="trip" aria-label="Triplet">3</button><button id="rest">Rest</button><button id="stack">Stack</button>';
$('durs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.d) { ui.d = +b.dataset.d; relen(); } else if (b.id === 'dot') flip('dot', 'trip'); else if (b.id === 'trip') flip('trip', 'dot'); else if (b.id === 'rest') rest();
  else { ui.stack = !ui.stack; if (ui.stack) say('New keys are added to the current note.'); }
  store(); sync();
};
$('pen').onclick = () => { ui.pen = !ui.pen; if (ui.pen) say('Tap the staff to place notes.'); sync(); };
function flip(on, off) { ui[on] = !ui[on]; if (ui[on]) ui[off] = false; if (on === 'trip' && ui.trip && M.beatOf(S.time) === 36) { ui.trip = false; say('Triplets need a simple time such as 4/4 or 3/4.'); } if (ui.trip && ui.d === 96) ui.d = 48; relen(); }
function relen() { if (sel.b <= sel.a && !ui.trip) return; if (sel.both || sel.b <= sel.a) return; const T = targets(); if (T.length !== 1 || T[0].t !== sel.a) return; const n = T[0], d = dur(); edit(() => { S.staves[sel.st] = S.staves[sel.st].filter(x => x !== n); M.put(S, sel.st, {...n, d}); }); go(n.t, d); }
function keys() {
  const n = Math.max(7, Math.min(36, Math.floor($('keys').clientWidth / 34))), w = [0, 2, 4, 5, 7, 9, 11]; let h = '', bl = '';
  octv = Math.max(1, Math.min(7, octv));
  for (let i = 0; i < n; i++) {
    const m = (octv + 1) * 12 + Math.floor(i / 7) * 12 + w[i % 7]; if (m > 108) { h += '<span style="flex:1"></span>'; continue; }
    h += `<button class="w" data-m="${m}" aria-label="${'CDEFGAB'[i % 7]}${octv + Math.floor(i / 7)}">${i % 7 ? '' : 'C' + (octv + i / 7)}</button>`;
    if (![2, 6].includes(i % 7) && i < n - 1) bl += `<button class="b" data-m="${m + 1}" aria-label="${'CDEFGAB'[i % 7]} sharp" style="left:${(i + .68) / n * 100}%;width:${.64 / n * 100}%"></button>`;
  }
  $('keys').innerHTML = h + bl;
}
$('keys').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 160); write(M.spell(+b.dataset.m, S.key.f)); });
$('keys').addEventListener('click', e => { const b = e.target.closest('button'); if (b && e.detail === 0) write(M.spell(+b.dataset.m, S.key.f)); });
$('o-').onclick = () => { octv--; keys(); }; $('o+').onclick = () => { octv++; keys(); };
const hand = () => { sel = {st: 1 - sel.st, a: sel.a, b: sel.a, both: false}; octv = sel.st ? 2 : 4; keys(); mark(); sync(); };
$('staff').onclick = hand; $('left').onclick = () => step(-1); $('right').onclick = () => step(1);
$('up').onclick = () => nudge(1); $('down').onclick = () => nudge(-1); $('enh').onclick = respell; $('del').onclick = del;
const time = (from, to) => { if (!from.length) return; stop(); view = ''; to.push(JSON.stringify(S)); S = JSON.parse(from.pop()); if (sel.a >= S.len * bar()) sel = {st: 0, a: 0, b: 0, both: false}; store(); draw(); };
$('undo').onclick = () => time(undo, redo); $('redo').onclick = () => time(redo, undo);

// chords
const at0 = () => { const b = M.beatOf(S.time); return Math.floor(sel.a / b) * b; };
function preview() {
  const v = $('chord').value.trim(); $('fill').disabled = $('hear').disabled = !v;
  const box = $('csay'); box.textContent = '';
  if (!v) { box.textContent = `Fills from bar ${Math.floor(at0() / bar()) + 1}, beat ${at0() % bar() / M.beatOf(S.time) + 1}. Tap the score to move.`; return null; }
  const r = M.progression(v, S.key, S.time, at0(), ui.clen);
  if (r.bad.length) { box.textContent = `Can't read “${r.bad[0]}”. Try C, F#m7, Bbmaj9, G7/B or V7.`; return null; }
  r.out.slice(0, 4).forEach(({c}) => { const b = document.createElement('b'); b.textContent = M.pretty(c.text) + ' '; box.append(b, M.voice(c, +ui.inv).map(p => M.pretty(M.name(p[1]))).join(' ') + '   '); }); if (r.out.length > 4) box.append('…');
  return r.out;
}
function fill() {
  const p = preview(); if (!p || !p.length) return; const e = p[p.length - 1], to = e.t + e.d;
  sel = {st: 1, a: to, b: to, both: false};
  edit(() => { for (const x of p) fillOne(S, x, ui.pat); S.len = Math.max(M.bars(S), Math.floor(to / bar()) + 1); });
  $('chord').value = ''; preview(); reveal(p[0].t); if (p.length === 1) blip(M.voice(p[0].c, +ui.inv).map(x => x[0]), 1.2);
}
$('chord').oninput = preview; $('chord').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); fill(); } }; $('fill').onclick = fill;
$('hear').onclick = () => { const p = preview(); if (p) { audio(); loading.then(() => p.forEach((x, i) => M.voice(x.c, +ui.inv).forEach(n => tone(n[0], ac.currentTime + .02 + i * .8, .78)))); } };
$('cdel').onclick = () => { const c = S.chords.filter(c => c.t <= sel.a || c.t < sel.b).pop(); if (!c) return say('No chord here.'); const nx = S.chords.find(x => x.t > c.t), to = Math.min(nx ? nx.t : 1e9, (Math.floor(c.t / bar()) + 1) * bar()); edit(() => wipe(c.t, to, [1])); go(c.t); };
for (const k of ['pat', 'clen', 'inv']) $(k).onchange = e => { ui[k] = e.target.value; store(); preview(); };
$('roman').onchange = e => { ui.roman = e.target.checked; store(); draw(); };

// transpose
const INT = ['Semitone', 'Whole tone', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave'];
$('intv').innerHTML = INT.map((x, i) => `<option value="${i + 1}">${x} (${i + 1})</option>`).join(''); $('intv').value = 2;
const keyOpts = minor => Object.keys(KN).map(Number).sort((a, b) => a - b).map(f => `<option value="${f}${minor ? 'm' : ''}">${M.pretty(M.name(f + (minor ? 3 : 0)))} ${minor ? 'minor' : 'major'}</option>`).join('');
$('key').innerHTML = keyOpts(false) + keyOpts(true);
const isSec = () => $('scope').value === 'sec';
const range = () => { const c = v => Math.max(1, Math.min(S.len, Math.round(+v) || 1)), a = c($('b1').value), b = c($('b2').value); return {a: (Math.min(a, b) - 1) * bar(), b: Math.max(a, b) * bar(), hands: $('hands').value === '2' ? [0, 1] : [+$('hands').value]}; };
const showSec = () => { document.querySelectorAll('.sec').forEach(e => e.hidden = !isSec()); $('tokey').hidden = isSec(); $('tsay').textContent = isSec() ? 'Tip: tap a bar number on the score to pick that bar. The key signature stays, so moved notes carry their own accidentals.' : 'Moves every note, the chord names and the key signature.'; };
const secMark = () => { if (!isSec()) return; const r = range(); sel = {st: r.hands[0], a: r.a, b: r.b, both: r.hands.length === 2}; mark(); reveal(r.a); };
const secFromSel = () => { const B = bar(); $('b1').value = Math.floor(sel.a / B) + 1; $('b2').value = Math.max(Math.floor(sel.a / B) + 1, Math.ceil(sel.b / B)); $('hands').value = sel.both || sel.b <= sel.a ? '2' : sel.st; showSec(); };
$('scope').onchange = () => { showSec(); isSec() ? secMark() : go(sel.a); }; for (const k of ['b1', 'b2', 'hands']) $(k).onchange = secMark;
function move(n, df) {
  const sec = isSec(), r = sec ? range() : {}, d = df ?? M.shift(n, S.key.f), was = S.key;
  const ok = edit(() => M.transpose(S, {n, df: d, a: r.a, b: r.b, staves: r.hands, key: !sec}));
  if (!ok) return say('Some notes would go off the end of the keyboard.');
  if (sec) { secMark(); say(`Bars ${r.a / bar() + 1} to ${r.b / bar()} moved ${n > 0 ? 'up' : 'down'} ${Math.abs(n)} semitone${Math.abs(n) > 1 ? 's' : ''}.`); }
  else say(`Now in ${M.pretty(M.name(M.tonic(S.key)))} ${S.key.minor ? 'minor' : 'major'}.`);
}
$('tup').onclick = () => move(+$('intv').value); $('tdn').onclick = () => move(-$('intv').value);
$('tgo').onclick = () => { const f = parseInt($('tkey').value), df = f - S.key.f; if (!df) return say('Already in that key.'); let n = M.mod(df * 7, 12); if (n > 6) n -= 12; move(n, df); };
$('copy').onclick = () => copy(range()); $('paste').onclick = () => paste();
$('clr').onclick = () => { const r = range(); edit(() => wipe(r.a, r.b, r.hands)); };
function copy({a, b, hands}) { clip = clone({d: b - a, hands, st: hands.map(h => S.staves[h].filter(n => n.t >= a && n.t < b).map(n => ({...n, t: n.t - a}))), ch: hands.includes(1) ? S.chords.filter(c => c.t >= a && c.t < b).map(c => ({...c, t: c.t - a})) : []}); say('Copied. Tap where it should start, then paste.'); }
function paste() {
  if (!clip) return say('Copy a section first.');
  const t = sel.a, c = clone(clip), hands = c.hands.length === 2 ? c.hands : [sel.st];
  edit(() => { hands.forEach((h, i) => { M.carve(S, h, t, t + c.d); for (const n of c.st[i]) M.put(S, h, {...n, t: n.t + t}); }); if (hands.includes(1)) { S.chords = S.chords.filter(x => x.t < t || x.t >= t + c.d); S.chords.push(...c.ch.map(x => ({...x, t: x.t + t}))); S.chords.sort((x, y) => x.t - y.t); } S.len = Math.max(M.bars(S), Math.ceil((t + c.d) / bar())); });
  sel = {st: hands[0], a: t, b: t + c.d, both: hands.length === 2}; mark(); sync(true); reveal(t);
}

// score settings
$('time').innerHTML = TIMES.map(t => `<option>${t}</option>`).join('');
$('title').onchange = e => edit(() => { S.title = e.target.value.trim() || 'Untitled'; }); $('by').onchange = e => edit(() => { S.by = e.target.value.trim(); });
$('key').onchange = e => edit(() => { S.key = {f: parseInt(e.target.value), minor: e.target.value.endsWith('m')}; });
$('time').onchange = e => { stop(); edit(() => { S.time = e.target.value.split('/').map(Number); S.len = 1; }); go(0); };
$('tempo').onchange = e => { const v = Math.max(20, Math.min(300, Math.round(+e.target.value) || 100)); edit(() => { S.tempo = v; }); };
$('badd').onclick = () => { edit(() => { S.len++; }); reveal(end() - 1); };
const shiftBars = (t, d) => { for (const s of S.staves) for (const n of s) { if (n.t >= t) n.t += d; } for (const c of [...S.chords, ...S.dyn]) if (c.t >= t) c.t += d; for (const v of S.words) for (const w of v) if (w[0] >= t) w[0] += d; if (S.chk) S.chk = S.chk.filter(i => d > 0 || i !== t / bar() - 1).map(i => i * bar() >= t ? i + d / bar() : i); };
$('bins').onclick = () => { const t = Math.floor(sel.a / bar()) * bar(); edit(() => { for (const s of S.staves) for (const n of s) if (n.t < t && n.t + n.d > t) n.d = t - n.t; shiftBars(t, bar()); S.len++; }); go(t); };
$('bdel').onclick = () => { if (S.len < 2) return say('A score needs at least one bar.'); const t = Math.floor(sel.a / bar()) * bar(); edit(() => { M.carve(S, 0, t, t + bar()); M.carve(S, 1, t, t + bar()); S.chords = S.chords.filter(c => c.t < t || c.t >= t + bar()); S.dyn = S.dyn.filter(c => c.t < t || c.t >= t + bar()); S.words = S.words.map(v => v.filter(w => w[0] < t || w[0] >= t + bar())); shiftBars(t + bar(), -bar()); S.len--; }); go(Math.min(t, end() - bar())); };
$('dyn').onchange = e => { const v = e.target.value, t = sel.a; edit(() => { S.dyn = S.dyn.filter(x => x.t !== t); if (v) { S.dyn.push({t, v}); S.dyn.sort((a, b) => a.t - b.t); } }); };
$('metro').onchange = e => { ui.metro = e.target.checked; store(); }; $('loop').onchange = e => { const p = player; ui.loop = e.target.checked; store(); if (p) stop(); };
const SIZES = [...$('zoom').options].map(o => o.value);
const size = k => { const i = SIZES.indexOf(ui.zoom) + k; if (i < 0 || i >= SIZES.length) return; const t = geo && geo.bars.find(b => b.s.y1 * geo.z > $('sheet').scrollTop); ui.zoom = SIZES[i]; store(); draw(); if (t && $('sheet').scrollTop > 0) $('sheet').scrollTop = geo.bars[t.i].s.y0 * geo.z; };
$('zin').onclick = () => size(1); $('zout').onclick = () => size(-1);
$('full').hidden = !web || !document.fullscreenEnabled || matchMedia('(display-mode:standalone)').matches;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => say('Full screen is not available here.'));
$('zoom').onchange = e => { ui.zoom = e.target.value; store(); draw(); };

function sync(fromTap) {
  versions(); $('h1').textContent = S.title; $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  $('staff').textContent = sel.st ? 'Bass' : 'Treble'; $('staff').setAttribute('aria-label', `Writing in the ${sel.st ? 'left hand, bass clef' : 'right hand, treble clef'}. Switch`);
  for (const b of $('durs').children) b.setAttribute('aria-pressed', b.dataset.d ? +b.dataset.d === ui.d : b.id !== 'rest' && !!ui[b.id]); $('pen').setAttribute('aria-pressed', !!ui.pen); $('dyn').value = S.dyn.find(x => x.t === sel.a)?.v || '';
  const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  set('title', S.title); set('by', S.by); set('tempo', S.tempo); $('key').value = S.key.f + (S.key.minor ? 'm' : ''); $('time').value = S.time.join('/');
  $('zout').disabled = ui.zoom === SIZES[0]; $('zin').disabled = ui.zoom === SIZES[SIZES.length - 1];
  for (const k of ['pat', 'clen', 'inv', 'zoom']) $(k).value = ui[k]; for (const k of ['roman', 'metro', 'loop', 'fam']) $(k).checked = ui[k];
  const mk2 = S.key.minor ? 'm' : ''; if ($('tkey').dataset.m !== mk2 || !$('tkey').value) { $('tkey').innerHTML = keyOpts(S.key.minor); $('tkey').dataset.m = mk2; $('tkey').value = S.key.f + mk2; }
  if (fromTap && ui.tab === 'trans') { $('scope').value = 'sec'; secFromSel(); }
  if (ui.tab === 'chords') preview();
}

// ---------- computer keyboard ----------
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName) || e.altKey || !geo) return;
  const k = e.key, mod = e.ctrlKey || e.metaKey, L = k.toLowerCase(); let did = true;
  if (mod) {
    if (L === 'z') time(...(e.shiftKey ? [redo, undo] : [undo, redo])); else if (L === 'y') time(redo, undo);
    else if (L === 'c' && sel.b > sel.a) copy({a: sel.a, b: sel.b, hands: sel.both ? [0, 1] : [sel.st]}); else if (L === 'v') paste();
    else if (L === 'a') { sel = {st: sel.st, a: 0, b: end(), both: true}; mark(); sync(true); }
    else if (k === 'ArrowUp') nudge(12); else if (k === 'ArrowDown') nudge(-12); else did = false;
  } else if (/^[a-g]$/.test(L)) {
    const prev = targets()[0] || S.staves[sel.st].filter(n => n.t < sel.a).pop(), ref = prev ? M.line(prev.p[prev.p.length - 1]) : sel.st ? 21 : 32, s = M.STEP.indexOf(L.toUpperCase());
    let ln = Math.floor(ref / 7) * 7 + s; if (ln - ref > 3) ln -= 7; if (ref - ln > 3) ln += 7; if (e.shiftKey && ln <= ref) ln += 7;
    const keep = ui.stack; ui.stack = keep || e.shiftKey; const p = M.inKey(ln, S.key.f); if (p[0] > 20 && p[0] < 109) write(p); ui.stack = keep; sync();
  } else if (/^[1-5]$/.test(k)) { ui.d = [96, 48, 24, 12, 6][k - 1]; if (ui.d === 96) ui.trip = false; relen(); sync(); }
  else if (k === '.') { flip('dot', 'trip'); sync(); } else if (L === 't') { flip('trip', 'dot'); sync(); } else if (L === 'r' || k === '0') rest();
  else if (k === 'ArrowLeft') step(-1); else if (k === 'ArrowRight') step(1); else if (k === 'ArrowUp') nudge(1); else if (k === 'ArrowDown') nudge(-1);
  else if (k === 'Backspace' || k === 'Delete') del(); else if (k === 'Tab' && e.target === document.body) hand();
  else if (k === ' ' && e.target.tagName !== 'BUTTON') $('play').click(); else did = false;
  if (did) e.preventDefault();
});

// ---------- files and saved scores ----------
const load = o => { stop(); undo = []; redo = []; S = o; S.len = M.bars(S); sel = {st: 0, a: 0, b: 0, both: false}; store(); draw(); $('sheet').scrollTop = 0; };
let sure = 0; $('new').onclick = () => { if (Date.now() - sure > 4000 && S.staves.flat().length) { sure = Date.now(); $('new').textContent = 'Tap again to replace'; setTimeout(() => $('new').textContent = 'New blank score', 4000); return; } sure = 0; $('new').textContent = 'New blank score'; load(blank()); };
// hymns: book.json lists all 1,200; the music is in hymns.json (entered or from other hymnals) and book/*.json (read from the scan)
let book = null, view = '', shownV = ''; const chunks = {}, kept = {};
const plain = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '');
const grab = async u => { const r = await fetch(u); if (!r.ok) throw 0; return r.json(); };
async function library() {
  if (book) return; const [list, own] = await Promise.all([grab('book.json'), grab('hymns.json')]); const at = Object.fromEntries(own.map(h => [h.n, h]));
  for (const e of list) { const h = at[e.n]; e.own = h; e.vs = [...(h?.src === 'book' || e.c != null ? ['book'] : []), ...(h && h.src !== 'book' ? ['alt'] : []), ...(web && e.p ? ['page'] : [])]; }
  book = list;
}
const entry = n => book?.find(e => e.n === n);
async function music(e, v) {
  if (kept[e.n + v]) return fix(JSON.parse(kept[e.n + v]));
  if (v === 'page') return fix({...blank(), title: e.title, h: {n: e.n, v}});
  const h = v === 'alt' || e.own?.src === 'book' ? e.own : (chunks[Math.floor(e.n / 50)] ??= await grab(`book/${Math.floor(e.n / 50)}.json`))[e.n];
  return fix({...M.hymn(h), v: 2, id: uid(), h: {n: e.n, v}, chk: h.x});
}
async function openHymn(e, v, keep) {
  let s; try { s = await music(e, v); } catch { return say('That hymn did not load. Check your connection and try again.'); } if (!s) return say('That hymn could not be opened.');
  stop(); if (keep && S.h && S.h.v !== 'page') kept[S.h.n + S.h.v] = JSON.stringify(S); undo.push(JSON.stringify(S)); redo = [];
  S = s; S.len = M.bars(S); sel = {st: 0, a: 0, b: 0, both: false}; view = v === 'page' ? 'page' : ''; store(); draw(); $('sheet').scrollTop = 0; if (view) topage(e); return true;
}
const topage = e => { const i = $('scan').firstChild; if (i) $('sheet').scrollTop = e.y > .1 ? i.offsetTop - $('sheet').offsetTop + i.clientHeight * e.y - 12 : 0; };
const VN = {book: 'Your book', alt: 'Other version', page: 'Book page'};
function versions() {                                               // the tabs above a hymn
  const e = S.h && entry(S.h.n), box = $('vers'); if (S.h && !book) library().then(versions, () => {});
  box.hidden = !e; $('paper').hidden = false; $('scan').hidden = true; if (!e) { view = ''; return; }
  const page = e.vs.includes('page') && (view === 'page' || S.h.v === 'page'), key = e.n + S.h.v + page; $('paper').hidden = page; $('scan').hidden = !page;
  const n = S.chk?.length || 0, own = e.own?.src === 'book';
  $('vnote').textContent = page ? (S.h.v === 'page' ? 'Only the scanned page is here so far, so there is nothing to play.' : e.q && S.h.v === 'book' ? 'The scanned page. The software read this one badly, so Play will have wrong rhythms.' : 'The scanned page. Play still plays the notes.') : S.h.v === 'alt' ? e.n > 1200 ? 'From another hymnal. This song is not in your book.' : 'From another hymnal. The tune, key or words may differ from your book.' : own ? 'Entered from your book by hand.' : n ? `Read from your book by software. ${n === 1 ? 'The yellow bar needs' : `The ${n} yellow bars need`} checking against the book page.` : 'Read from your book by software. Check it against the book page if something sounds wrong.';
  if (key === shownV) return; shownV = key; $('vtabs').textContent = '';
  for (const v of e.vs) { const b = document.createElement('button'); b.textContent = VN[v]; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', v === (page ? 'page' : S.h.v));
    b.onclick = () => { if (v === 'page') { view = 'page'; versions(); topage(e); } else if (v === S.h.v) { view = ''; versions(); draw(); } else openHymn(e, v, true); }; $('vtabs').append(b); }
  if (page && $('scan').dataset.n !== String(e.n)) { $('scan').dataset.n = e.n; $('scan').textContent = ''; for (let p = e.p[0]; p <= e.p[1]; p++) { const im = new Image(); im.width = 1400; im.height = 2235; im.alt = `Scanned page with no. ${e.n}, ${e.title}`; im.src = `pages/${p}.webp`; $('scan').append(im); } }
}
function listHymns() {
  const q = plain($('hq').value).trim(), box = $('hlist'); box.textContent = '';
  const hit = book.filter(h => (!ui.fam || h.fam) && (/^\d+$/.test(q) ? String(h.n).startsWith(q) : plain(h.title + ' ' + h.first + ' ' + (h.own ? h.own.title + ' ' + h.own.first : '')).includes(q)));
  for (const h of hit) {
    const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('span'), f = document.createElement('small'); n.textContent = h.n > 1200 ? '+' : h.n; t.textContent = h.title;
    f.textContent = [h.first && h.first + '…', h.n > 1200 ? 'not in the book' : h.vs.length === 1 && h.vs[0] === 'page' ? 'page only' : h.vs.includes('alt') && h.vs.includes('book') ? '2 versions' : ''].filter(Boolean).join(' · ');
    t.append(f); b.append(n, t); b.disabled = !h.vs.length; b.onclick = async () => { const v = h.vs.includes('alt') && h.c > 0 ? 'alt' : h.vs[0]; if (await openHymn(h, v)) { if (h.q && v === 'book' && h.vs.includes('page')) { view = 'page'; versions(); topage(h); } $('hymns').close(); say(`Opened ${h.n > 1200 ? h.title : 'no. ' + h.n}. Undo brings back what you had.`); } };
    box.append(b);
  }
  if (!hit.length) box.textContent = 'No match in the book.';
}
$('bookbtn').onclick = async () => {
  $('hymns').showModal();
  try { await library(); } catch { $('hlist').textContent = 'The hymns did not load. Check your connection and try again.'; return; }
  listHymns();
};
let hqt; $('hq').oninput = () => { clearTimeout(hqt); hqt = setTimeout(() => book && listHymns(), 120); };
$('fam').onchange = e => { ui.fam = e.target.checked; store(); book && listHymns(); };
const keyName = () => `${M.pretty(M.name(M.tonic(S.key)))} ${S.key.minor ? 'minor' : 'major'}`;
$('wordsbtn').onclick = () => {
  const box = $('cs'); box.textContent = ''; const put = (tag, txt, par, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; par.append(e); return e; };
  put('h2', S.title, box); put('p', `Key of ${keyName()}, ${S.time.join('/')}`, box);
  if (S.words.length) M.sheet(S).forEach((v, i) => { const d = put('div', null, box, 'verse'); if (S.words.length > 1) put('strong', i + 1, d); for (const l of v) { const p = put('p', null, d, 'cl'); l.forEach(([c, w], j) => { const s = put('span', null, p, w.endsWith('-') ? 'cut' : ''); put('b', ui.roman ? c.split(' ').filter(Boolean).map(x => M.numeral(x, S.key)).join(' ') : M.pretty(c), s); put('i', w.endsWith('-') && l[j + 1] && !l[j + 1][0] && (!c || w.length > 2 + c.length) ? w.slice(0, -1) : w, s); }); } });
  else if (S.chords.length) { const B = bar(); for (let i = 0; i < S.len; i += 4) put('p', '| ' + Array.from({length: Math.min(4, S.len - i)}, (_, k) => S.chords.filter(c => Math.floor(c.t / B) === i + k).map(c => M.pretty(c.text)).join('  ') || '%').join(' | ') + ' |', box, 'grid'); }
  else put('p', 'This score has no chords yet. Add some in the Chords tab.', box);
  $('chsheet').showModal(); $('chsheet').scrollTop = 0;
};
$('cscopy').onclick = async () => {
  const L = [S.title, 'Key of ' + keyName(), '']; const flat = s => s.replace(/♯/g, '#').replace(/♭/g, 'b');
  if (S.words.length) M.sheet(S).forEach((v, i) => { L.push(`Verse ${i + 1}`); for (const l of v) { let a = '', b = ''; for (const [c, w] of l) { if (c) { while (a.length < b.length || (a && !a.endsWith(' '))) a += ' '; const fill = b && !b.endsWith(' ') ? '-' : ' '; while (b.length < a.length) b += fill; a += c; } b += w.endsWith('-') ? w.slice(0, -1) : w + ' '; } L.push(a, b.trimEnd()); } L.push(''); });
  else L.push(...[...$('cs').querySelectorAll('.grid')].map(p => flat(p.textContent)));
  try { await navigator.clipboard.writeText(L.join('\n')); $('cscopy').textContent = 'Copied'; } catch { $('cscopy').textContent = 'Could not copy'; } setTimeout(() => $('cscopy').textContent = 'Copy', 2000);
};
$('csprint').onclick = () => print();
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('.x')) d.close(); }));
$('open').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const o = JSON.parse(await f.text()); const s = fix(o); if (!s) throw 0; load(s); say('Opened.'); } catch { say('That file is not a score saved from here.'); } e.target.value = ''; };
let dl = null; const fname = () => S.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Score';
async function give(filename, data) {
  if (web) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], {type: {pdf: 'application/pdf', mid: 'audio/midi', json: 'application/json'}[filename.split('.').pop()] || 'application/octet-stream'})); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return; }
  if (!dl) return say('Files can’t be saved in this view.'); try { await dl.save({filename, data}); } catch (e) { if (e.code !== 'declined') say(e.code === 'host_unavailable' ? 'This app can’t save files. Open the page in a browser to save it.' : 'The file could not be saved here.'); } }
$('json').onclick = () => give(fname() + '.json', JSON.stringify(S));
$('mxl').onclick = () => give(fname() + '.musicxml', M.musicxml(S)); $('mid').onclick = () => give(fname() + '.mid', M.midi(S));
$('xml').onclick = () => give(fname() + '.zip', M.zip([[fname() + '.musicxml', M.musicxml(S)], [fname() + '.mid', M.midi(S)]]));
async function makePdf() {
  const W = 760, H = Math.round(W * 842 / 595), k = 2.2, box = document.createElement('div'); box.style.cssText = 'position:absolute;left:-9999px;top:0'; document.body.append(box);
  try {
    const pages = [];
    for (const {svg} of engrave(box, W, H).svgs) {
      svg.setAttribute('width', W * k); svg.setAttribute('height', H * k); svg.setAttribute('xmlns', NS);
      const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await im.decode();
      const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      pages.push({jpg: Uint8Array.from(atob(c.toDataURL('image/jpeg', .92).split(',')[1]), q => q.charCodeAt(0)), w: c.width, h: c.height});
    }
    return M.pdf(pages);
  } finally { box.remove(); }
}
$('pdf').onclick = async () => { let p; try { p = await makePdf(); } catch { return say('The PDF could not be made in this browser.'); } give(fname() + '.pdf', p); };

// Saved scores: the viewer's own rows inside Claude, this browser's storage on the public site.
let col = null;
const LIB = 'score-library', readLib = () => { try { return JSON.parse(localStorage.getItem(LIB)) || {}; } catch { return {}; } };
const writeLib = o => { localStorage.setItem(LIB, JSON.stringify(o)); showLib(); };
const showLib = () => shelf(Object.entries(readLib()).map(([id, v]) => ({id, ...v})));
const keep = async s => { const v = {title: s.title, score: JSON.stringify(s), at: Date.now()}; if (web) writeLib({...readLib(), [s.id]: v}); else await col.doc(s.id).set(v); };
const drop = async id => { if (web) { const o = readLib(); delete o[id]; writeLib(o); } else await col.doc(id).delete(); };
function shelf(docs) { docs.sort((a, b) => (b.at || 0) - (a.at || 0));
  const box = $('lib'); box.textContent = '';
  for (const d of docs) {
    const r = document.createElement('div'); r.className = 'row'; r.style.flexWrap = 'nowrap'; const v = d, o = document.createElement('button'), x = document.createElement('button');
    o.textContent = v.title || 'Untitled'; o.style.cssText = 'flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis'; x.textContent = 'Delete'; x.setAttribute('aria-label', 'Delete ' + v.title);
    o.onclick = () => { try { const s = fix(JSON.parse(v.score)); if (!s) throw 0; load(s); say('Opened ' + s.title + '.'); } catch { say('That score could not be read.'); } };
    let armed = false; x.onclick = async () => { if (!armed) { armed = true; x.textContent = 'Sure?'; setTimeout(() => { armed = false; x.textContent = 'Delete'; }, 3000); return; } try { await drop(d.id); } catch { say('Could not delete it. Try again.'); } };
    r.append(o, x); box.append(r);
  }
}
$('save').onclick = async () => { if (!web && !col) return say('Saving needs you to be signed in. Use the backup file instead.'); $('save').disabled = true; try { await keep(S); say(web ? 'Saved in this browser.' : 'Saved to my scores.'); } catch { say('Could not save. Try again, or use the backup file.'); } $('save').disabled = false; };
(async () => {
  const c = window.claude; if (!c?.use) return;
  c.use('downloads').then(d => { dl = d; $('outs').hidden = !d; });
  try { const [db, u] = await Promise.all([c.use('db'), c.use('user')]); const id = db && u && await u.id(); if (!id) return; col = db.collection('data/users/' + id); col.onSnapshot(s => shelf(s.docs.map(d => ({id: d.id, ...d.data()}))), () => {}); } catch {}
})();

// ---------- public site only: share links, MIDI keyboards, offline use ----------
const b64 = u => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const pipe = async (data, t) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(t)).arrayBuffer());
const packLink = async () => location.href.split('#')[0] + '#s=' + b64(await pipe(JSON.stringify(S), new CompressionStream('deflate-raw')));
async function openLink(h) {
  if (h.length > 4e5) return null;
  const rd = new Blob([Uint8Array.from(atob(h.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const got = []; let n = 0; for (;;) { const {done, value} = await rd.read(); if (done) break; n += value.length; if (n > 4e6) { rd.cancel(); return null; } got.push(value); }
  return fix(JSON.parse(await new Blob(got).text()));
}
$('share').onclick = async () => {
  let u; try { u = await packLink(); } catch { return say('This browser can’t make share links. Use the backup file instead.'); }
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({title: S.title, url: u}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(u); say('Link copied. Anyone who opens it gets their own copy.'); } catch { say('The link could not be copied.'); }
};
async function fromHash() {
  const m = location.hash.match(/^#s=([\w-]+)$/); if (!m) return; let s = null; try { s = await openLink(m[1]); } catch {}
  history.replaceState(null, '', location.pathname + location.search); if (!s) return say('That link is damaged or incomplete.');
  if (undoable()) try { await keep(S); } catch {}
  s.id = uid(); load(s); say(`Opened “${s.title}” from a link.`);
}
const undoable = () => S.staves.flat().length > 0 && JSON.stringify([S.staves, S.chords]) !== JSON.stringify((s => [s.staves, s.chords])(sample()));
$('midi').onclick = async () => {
  try {
    const ma = await navigator.requestMIDIAccess(), down = new Set();
    const hook = () => { const ins = [...ma.inputs.values()]; for (const i of ins) i.onmidimessage = ({data: [c, m, v]}) => {
      const k = c & 0xf0; if (k === 0x90 && v && m > 20 && m < 109) { const was = ui.stack; ui.stack = was || down.size > 0; down.add(m); write(M.spell(m, S.key.f)); ui.stack = was; sync(); } else if (k === 0x80 || k === 0x90) down.delete(m); }; return ins; };
    ma.onstatechange = hook; const n = hook(); say(n.length ? `Connected to ${n[0].name}. Play to write notes.` : 'No MIDI keyboard found. Plug one in and it will connect.');
  } catch { say('This browser did not allow the MIDI keyboard.'); }
};
document.querySelectorAll('.web').forEach(e => e.hidden = !web); $('xml').hidden = web; $('midi').hidden = !web || !navigator.requestMIDIAccess;
if (web) {
  showLib(); $('savenote').textContent = 'Saved scores stay in this browser. Use a backup file or share link to move one to another device.';
  for (const [rel, href] of [['manifest', 'manifest.webmanifest'], ['apple-touch-icon', 'icon-192.png'], ['icon', 'icon-192.png']]) { const l = document.createElement('link'); l.rel = rel; l.href = href; document.head.append(l); }
  if (navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------- start ----------
function start(d) {
  let o = d && d.S ? d : null; if (!o) try { o = JSON.parse(localStorage.getItem('score-draft')); } catch {}
  if (o?.ui) { Object.assign(ui, o.ui, {pen: false, stack: false}); if (o.S?.v !== 2) ui.d *= 3; } if (![96, 48, 24, 12, 6].includes(ui.d)) ui.d = 24; S = fix(o?.S) || sample(); S.len = M.bars(S);
  lower(!!ui.low); tab(); showSec(); secFromSel(); draw();
  const rz = new ResizeObserver(() => { if (Math.abs($('paper').clientWidth - shownW) > 1) { draw(); if (ui.tab === 'notes') keys(); } }); rz.observe($('paper'));
  if (web) { fromHash(); addEventListener('hashchange', fromHash); }
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({S, ui})); hot?.ready ? hot.ready(start) : start(hot?.data);
}
