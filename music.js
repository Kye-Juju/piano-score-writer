// Music theory and file formats. No page access here, so it can be tested in Node.
// Time is in ticks: 96 to a whole note, 24 to a quarter, so triplets land on whole ticks. A pitch is [midi, fifths], where fifths is its
// place on the circle of fifths (F -1, C 0, G 1 ... F# 6, Bb -2), which fixes the spelling.
const Music = (() => {
  const LET = 'FCGDAEB', NAT = {C:0,D:2,E:4,F:5,G:7,A:9,B:11}, STEP = 'CDEFGAB';
  const mod = (a, n) => ((a % n) + n) % n;
  const letter = f => LET[mod(f + 1, 7)], alter = f => Math.floor((f + 1) / 7);
  const ACC = {'-2':'bb','-1':'b',0:'',1:'#',2:'##'};
  const name = f => letter(f) + ACC[alter(f)];
  const pretty = s => s.replace(/##/g, '𝄪').replace(/#/g, '♯').replace(/bb/g, '♭♭').replace(/b/g, '♭');
  const oct = ([m, f]) => (m - alter(f) - NAT[letter(f)]) / 12 - 1;
  const line = p => oct(p) * 7 + STEP.indexOf(letter(p[1]));        // staff position, C4 = 28
  const fifths = (L, a) => LET.indexOf(L) - 1 + 7 * a;
  const pc = f => mod(f * 7, 12);
  const simple = f => { while (alter(f) > 1) f -= 12; while (alter(f) < -1) f += 12; return f; };
  const spell = (m, key) => { let f = mod(m * 7, 12); while (f > key + 8) f -= 12; while (f < key - 3) f += 12; return [m, simple(f)]; };
  const inKey = (ln, key) => {                                      // staff position to pitch in the key
    const L = STEP[mod(ln, 7)]; let f = fifths(L, 0);
    while (f < key - 1) f += 7; while (f > key + 5) f -= 7;
    return [(Math.floor(ln / 7) + 1) * 12 + NAT[L] + alter(f), f];
  };
  const tonic = k => k.f + (k.minor ? 3 : 0);

  // ---------- chords ----------
  const clean = s => s.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[Δ△]/g, 'maj').replace(/[°º]/g, 'dim').replace(/ø/g, 'hdim').replace(/[−–]/g, '-').replace(/[(),]/g, '');
  const IV = {1:[0,0],b3:[3,-3],3:[4,4],2:[2,2],4:[5,-1],b5:[6,-6],5:[7,1],'#5':[8,8],6:[9,3],bb7:[9,-9],b7:[10,-2],7:[11,5],b9:[13,-5],9:[14,2],'#9':[15,9],11:[17,-1],'#11':[18,6],b13:[20,-4],13:[21,3]};
  const ORDER = Object.keys(IV).sort((a, b) => IV[a][0] - IV[b][0]);
  function quality(q) {                                             // "m7b5" to a list of intervals
    let third = '3', fifth = '5', sev = null, s = new Set(), r = q, m;
    const eat = re => (m = r.match(re)) && (r = r.slice(m[0].length), true);
    let maj = false, dim = false;
    if (eat(/^hdim7?/)) { third = 'b3'; fifth = 'b5'; sev = 'b7'; }
    else if (eat(/^(dim|o)/)) { third = 'b3'; fifth = 'b5'; dim = true; }
    else if (eat(/^(aug|\+)/)) fifth = '#5';
    else if (eat(/^(major|maj|Maj|ma(?!j)|M)/)) maj = true;
    else if (eat(/^(minor|min|mi|m|-)/)) { third = 'b3'; if (eat(/^(maj|Maj|M)/)) maj = true; }
    if (eat(/^(6\/9|69)/)) { s.add('6'); s.add('9'); }
    else if (eat(/^6/)) s.add('6');
    else if (eat(/^5$/)) third = null;
    else if (eat(/^(7|9|11|13)/)) {
      const n = +m[1]; sev = maj ? '7' : dim ? 'bb7' : 'b7';
      if (n >= 9) s.add('9'); if (n === 11 || (n === 13 && third === 'b3')) s.add('11'); if (n === 13) s.add('13');
    }
    while (r) {
      if (eat(/^sus2/)) third = '2';
      else if (eat(/^sus4?/)) third = '4';
      else if (eat(/^add(b9|#9|9|#11|11|13|2|4|6)/)) s.add({2:'9',4:'11'}[m[1]] || m[1]);
      else if (eat(/^(b5|-5)/)) fifth = 'b5';
      else if (eat(/^(#5|\+5|aug)/)) fifth = '#5';
      else if (eat(/^(b9|#9)/)) { s.delete('9'); s.add(m[1]); }
      else if (eat(/^#11/)) { s.delete('11'); s.add('#11'); }
      else if (eat(/^b13/)) { s.delete('13'); s.add('b13'); }
      else if (eat(/^maj7/)) sev = '7';
      else if (eat(/^alt/)) { fifth = 'b5'; sev = 'b7'; s.add('b9'); s.add('#9'); s.add('b13'); }
      else if (eat(/^no3/)) third = null;
      else if (eat(/^no5/)) fifth = null;
      else return null;
    }
    for (const x of ['1', third, fifth, sev]) if (x) s.add(x);
    return ORDER.filter(x => s.has(x)).map(x => IV[x]);
  }
  const DEG = {I:0,II:2,III:4,IV:-1,V:1,VI:3,VII:5}, DEGm = {I:0,II:2,III:-3,IV:-1,V:1,VI:-4,VII:-2};
  const ROM = /^([b#]?)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(?![IViv])(.*)$/;
  // Returns {root, q, bass, tones, text}; root and bass are fifths. Null when it can't be read.
  function parse(raw, key) {
    const s = clean(raw.trim()); let m, root, q, bass = null;
    if ((m = s.match(/^([A-Ga-g])(#|b)?(?![iv])(.*)$/)) && !/^b(VII|VI|V|IV|III|II|I)/.test(s)) {
      root = fifths(m[1].toUpperCase(), m[2] === '#' ? 1 : m[2] ? -1 : 0); q = m[3];
      const b = q.match(/\/([A-Ga-g])(#|b)?$/);
      if (b) { bass = fifths(b[1].toUpperCase(), b[2] === '#' ? 1 : b[2] ? -1 : 0); q = q.slice(0, b.index); }
    } else {
      let ton = tonic(key), minor = key.minor, t = s;
      const sl = t.match(/^(.+)\/([b#]?[ivIV]+)$/), of = sl && sl[2].match(ROM);
      if (of) {
        const low = of[2] === of[2].toLowerCase(); t = sl[1];
        ton += (minor && !of[1] ? DEGm : DEG)[of[2].toUpperCase()] + (of[1] === 'b' ? -7 : of[1] ? 7 : 0); minor = low;
      }
      const lb = !of && t.match(/\/([A-G])(#|b)?$/);                // numeral over a named bass: V/G
      if (lb) { bass = fifths(lb[1], lb[2] === '#' ? 1 : lb[2] ? -1 : 0); t = t.slice(0, lb.index); }
      if (!(m = t.match(ROM))) return null;
      const up = m[2].toUpperCase(), low = m[2] !== up; q = m[3];
      let d = (minor && !m[1] ? DEGm : DEG)[up];
      if (minor && up === 'VII' && low) d = 5;
      root = simple(ton + d + (m[1] === 'b' ? -7 : m[1] ? 7 : 0));
      if (low && !/^(dim|hdim|o|m|-)/.test(q)) q = (up === 'VII' && !q ? 'dim' : 'm') + q;
    }
    const iv = quality(q); if (!iv) return null;
    if (/^min(?!or)|^mi(?!n)|^-/.test(q)) q = q.replace(/^(min|mi|-)/, 'm');
    q = q.replace(/^hdim7?/, 'm7b5');
    return {root, q, bass, iv, tones: iv.map(([, f]) => simple(root + f)), text: name(root) + q + (bass === null ? '' : '/' + name(bass))};
  }
  // Root position (or an inversion), set in the middle of the bass staff.
  function voice(c, inv = 0) {
    let r = pc(c.root); while (r < 41) r += 12;
    const top = c.iv[c.iv.length - 1][0]; if (r + top > 65 && r - 12 >= 36) r -= 12;
    let v = c.iv.map(([s, f]) => { const g = simple(c.root + f); return [r + s, g]; });
    if (c.bass !== null) {
      let b = pc(c.bass); while (b < 40) b += 12; while (b > 51) b -= 12;
      v = v.filter(p => pc(p[1]) !== pc(c.bass)).map(p => { let m = p[0]; while (m <= b) m += 12; while (m - 12 > b) m -= 12; return [m, p[1]]; });
      v.unshift([b, c.bass]); v.sort((x, y) => x[0] - y[0]);
    }
    else for (let i = 0; i < Math.min(inv, v.length - 1); i++) { const p = v.shift(); v.push([p[0] + 12, p[1]]); v.sort((x, y) => x[0] - y[0]); }
    return v;
  }
  const beatOf = t => t[1] === 8 && t[0] % 3 === 0 ? 36 : 96 / t[1];
  const barOf = t => t[0] * 96 / t[1];
  // One chord over d ticks, as notes {t,d,p}
  function pattern(c, how, t, d, time, inv) {
    const v = voice(c, inv), out = [], beat = beatOf(time);
    if (how === 'block') return [{t, d, p: v}];
    const low = v[0];
    if (how === 'root') return [{t, d, p: [low]}];
    if (how === 'oct') return [{t, d, p: low[0] - 12 >= 28 ? [[low[0] - 12, low[1]], low] : [low, [low[0] + 12, low[1]]]}];
    if (how === 'pulse') { for (let x = 0; x < d; x += beat) out.push({t: t + x, d: Math.min(beat, d - x), p: v}); return out; }
    const n = v.length, mid = v.slice(0, 4);
    let seq = how === 'alb'
      ? (beat === 36 ? [v[0], v[1] || v[0], v[Math.min(2, n - 1)]] : [v[0], v[Math.min(2, n - 1)], v[1] || v[0], v[Math.min(2, n - 1)]])
      : (() => { const up = n > 3 ? mid : [...v, [low[0] + 12, low[1]]]; return [...up, ...up.slice(1, -1).reverse()]; })();
    for (let x = 0, i = 0; x < d; x += 12, i++) out.push({t: t + x, d: Math.min(12, d - x), p: [seq[i % seq.length]]});
    return out;
  }
  // "C | Am F | G7" to [{c, t, d}] from tick t
  function progression(str, key, time, t, len) {
    const bar = barOf(time), beat = beatOf(time), out = [], bad = [];
    const L = {bar, half: Math.max(beat, Math.floor(bar / 2 / beat) * beat), beat}[len];
    const put = (w, a, d) => { if (w === '%') { const p = out[out.length - 1]; if (p) out.push({...p, t: a, d}); return; } const c = parse(w, key); c ? out.push({c, t: a, d}) : bad.push(w); };
    if (str.includes('|')) {
      let a = Math.floor(t / bar) * bar;
      for (const b of str.replace(/^\s*\|+|\|+\s*$/g, '').split(/\|+/)) {
        const w = b.trim().split(/\s+/).filter(Boolean), n = w.length, beats = bar / beat;
        if (n > beats) { bad.push(b.trim()); continue; }
        w.forEach((x, i) => { const s = Math.ceil(i * beats / n) * beat, e = Math.ceil((i + 1) * beats / n) * beat; put(x, a + s, e - s); });
        a += bar;
      }
    } else for (const w of str.trim().split(/[\s,]+/).filter(Boolean)) { put(w, t, L); t += L; }
    return {out, bad};
  }
  const NUM = {0:'I',1:'V',2:'II',3:'VI',4:'III',5:'VII','-1':'IV','-2':'♭VII','-3':'♭III','-4':'♭VI','-5':'♭II',6:'♯IV',7:'♯I','-6':'♭V',8:'♯V',9:'♯II'};
  function numeral(text, key) {
    const c = parse(text, key); if (!c) return text;
    let d = c.root - tonic(key); while (d > 9) d -= 12; while (d < -6) d += 12;
    let n = NUM[d]; if (key.minor && d < -1 && d > -5) n = n.slice(1);
    const min = c.iv.some(i => i[0] === 3) && !c.iv.some(i => i[0] === 4), q = c.q.replace(/^m(?!aj)/, '');
    if (min) n = n.replace(/[IV]+/, x => x.toLowerCase());
    return n + pretty(q.replace(/^dim/, '°').replace(/^7b5/, 'ø7')) + (c.bass === null ? '' : '/' + pretty(name(c.bass)));
  }

  // ---------- transposing ----------
  // Shift on the circle of fifths for n semitones that leaves the key with the fewest accidentals.
  const shift = (n, key) => { let f = mod(n * 7, 12); if (Math.abs(key + f - 12) < Math.abs(key + f)) f -= 12; return f; };
  const moveChord = (text, df) => { const c = parse(text, {f: 0}); if (!c) return text; return name(simple(c.root + df)) + c.q + (c.bass === null ? '' : '/' + name(simple(c.bass + df))); };
  // opt: {n, df, a, b, staves, key:true to move the signature}. Returns false when a note would leave the keyboard.
  function transpose(S, {n, df, a = 0, b = Infinity, staves = [0, 1], key = false}) {
    const hit = x => x.t >= a && x.t < b, ns = staves.flatMap(s => S.staves[s].filter(hit));
    if (ns.some(x => x.p.some(([m]) => m + n < 21 || m + n > 108))) return false;
    for (const x of ns) x.p = x.p.map(([m, f, h]) => h ? [m + n, simple(f + df), 1] : [m + n, simple(f + df)]);
    if (staves.includes(1)) for (const c of S.chords) if (hit(c)) c.text = moveChord(c.text, df);
    if (key) S.key.f += df;
    return true;
  }

  // ---------- rhythm ----------
  const DUR = {144:['w',1],96:['w',0],72:['h',1],48:['h',0],36:['q',1],24:['q',0],18:['8',1],12:['8',0],9:['16',1],6:['16',0],3:['32',0]};
  const DK = Object.keys(DUR).map(Number).sort((a, b) => b - a);
  // Splits [a,b) inside a bar into lengths that notation can show.
  function split(a, b, time, rest) {
    const beat = beatOf(time), bar = barOf(time), out = [];
    if (rest && a === 0 && b === bar) return [[0, bar]];
    while (a < b) {
      const r = b - a, on = a % beat === 0; let d;
      if (rest) d = DK.find(x => x <= r && (on ? (x % beat === 0 || x < beat) && (!DUR[x][1] || beat === 36) && (x <= beat || a % x === 0) : x <= beat - a % beat && !DUR[x][1] && a % x === 0));
      else if (on) d = DUR[r] ? r : DK.find(x => x <= r && x % beat === 0) || DK.find(x => x <= r);
      else { const g = beat - a % beat; d = r <= g ? (DUR[r] ? r : DK.find(x => x <= r)) : (beat === 24 && a % 12 === 0 && r === 24) ? 24 : DK.find(x => x <= g); }
      out.push([a, d]); a += d;
    }
    return out;
  }
  // Triplets are found from where notes start and end: a beat with an edge off the 3-tick grid is a
  // triplet (unit 8) or sextuplet (unit 4); two beats split only at thirds are a quarter triplet (unit 16).
  const TDUR = {32:['h',0],16:['q',0],12:['8',1],8:['8',0],4:['16',0]};
  function groups(ns, A, bar) {
    const E = [...new Set(ns.flatMap(n => [n.t - A, n.t + n.d - A]))].filter(x => x > 0 && x < bar), out = [];
    for (let g = 0; g < bar; g += 24) {
      const two = E.filter(x => x > g && x < g + 48), one = two.filter(x => x < g + 24);
      if (g + 48 <= bar && two.length && two.every(x => (x - g) % 16 === 0)) { out.push({a: g, b: g + 48, u: 16, num: 3, of: 2, base: 'q'}); g += 24; }
      else if (one.some(x => x % 3)) { const u = one.every(x => (x - g) % 8 === 0) ? 8 : 4; out.push({a: g, b: g + 24, u, num: u === 8 ? 3 : 6, of: u === 8 ? 2 : 4, base: u === 8 ? '8' : '16'}); }
    }
    return out;
  }
  function splitT(a, b, g, rest) {
    const out = [];
    while (a < b) { const r = b - a, d = rest ? (g.u === 4 && r >= 8 && a % 8 === 0 ? 8 : g.u) : [32, 16, 12, 8, 4].find(x => x <= r && x % g.u === 0); out.push([a, d, g]); a += d; }
    return out;
  }
  const hasTrip = S => S.staves.flat().some(n => n.t % 3 || n.d % 3);
  // Moves stray edges inside a triplet beat onto the triplet grid.
  function tidy(S) {
    if (!hasTrip(S)) return;
    S.staves = S.staves.map(s => {
      const T = new Set(s.flatMap(n => [n.t, n.t + n.d]).filter(x => x % 3).map(x => Math.floor(x / 24)));
      const snap = x => x % 24 && T.has(Math.floor(x / 24)) ? Math.round(x / 4) * 4 : x;
      return s.map(n => { const t = snap(n.t); return {...n, t, d: snap(n.t + n.d) - t}; }).filter(n => n.d > 0);
    });
  }
  const DYN = {pp:.32,p:.45,mp:.58,mf:.72,f:.88,ff:1};
  const loud = (S, t) => { let v = .75; for (const x of S.dyn || []) if (x.t <= t) v = DYN[x.v]; return v; };
  // Notes and rests of one hand in one bar: {t, d, n, from, to, tup}; from/to mark ties.
  function segs(S, st, i) {
    const bar = barOf(S.time), A = i * bar, B = A + bar, out = [], G = groups(S.staves[st].filter(n => n.t < B && n.t + n.d > A), A, bar); let at = A;
    const parts = (a, b, rest) => {
      const o = [];
      while (a < b) { const g = G.find(g => a >= g.a && a < g.b), nx = G.find(g => g.a > a), e = Math.min(b, g ? g.b : nx ? nx.a : b); o.push(...(g ? splitT(a, e, g, rest) : split(a, e, S.time, rest))); a = e; }
      return o;
    };
    const add = (a, b, n) => { for (const [x, d, tup] of parts(a - A, b - A, !n)) out.push({t: A + x, d, n, tup, from: !!n && A + x > n.t, to: !!n && A + x + d < n.t + n.d}); };
    for (const n of S.staves[st]) {
      if (n.t + n.d <= A || n.t >= B) continue;
      const a = Math.max(A, n.t), b = Math.min(B, n.t + n.d);
      if (a > at) add(at, a, null); add(a, b, n); at = b;
    }
    if (at < B) add(at, B, null);
    return out;
  }
  // A pitch [midi, fifths, 1] is held over from the note just before it, so one part of a chord can
  // sustain while another moves. These find the two ends of such a tie.
  const near = (S, st, n, d) => S.staves[st][S.staves[st].indexOf(n) + d];
  const heldIn = (S, st, n, p) => { const b = p[2] && near(S, st, n, -1); return !!b && b.t + b.d === n.t && b.p.some(q => q[0] === p[0]); };
  const heldOut = (S, st, n, p) => { const a = near(S, st, n, 1), q = a && a.t === n.t + n.d && a.p.find(q => q[0] === p[0]); return !!q && !!q[2]; };
  // Every key press, held notes joined: {t, d, m, st}
  const presses = S => S.staves.flatMap((s, st) => s.flatMap(n => n.p.filter(p => !heldIn(S, st, n, p)).map(p => {
    let d = n.d, x = n; while (heldOut(S, st, x, p)) { x = near(S, st, x, 1); d += x.d; } return {t: n.t, d, m: p[0], st};
  })));
  const bars = S => Math.max(S.len, Math.ceil(Math.max(0, ...S.staves.flat().map(n => n.t + n.d), ...S.chords.map(c => c.t + 1)) / barOf(S.time)));
  // Clears [a,b) in one hand, shortening a note that runs into it.
  const carve = (S, st, a, b) => { S.staves[st] = S.staves[st].filter(n => { if (n.t >= a && n.t < b) return false; if (n.t < a && n.t + n.d > a) n.d = a - n.t; return true; }); };
  const put = (S, st, n) => { carve(S, st, n.t, n.t + n.d); S.staves[st].push(n); S.staves[st].sort((x, y) => x.t - y.t); };

  // ---------- hymns and chord sheets ----------
  // Unpacks one entry of hymns.json into a score.
  function hymn(h) {
    const notes = s => s.split(' ').map(x => { const [a, p] = x.split(':'), [t, d] = a.split(',').map(Number); return {t, d, p: p.split(',').map(q => q.split('/').map(Number))}; });
    const pairs = s => s.split('|').map(x => { const i = x.indexOf(':'); return [+x.slice(0, i), x.slice(i + 1)]; });
    return {title: h.title, by: h.by, key: {f: h.f, minor: false}, time: h.time, tempo: h.tempo, len: 1, staves: [notes(h.r), notes(h.l)],
      chords: h.ch.split(' ').map(x => { const [t, text] = x.split(':'); return {t: +t, text}; }), dyn: [], words: h.w.map(pairs)};
  }
  // Verses as lines of [chord, syllable] for a chord sheet. A new line starts at a capital after a few syllables.
  function sheet(S) {
    const all = S.staves[0].map(n => n.t), used = Math.max(0, ...S.staves.flat().map(n => n.t + n.d));
    return S.words.map((v, k) => {
      const lines = [[]]; let n = 0;
      v.forEach(([t, w], i) => {
        const prev = i ? v[i - 1] : null, next = v[i + 1], from = i ? t : 0;
        // a jump over notes with no words of their own means a refrain printed with verse 1
        const to = next ? next[0] : k ? Math.min(used, t + 96) : used;
        if (prev && !prev[1].endsWith('-') && n >= 4 && /^[^a-z]*[A-ZÀ-Þ]/.test(w) && (/[,;:.!?]["'”’)]*$/.test(prev[1]) || (n >= 4 && !/^(I|I'm|I'll|I've|God|Lord|Jesus|He|His|Him|Thee|Thy|Thou|Thine|Christ|Saviou?r|King|Spirit|Father|Son|Lamb|Holy|Ghost|Heav)/.test(w)))) { lines.push([]); n = 0; }
        const cs = S.chords.filter(c => c.t >= from && c.t < to).map(c => c.text); n++;
        lines[lines.length - 1].push([cs.join(' '), w]);
      });
      return lines;
    });
  }

  // ---------- files ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const XT = {w:'whole',h:'half',q:'quarter',8:'eighth',16:'16th',32:'32nd'};
  const KIND = {'':'major',m:'minor',7:'dominant',maj7:'major-seventh',M7:'major-seventh',m7:'minor-seventh',dim:'diminished',dim7:'diminished-seventh',aug:'augmented','+':'augmented',m7b5:'half-diminished',6:'major-sixth',m6:'minor-sixth',9:'dominant-ninth',maj9:'major-ninth',m9:'minor-ninth',sus4:'suspended-fourth',sus:'suspended-fourth',sus2:'suspended-second',5:'power'};
  function musicxml(S) {
    const bar = barOf(S.time), N = bars(S); let o = '';
    for (let i = 0; i < N; i++) {
      o += `<measure number="${i + 1}">`;
      if (!i) o += `<attributes><divisions>24</divisions><key><fifths>${S.key.f}</fifths><mode>${S.key.minor ? 'minor' : 'major'}</mode></key><time><beats>${S.time[0]}</beats><beat-type>${S.time[1]}</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><sound tempo="${S.tempo * beatOf(S.time) / 24}"/></direction>`;
      for (const x of (S.dyn || []).filter(x => Math.floor(x.t / bar) === i)) o += `<direction placement="below"><direction-type><dynamics><${x.v}/></dynamics></direction-type><offset>${x.t - i * bar}</offset><staff>1</staff></direction>`;
      for (const c of S.chords.filter(c => Math.floor(c.t / bar) === i)) {
        const p = parse(c.text, S.key); if (!p) continue;
        const rt = (k, f) => `<${k}-step>${letter(f)}</${k}-step>${alter(f) ? `<${k}-alter>${alter(f)}</${k}-alter>` : ''}`;
        o += `<harmony><root>${rt('root', p.root)}</root><kind text="${esc(p.q)}">${KIND[p.q] || 'other'}</kind>${p.bass === null ? '' : `<bass>${rt('bass', p.bass)}</bass>`}<offset>${c.t - i * bar}</offset></harmony>`;
      }
      for (const st of [0, 1]) {
        if (st) o += `<backup><duration>${bar}</duration></backup>`;
        for (const g of segs(S, st, i)) {
          const u = g.tup, a = g.t - i * bar, [ty, dot] = (u ? TDUR : DUR)[g.d] || ['w', 0],
            tm = u ? `<time-modification><actual-notes>${u.num}</actual-notes><normal-notes>${u.of}</normal-notes><normal-type>${XT[u.base]}</normal-type></time-modification>` : '',
            tn = u ? (a === u.a ? '<tuplet type="start" bracket="yes"/>' : '') + (a + g.d === u.b ? '<tuplet type="stop"/>' : '') : '', tail = `<voice>${st + 1}</voice>`, whole = !g.n && g.d === bar;
          const len = `<type>${XT[ty]}</type>${dot ? '<dot/>' : ''}`, note = x => x ? `<notations>${x}</notations>` : '';
          if (!g.n) o += `<note><rest${whole ? ' measure="yes"' : ''}/><duration>${g.d}</duration>${tail}${whole ? '' : len + tm}<staff>${st + 1}</staff>${note(tn)}</note>`;
          else g.n.p.forEach((p, k) => {
            const T = [(g.from || heldIn(S, st, g.n, p)) && 'stop', (g.to || heldOut(S, st, g.n, p)) && 'start'].filter(Boolean), sung = st || k || g.from ? '' : (S.words || []).map((v, j) => { const i = v.findIndex(x => x[0] === g.t); if (i < 0) return ''; const w = v[i][1], cut = w.endsWith('-'), was = i && v[i - 1][1].endsWith('-'); return `<lyric number="${j + 1}"><syllabic>${cut ? was ? 'middle' : 'begin' : was ? 'end' : 'single'}</syllabic><text>${esc(cut ? w.slice(0, -1) : w)}</text></lyric>`; }).join('');
            o += `<note>${k ? '<chord/>' : ''}<pitch><step>${letter(p[1])}</step>${alter(p[1]) ? `<alter>${alter(p[1])}</alter>` : ''}<octave>${oct(p)}</octave></pitch><duration>${g.d}</duration>${T.map(x => `<tie type="${x}"/>`).join('')}${tail}${len}${tm}<staff>${st + 1}</staff>${note(T.map(x => `<tied type="${x}"/>`).join('') + (k ? '' : tn))}${sung}</note>`;
          });
        }
      }
      o += '</measure>';
    }
    return `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd"><score-partwise version="4.0"><work><work-title>${esc(S.title)}</work-title></work><identification><creator type="composer">${esc(S.by)}</creator></identification><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${o}</part></score-partwise>`;
  }
  function midi(S) {
    const ev = [], u32 = n => [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255], us = Math.round(6e7 / (S.tempo * beatOf(S.time) / 24));
    for (const {t, d, m, st} of presses(S)) ev.push([t, 1, 0x90 | st, m, Math.round(loud(S, t) * 112)], [t + d, 0, 0x80 | st, m, 0]);
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const vl = n => { const o = [n & 127]; while (n >>= 7) o.unshift(n & 127 | 128); return o; };
    const tr = [0, 255, 81, 3, us >> 16, us >> 8 & 255, us & 255, 0, 255, 88, 4, S.time[0], Math.log2(S.time[1]), 24, 8]; let at = 0;
    for (const [t, , a, b, c] of ev) { tr.push(...vl((t - at) * 20), a, b, c); at = t; }
    tr.push(0, 255, 47, 0);
    return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,...u32(tr.length),...tr]);
  }
  const bytes = x => typeof x === 'string' ? new TextEncoder().encode(x) : x;
  function join(parts) { const p = parts.map(bytes), o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; }
  function zip(files) {                                             // stored, no compression
    const T = Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
    const crc = b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
    const le = (...a) => new Uint8Array(a.flatMap(([v, n]) => Array.from({length: n}, (_, i) => v >>> 8 * i & 255)));
    const loc = [], cen = []; let at = 0;
    for (const [nm, d] of files) {
      const b = bytes(d), n = bytes(nm), mid = [[20,2],[2048,2],[0,2],[0,2],[33,2],[crc(b),4],[b.length,4],[b.length,4],[n.length,2],[0,2]];
      const h = join([le([0x04034b50,4], ...mid), n, b]);
      cen.push(le([0x02014b50,4],[20,2], ...mid, [0,2],[0,2],[0,2],[0,4],[at,4]), n); loc.push(h); at += h.length;
    }
    const c = join(cen);
    return join([...loc, c, le([0x06054b50,4],[0,4],[files.length,2],[files.length,2],[c.length,4],[at,4],[0,2])]);
  }
  function pdf(pages) {                                             // [{jpg, w, h}] to A4 pages
    const parts = ['%PDF-1.4\n'], off = []; let at = parts[0].length;
    const obj = (...x) => { const b = join([`${off.length + 1} 0 obj\n`, ...x, '\nendobj\n']); off.push(at); at += b.length; parts.push(b); };
    obj('<</Type/Catalog/Pages 2 0 R>>');
    obj(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`);
    pages.forEach((p, i) => {
      const n = 3 + i * 3, c = 'q 595 0 0 842 0 0 cm /I Do Q';
      obj(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`);
      obj(`<</Length ${c.length}>>stream\n${c}\nendstream`);
      obj(`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpg.length}>>stream\n`, p.jpg, '\nendstream');
    });
    parts.push(`xref\n0 ${off.length + 1}\n0000000000 65535 f \n${off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${off.length + 1}/Root 1 0 R>>\nstartxref\n${at}\n%%EOF`);
    return join(parts);
  }
  return {letter, alter, name, pretty, oct, line, spell, simple, inKey, tonic, parse, voice, pattern, progression, numeral, shift, transpose, moveChord, beatOf, barOf, DUR, TDUR, DYN, loud, tidy, hasTrip, hymn, sheet, heldIn, heldOut, presses, split, segs, bars, carve, put, musicxml, midi, zip, pdf, mod, STEP};
})();
if (typeof module !== 'undefined') module.exports = Music;
