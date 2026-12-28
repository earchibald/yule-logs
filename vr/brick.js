/* brick.js: the toy brick fire as a room to sit in. Needs vr.js.
   The fire is the page's own: its scripts run unchanged in a background worker. The flat page works out the light of the
   fireplace for one fixed camera, so here it is worked out again for every side of every piece, to be right from any seat.
   New are the pieces the flat picture never shows: the flue, the ends of the hearth and mantel, and the rest of the room.
   Lengths are LDU, 20 to a stud. A stud is 24 mm here, three times its real size, so the fireplace is as big as a real one. */
var Yule = globalThis.Yule || (globalThis.Yule = {});
{
  const NL = 7, FACE = 56, STILL = 76, PIECE = 64, V = () => Yule.vr;      // bytes for one side, one still round piece, one moving piece

  /* ---------------------------------------------------------------- in the background worker */
  function background() {
    const Y = globalThis.Yule, { C, KINDS, STRIDE, Q } = Y.bricks, hash = Y.hash, log = Object.values(Y.logs)[0];
    const OX = 520, BACK = -420, SIDE = 1620, END = 2400, FLOOR = -56, CEIL = 1872, NL = 7, FACE = 56, STILL = 76, PIECE = 64;
    const byte = v => v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255), N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], UV = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]];
    let F;

    /* ---- what is solid around the fireplace, in cells of 10 by 8 by 10. 1: stone, 2: grate and logs, 4: air that joins the room */
    const X0 = -880, Y0 = -72, Z0 = -480, NX = 176, NY = 243, NZ = 72, cell = new Uint8Array(NX * NY * NZ);
    const at = (x, y, z) => { const i = Math.floor((x - X0) / 10), j = Math.floor((y - Y0) / 8), k = Math.floor((z - Z0) / 10); return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : i + NX * (j + NY * k); };
    const open = (x, y, z) => { const i = at(x, y, z); return i < 0 ? y > FLOOR && y < CEIL && z > 0 && Math.abs(x) < SIDE && z < END : cell[i] & 4; };
    function fill(b, bit) { const lo = (v, h, o, s) => Math.max(0, Math.ceil((v - h - o) / s - .5)), hi = (v, h, o, s, n) => Math.min(n, Math.ceil((v + h - o) / s - .5)); const [x, y, z] = b.p, [a, c, d] = b.h;
      for (let k = lo(z, d, Z0, 10), K = hi(z, d, Z0, 10, NZ); k < K; k++) for (let j = lo(y, c, Y0, 8), J = hi(y, c, Y0, 8, NY); j < J; j++) for (let i = lo(x, a, X0, 10), I = hi(x, a, X0, 10, NX); i < I; i++) cell[i + NX * (j + NY * k)] |= bit; }
    function flood(x, y, z) { const q = [at(x, y, z)], S = [1, -1, NX, -NX, NX * NY, -NX * NY]; cell[q[0]] |= 4; while (q.length) { const c = q.pop(), i = c % NX, j = (c / NX | 0) % NY, k = c / (NX * NY) | 0; for (let d = 0; d < 6; d++) { const e = c + S[d]; if ((d === 0 ? i < NX - 1 : d === 1 ? i : d === 2 ? j < NY - 1 : d === 3 ? j : d === 4 ? k < NZ - 1 : k) && !(cell[e] & 5)) { cell[e] |= 4; q.push(e); } } } }
    /* does a line from o meet anything? It walks from cell to cell. from: how far along to begin looking */
    function hit(ox, oy, oz, dx, dy, dz, len, bits, from) {
      let x = (ox - X0) / 10, y = (oy - Y0) / 8, z = (oz - Z0) / 10; const vx = dx / 10, vy = dy / 8, vz = dz / 10; let i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), t = 0; const sx = vx > 0 ? 1 : -1, sy = vy > 0 ? 1 : -1, sz = vz > 0 ? 1 : -1, ax = Math.abs(1 / vx), ay = Math.abs(1 / vy), az = Math.abs(1 / vz);
      let tx = (sx > 0 ? i + 1 - x : x - i) * ax, ty = (sy > 0 ? j + 1 - y : y - j) * ay, tz = (sz > 0 ? k + 1 - z : z - k) * az; if (!(tx >= 0)) tx = Infinity; if (!(ty >= 0)) ty = Infinity; if (!(tz >= 0)) tz = Infinity;
      while (t < len) { if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return false; if (t >= from && cell[i + NX * (j + NY * k)] & bits) return true; if (tx < ty && tx < tz) { t = tx; tx += ax; i += sx; } else if (ty < tz) { t = ty; ty += ay; j += sy; } else { t = tz; tz += az; k += sz; } } return false;
    }

    /* ---- the light that reaches one spot: how much of each of the seven lamps, how open it is, and what the hearth throws back */
    let lamps; const HEMI = Array.from({ length: 10 }, (_, i) => { const u = (i + .5) / 10, a = i * 2.39996, r = Math.sqrt(u); return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]; });
    function light(p, d, n, near, out, o, step) {              // d: which way, 0 to 5, or -1 for any other way
      const x = p[0] + n[0] * 3, y = p[1] + n[1] * 3, z = p[2] + n[2] * 3, m = near || d === 2 ? 3 : 1;
      for (let l = 0; l < NL; l++) { let s = 0; for (let q = 0; q < m; q++) { const L = lamps[l][m > 1 ? q : 1], dx = x - L[0], dy = y - L[1], dz = z - L[2], r = Math.hypot(dx, dy, dz); if (-(dx * n[0] + dy * n[1] + dz * n[2]) / r < -.08) continue; if (!hit(L[0], L[1], L[2], dx / r, dy / r, dz / r, r - 1, 3, 24)) s++; } out[o + l * step] = byte(s / m); }
      let free = 0; if (at(x, y, z) < 0) free = 1; else { const a = Math.abs(n[1]) > .7 ? [1, 0, 0] : [0, 1, 0], u = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], k = Math.hypot(...u); for (let i = 0; i < 3; i++) u[i] /= k; const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; for (const h of HEMI) if (!hit(x, y, z, u[0] * h[0] + v[0] * h[1] + n[0] * h[2], u[1] * h[0] + v[1] * h[1] + n[1] * h[2], u[2] * h[0] + v[2] * h[1] + n[2] * h[2], 100, 1, 0)) free += .1; }
      let b = 0; for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { const dx = (i - 3.5) / 4 * OX - p[0], dy = 2 - p[1], dz = BACK + (k + .5) / 3 * (230 - BACK) - p[2], r = Math.hypot(dx, dy, dz) + .01, c = (dx * n[0] + dy * n[1] + dz * n[2]) / r; if (c > 0) b += c * Math.max(0, -dy / r + .12) / (1 + r * r / (23000 * (1 + r / 900))); }
      out[o + 7 * step] = byte(.22 + .78 * free); out[o + 8 * step] = byte(Math.sqrt(Math.min(1, b / 24 * 1.9 + (Math.abs(p[0]) < OX + 1 && p[2] < 1 ? .075 : 0))));
    }

    /* ---- the pieces that never move. From the page's own room, and what a person in the room can see besides */
    function boxes(pile) { const a = pile.a[0], o = []; for (let i = 0; i < pile.n[0]; i++) { const s = i * STRIDE, h = [0, 0, 0], q = [a[s + 8], a[s + 9], a[s + 10], a[s + 11]]; for (let k = 0; k < 3; k++) { const v = Q.rot(q, k === 0 ? a[s + 4] : 0, k === 1 ? a[s + 5] : 0, k === 2 ? a[s + 6] : 0); for (let m = 0; m < 3; m++) h[m] += Math.abs(v[m]); } o.push({ p: [a[s], a[s + 1], a[s + 2]], h, c: [a[s + 12], a[s + 13], a[s + 14]] }); } return o; }
    function extra(look) {
      const o = [], tint = (c, i, j) => { const k = .88 + hash(i, j, 5) * .24; return C[c].rgb.map(v => v * k); }, put = (x, y, z, a, b, c, col, k = x) => o.push({ p: [x, y, z], h: [a, b, c], c: tint(col, k | 0, y + z | 0) });
      const row = (a, b, y, f) => { let x = a, i = 0; const odd = (y / 24 | 0) & 1; while (x < b - 1) { const w = Math.min(b - x, !i++ && odd ? 40 : 80); f(x + w / 2, w / 2); x += w; } }, dark = (i, j) => hash(i | 0, j | 0, 9) < .8 ? 'Black' : 'Dark Brown', wall = (i, j) => { const L = look.wall; return L[hash(i | 0, j | 0, 3) < .75 ? 0 : 1][0]; };
      for (let y = 696; y < 1104; y += 24) { row(-OX, OX, y, (x, w) => put(x, y + 12, BACK - 10, w, 12, 10, dark(x, y))); for (const s of [-1, 1]) row(BACK, 0, y, (z, w) => put(s * (OX + 10), y + 12, z, 10, 12, w, dark(z, y), z)); }     // the flue
      for (let x = -OX; x < OX; x += 80) for (let z = BACK; z < 0; z += 20) put(x + 40, 1108, z + 10, 40, 4, 10, 'Black', x + z);
      for (const s of [-1, 1]) {
        for (const y of [-56, -32]) row(0, 200, y, (z, w) => put(s * 830, y + 12, z, 10, 12, w, wall(z, y), z));                    // the ends of the hearth
        put(s * 790, 796, 26, 10, 12, 26, 'Dark Brown'); for (let x = 780; x < SIDE; x += 160) { const w = Math.min(160, SIDE - x) / 2; put(s * (x + w), FLOOR + 10, 4, w, 10, 4, 'Dark Brown'); }   // the ends of the beam, and a skirting
      } return o;
    }
    const panel = y => y < 456 ? 'Reddish Brown' : y < 480 ? 'Dark Brown' : '';    // wood on the lower part of the walls, with a rail
    /* the sides of the room that the flat page has no use for: [centre, which way, half its size, color] */
    function room(look) {
      const o = [], paint = look.room[0], tint = (c, i, j) => { const k = .88 + hash(i, j, 6) * .24; return C[c].rgb.map(v => v * k); };
      const wall = (d, a, b, spot) => { for (let y = -48, j = 0; y < CEIL; y += 24, j++) { let x = a, i = 0; while (x < b - 1) { const w = Math.min(b - x, i ? hash(i, j, d) < .5 ? 160 : 80 : [160, 80, 40, 80][j & 3]); o.push([spot(x + w / 2, y + 12), d, [w / 2, 12], tint(panel(y) || paint, i++ + d * 99, j)]); x += w; } } for (let x = a; x < b - 1; x += 160) { const w = Math.min(160, b - x), p = spot(x + w / 2, FLOOR + 10); p[d >> 1] += N[d][d >> 1] * 8; o.push([p, d, [w / 2, 10], tint('Dark Brown', x, d)]); const t = spot(x + w / 2, FLOOR + 20); t[d >> 1] += N[d][d >> 1] * 4; o.push([t, 2, d < 2 ? [4, w / 2] : [w / 2, 4], tint('Dark Brown', x, d)]); } };
      wall(1, 0, END, (z, y) => [SIDE, y, z]); wall(0, 0, END, (z, y) => [-SIDE, y, z]); wall(5, -SIDE, SIDE, (x, y) => [x, y, END]);
      for (let k = 0; 20 * k < END; k++) { const a = -1700 + (k * 60) % 160; if (a > -SIDE) o.push([[(a - SIDE) / 2, FLOOR, 10 + k * 20], 2, [(a + SIDE) / 2, 10], tint('Reddish Brown', a, k)]); }
      for (let k = 88; 20 * k < END; k++) for (let x = -1700 + (k * 60) % 160; x < 1700; x += 160) o.push([[x + 80, FLOOR, 10 + k * 20], 2, [80, 10], tint(hash(x, k, 2) < .3 ? 'Dark Brown' : 'Reddish Brown', x, k)]);
      for (let z = 0; z < END; z += 40) { const beam = z % 480 === 240; for (let x = -SIDE + (z / 40 & 1 ? -40 : 0); x < SIDE; x += 80) { const a = Math.max(-SIDE, x), b = Math.min(SIDE, x + 80); o.push([[(a + b) / 2, beam ? CEIL - 24 : CEIL, z + 20], 3, [(b - a) / 2, 20], tint(beam ? 'Dark Brown' : 'Tan', x, z)]); if (beam) for (const s of [4, 5]) o.push([[(a + b) / 2, CEIL - 12, z + 20 + (s === 4 ? 20 : -20)], s, [(b - a) / 2, 12], tint('Dark Brown', x, z)]); } }
      return o;
    }
    function packFaces(list) {
      const buf = new ArrayBuffer(list.length * FACE), f = new Float32Array(buf), h = new Uint16Array(buf), b = new Uint8Array(buf); list.forEach(([p, d, s, c], i) => { const at = i * FACE, [u, v] = UV[d], n = N[d], near = Math.abs(p[0]) < 900 && p[2] < 260; for (let k = 0; k < 3; k++) { f[at / 4 + k] = p[k]; b[at + 16 + k] = byte(Math.sqrt(c[k])); } h[at / 2 + 6] = Math.round(s[0]); h[at / 2 + 7] = Math.round(s[1]); b[at + 19] = d;
        for (let q = 0; q < 4; q++) { const e = [...p]; e[u] += (q & 1 ? 1 : -1) * Math.max(0, s[0] - 3); e[v] += (q & 2 ? 1 : -1) * Math.max(0, s[1] - 3); light(e, d, n, near, b, at + 20 + q, 4); } }); return buf; }

    function build(look) {
      const R = F.room, all = [...boxes(R.still), ...extra(look)]; const back = [];
      for (const b of all) { const x = Math.abs(b.p[0]), h = b.h[0]; if (b.p[2] === 20 && b.h[2] === 10 && b.p[1] !== 708 && (b.p[1] < 672 && x - h < 521 && x > OX || x + h > 779 && x < 780)) { b.p[2] = 10; back.push(b); } }   // bricks at a corner stand flush, or there would be a hole behind them
      for (const b of all) { if (Math.abs(b.p[0]) > 780 && b.p[2] === -10 && panel(b.p[1] - 12)) { const t = .88 + hash(b.p[0] | 0, b.p[1] | 0, 7) * .24; b.c = C[panel(b.p[1] - 12)].rgb.map(v => v * t); } fill(b, 1); } flood(0, 500, 200); for (const p of [R.grate, F.solid]) for (const b of boxes(p)) fill(b, 2);
      const r = Y.rng(F.seed + ':light'); lamps = F.lights.map(l => [0, 1, 2].map(i => l.p.map((v, a) => v + l.j[a] * (a === 0 ? (i + r()) / 1.5 - 1 : r() * 2 - 1) * .8)));
      const near = [], groups = [near, [], [], [], [], [], []];
      for (const b of all) for (let d = 0; d < 6; d++) { const n = N[d], [u, v] = UV[d], w = d >> 1, p = [...b.p]; p[w] += n[w] * b.h[w]; const su = b.h[u], sv = b.h[v], cu = u === 1 ? 8 : 10, cv = v === 1 ? 8 : 10; let seen = false; for (let i = cu / 2 - su; i < su && !seen; i += cu) for (let j = cv / 2 - sv; j < sv; j += cv) { const e = [...p]; e[u] += i; e[v] += j; e[w] += n[w] * .5; if (open(...e)) { seen = true; break; } } if (seen) (Math.abs(p[0]) < 880 && p[2] < 240 ? near : groups[d + 1]).push([p, d, [su, sv], b.c]); }
      for (const f of room(look)) groups[f[1] + 1].push(f);
      const round = [[], [], []]; let still = 0; [1, 3, 6].forEach((m, g) => { const a = R.still.a[m]; for (let i = 0; i < R.still.n[m]; i++) { const s = a.subarray(i * STRIDE, i * STRIDE + STRIDE), n = Q.rot([s[8], s[9], s[10], s[11]], 0, 1, 0), e = m === 6 ? 8 : s[5] + 1; if (m === 1 && (back.some(b => Math.abs(b.p[0] - s[0]) < b.h[0] && Math.abs(b.p[1] + b.h[1] + 2 - s[1]) < 1 && s[2] === 20) || !open(s[0] + n[0] * e, s[1] + n[1] * e, s[2] + n[2] * e))) continue; round[g].push([s, n, e]); still++; } });
      const rb = new ArrayBuffer(still * STILL), rf = new Float32Array(rb), ru = new Uint8Array(rb); let i = 0; for (const g of round) for (const [s, n, e] of g) { rf.set(s, i * STILL / 4); light([s[0] + n[0] * e, s[1] + n[1] * e, s[2] + n[2] * e], -1, n, true, ru, i * STILL + 64, 1); i++; }
      return { faces: groups.map(packFaces), round: rb, rounds: [[1, round[0].length], [3, round[1].length], [6, round[2].length]] };
    }

    /* ---- messages. Moving pieces go out as the page's own 16 numbers each, solid ones first, then the flames from back to front */
    const halos = () => { const o = []; F.sheets.forEach(s => { if (s.on) for (const L of s.licks) { const u = L.age / L.life, up = Math.min(1, u / L.rise) * (u > .7 ? (1 - u) / .3 : 1), h = L.h * up; if (h > 4) o.push([s.x0 + (L.x + .5) * 20, s.y + (L.k + h * .42) * 8, s.z, h * 4.4 + L.w * 16, Math.min(1, h / 26)]); } }); return o.sort((a, b) => b[3] - a[3]).slice(0, 36).sort((a, b) => a[2] - b[2]).flat(); };
    function send(kind, spare) {
      const R = F.room, solids = [R.grate, F.bed, F.solid, F.chunkPile, F.smokePile], runs = [], need = [...solids, ...F.flames, F.sparkPile, R.lights].reduce((s, p) => { for (let m = 0; m < KINDS; m++) s += p.n[m]; return s; }, 0) * PIECE;
      const buf = spare && spare[0] && spare[0].byteLength >= need ? spare[0] : new ArrayBuffer(Math.ceil(need * 1.4 / 64) * 64 + 6400), f = new Float32Array(buf); let at = 0; const add = (piles, layer) => { for (let m = 0; m < KINDS; m++) { const from = at; for (const p of piles) { f.set(p.a[m].subarray(0, p.n[m] * STRIDE), at * STRIDE); at += p.n[m]; } if (at > from) runs.push([layer, m, from, at - from]); } };
      add(solids, 0); F.flames.forEach((p, i) => add([p], i < 3 ? .82 : .78)); add([F.sparkPile], .95); add([R.lights], .9);
      return [{ kind, n: F.n, buf, count: at, runs, want: Float32Array.from(F.want), level: F.level, halos: halos(), events: F.events.map(e => ({ ...e, x: e.x * 1.6 })), ms: F.ms }, [buf]];
    }
    onmessage = e => { const q = e.data; try {
      if (q.kind === 'make') { const t = Date.now(); F = new log.Fire(q.seed, { look: q.look, quality: 'high', tall: true });
        const P = Object.getPrototypeOf(F.logs[0]), draw = P.draw; P.draw = function (pile, now, plain) { return draw.call(this, pile, now, plain, false); }; F.tick();   // no one place to look from, so nothing is left out behind the front log
        const s = build(F.look), [m, move] = send('made'); Object.assign(m, s); m.took = Date.now() - t; postMessage(m, [...move, ...s.faces, s.round]);
      } else { const t = performance.now(); F.tick(); F.ms = performance.now() - t; const [m, move] = send('tick', q.spare); postMessage(m, move); }
    } catch (x) { postMessage({ wrong: x.message + ' ' + (x.stack || '').split('\n')[1] }); } };
  }

  /* ---------------------------------------------------------------- drawing, once for each eye
     The lamps are summed at the corners. Rounded edges and the hairline between pieces are worked out at each point, and
     fade where they would be finer than the headset can show, so that nothing crawls. */
  const LAMPS = `uniform mat4 uVP; uniform vec3 uEye,uLP[${NL}]; uniform float uLW[${NL}];
out vec4 vL; out vec3 vM;`, SUM = (vis, share) => `vec3 L=vec3(0.); float T=0.; for(int i=0;i<6;i++){ vec3 d=uLP[i]-w; float r=length(d),a=uLW[i]*${vis}/(1.+r*r/${share}); L+=d/r*a; T+=a; } vL=vec4(L,T);
 { const int i=6; vec3 d=uLP[i]-w; float r=length(d); vM=d/r*uLW[i]*${vis}/(1.+r*r/${share}); }`;
  const OUT = `vec4 show(vec3 c){ c=pow(1.-exp(-c*uExp*uDim),vec3(.4545)); return vec4(c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.,1.); }
float seam(float e,float w0,float k,float px){ return 1.-(1.-k)*min(1.,w0/px)*(1.-smoothstep(0.,max(w0,px),e)); }`;
  const FVS = `#version 300 es
precision highp float; in vec3 iP; in vec2 iH; in vec4 iC; in vec4 iV0,iV1,iV2,iV3,iV4,iV5,iV6,iA,iB; ${LAMPS}
out vec3 vW; out vec2 vU,vAB; flat out vec2 vH; flat out vec3 vC,vN,vX,vY;
void main(){ int d=int(iC.a*255.+.5); vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); vec4 k=vec4((1.-p.x)*(1.-p.y),p.x*(1.-p.y),(1.-p.x)*p.y,p.x*p.y); p=p*2.-1.;
 float s=(d&1)==1?-1.:1.; if(d<2){ vN=vec3(s,0.,0.); vX=vec3(0.,0.,1.); vY=vec3(0.,1.,0.); } else if(d<4){ vN=vec3(0.,s,0.); vX=vec3(1.,0.,0.); vY=vec3(0.,0.,1.); } else { vN=vec3(0.,0.,s); vX=vec3(1.,0.,0.); vY=vec3(0.,1.,0.); }
 vU=p*iH; vH=iH; vec3 w=iP+vX*vU.x+vY*vU.y; vW=w; vC=iC.rgb*iC.rgb; float see[7]=float[7](dot(iV0,k),dot(iV1,k),dot(iV2,k),dot(iV3,k),dot(iV4,k),dot(iV5,k),dot(iV6,k)); float b=dot(iB,k); vAB=vec2(dot(iA,k),b*b);
 ${SUM('see[i]', '(40960.*(1.+r/900.))')} gl_Position=uVP*vec4(w,1.); }`;
  const FFS = `#version 300 es
precision highp float; in vec4 vL; in vec3 vM,vW; in vec2 vU,vAB; flat in vec2 vH; flat in vec3 vC,vN,vX,vY; out vec4 o; uniform vec3 uEye,uAmb,uFire,uEmb; uniform float uExp,uDim,uBounce; ${OUT}
void main(){ vec2 d=vH-abs(vU); float e=min(d.x,d.y),px=max(length(dFdx(vW)),length(dFdy(vW))); vec2 t=clamp(1.-d/1.6,0.,1.)*min(1.,1.6/px); t=sign(vU)*t*t*.9; vec3 n=normalize(vN+vX*t.x+vY*t.y),v=normalize(uEye-vW);
 float dif=max(0.,(dot(n,vL.xyz)+.06*vL.w)/1.06),em=max(0.,dot(n,vM)),sp=pow(max(dot(n,normalize(vL.xyz/max(vL.w,1e-4)+v)),0.),42.)*vL.w*step(0.,dot(n,vL.xyz)),A=vAB.x;
 o=show(vC*seam(e,.75,.30,px)*(uFire*(dif+vAB.y*A*uBounce)+uEmb*em+uAmb*A*A)+uFire*sp*.055); }`;
  /* one shape of the page's nine, many times. still: with light worked out at the start. */
  const PVS = still => `#version 300 es
precision highp float; in vec3 aP,aN; in vec4 iP,iS,iQ,iC; ${still ? 'in vec4 iV,iW; in float iB;' : ''} ${LAMPS}
out vec3 vL0,vN,vW; out vec2 vAB; flat out vec3 vH; flat out vec4 vQ,vC; flat out vec2 vF;
vec3 rot(vec4 q,vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
void main(){ vec3 l=aP*iS.xyz; vL0=l; vN=aN; vH=iS.xyz; vQ=iQ; vC=iC; vF=vec2(iP.w,iS.w); vec3 w=iP.xyz+rot(iQ,l); vW=w;
 ${still ? 'float see[7]=float[7](iV.x,iV.y,iV.z,iV.w,iW.x,iW.y,iW.z); vAB=vec2(iW.w,iB*iB);' + SUM('see[i]', '(40960.*(1.+r/900.))') : 'vAB=vec2(1.,0.);' + SUM('1.', '40960.')} gl_Position=uVP*vec4(w,1.); }`;
  const SURF = `uniform float uShape; float gE,px; vec3 rot(vec4 q,vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
vec3 surf(){ vec3 n=vN; gE=9.; px=max(length(dFdx(vW)),length(dFdy(vW))); float k=min(1.,1.5/px);
 if(uShape<.5){ vec3 d=vH-abs(vL0)+abs(n)*50.; gE=min(d.x,min(d.y,d.z)); vec3 t=clamp(1.-d/1.5,0.,1.); n+=sign(vL0)*t*t*.9*k; }
 else if(uShape<1.5){ float r=length(vL0.xz); vec2 o=vL0.xz/max(r,.01); if(abs(n.y)>.5){ gE=vH.x-r; float t=clamp(1.-gE/1.3,0.,1.); n.xz+=o*t*t*.9*k; } else { gE=vH.y-abs(vL0.y); float t=clamp(1.-gE/1.3,0.,1.); n.y+=sign(vL0.y)*t*t*.9*k; } }
 return normalize(rot(vQ,normalize(n))); }`;
  const PFS = clear => `#version 300 es
precision highp float; in vec4 vL; in vec3 vM,vL0,vN,vW; in vec2 vAB; flat in vec3 vH; flat in vec4 vQ,vC; flat in vec2 vF; out vec4 o; uniform vec3 uEye,uAmb,uFire,uEmb; uniform vec4 uFl; uniform float uExp,uDim,uBounce,uAlpha; ${OUT} ${SURF}
void main(){ vec3 n=surf(),v=normalize(uEye-vW); float fl=mix(mix(uFl.x,uFl.y,clamp(vF.y*3.,0.,1.)),mix(uFl.z,uFl.w,clamp(vF.y*3.-2.,0.,1.)),clamp(vF.y*3.-1.,0.,1.));
${clear ? ` float nv=max(dot(n,v),0.),line=seam(gE,.9,.30,px),sp=pow(max(dot(n,normalize(vec3(-.35,.75,.62))),0.),24.),a=uAlpha; vec3 c,base=vC.rgb;
 if(uShape>3.5&&uShape<5.5){ float y=clamp(vL0.y/(uShape<4.5?76.:32.),0.,1.); gE=9.; float core=nv*nv; base*=vec3(mix(.62,1.,core),mix(.45,1.,core)*mix(2.1,.55,y),.6); }
 if(uShape>6.5){ float y=clamp(vL0.y/(uShape<7.5?67.:84.),0.,1.); gE=9.; base*=vec3(1.,mix(2.2,.8,y),.6); }
 if(vF.x>.001){ float e=smoothstep(0.,6.,gE),g=vF.x*fl,up=clamp(n.y,0.,1.); c=base*g*mix(.42,1.,e)*(.72+.28*nv)*line*(1.+.55*up)+vec3(1.,.55,.2)*sp*.13*g+vec3(1.,.8,.5)*pow(1.-nv,3.)*.06*g; }
 else { c=vC.rgb*(uAmb+uFire*(.25*vL.w+.75*max(0.,dot(n,vL.xyz)))+uEmb*max(0.,dot(n,vM)))*line*1.6+uFire*sp*.02; a=mix(.72,.5,nv); }
 o=vec4(show(c).rgb*mix(a,1.,.35),a); }`
    : ` float line=seam(gE,.8,.22,px),T=vL.w,x=clamp((dot(n,vL.xyz)/max(T,1e-4)+.22)/1.22,0.,1.),m=length(vM),y=clamp((dot(n,vM)/max(m,1e-4)+.22)/1.22,0.,1.); vec3 lit=uAmb*(.55+.45*n.y)*vAB.x*vAB.x+uFire*(T*x*x+vAB.y*vAB.x*uBounce)+uEmb*m*y*y; float sp=pow(max(dot(n,normalize(vL.xyz/max(T,1e-4)+v)),0.),38.)*T*step(0.,dot(n,vL.xyz));
 vec3 c=vC.rgb*lit*line+uFire*sp*.075; if(vC.a>.5) c+=vC.rgb*vF.x*fl*mix(.45,1.1,smoothstep(0.,5.,gE))*line; o=show(c); }`}`;
  /* a soft light around each flame, standing in for the blur of a camera */
  const HVS = `#version 300 es
in vec4 iH; in float iS; uniform mat4 uVP; uniform vec3 uEye; out vec3 vU; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 f=normalize(uEye-iH.xyz),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x); vU=vec3(p,iS); gl_Position=uVP*vec4(iH.xyz+f*iH.w*.45+(x*p.x+y*p.y)*iH.w*1.7,1.); }`, HFS = `#version 300 es
precision mediump float; in vec3 vU; uniform float uDim; out vec4 o; void main(){ float r=length(vU.xy),a=max(0.,1.-r); o=vec4(vec3(1.,.42,.11)*a*a*a*.15*vU.z*uDim,0.); }`;

  class Scene {
    constructor(gl, m) {
      this.gl = gl; const P = V().program, B = Yule.bricks, FN = ['iP', 'iH', 'iC', 'iV0', 'iV1', 'iV2', 'iV3', 'iV4', 'iV5', 'iV6', 'iA', 'iB'], PN = ['aP', 'aN', 'iP', 'iS', 'iQ', 'iC', 'iV', 'iW', 'iB'];
      this.pr = { face: P(gl, FVS, FFS, FN), still: P(gl, PVS(true), PFS(false), PN), solid: P(gl, PVS(false), PFS(false), PN), clear: P(gl, PVS(false), PFS(true), PN), halo: P(gl, HVS, HFS, ['iH', 'iS']) };
      this.bufs = []; this.vaos = []; const buf = d => { const b = gl.createBuffer(); this.bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (d) gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; }, va = () => { const v = gl.createVertexArray(); this.vaos.push(v); return v; }; this.newVa = va;
      this.mesh = B.meshes(10).map(a => ({ b: buf(a), n: a.length / 6 }));
      this.faces = m.faces.map(d => { const v = va(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, buf(d)); const A = (i, n, t, norm, o) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, FACE, o); gl.vertexAttribDivisor(i, 1); }; A(0, 3, gl.FLOAT, false, 0); A(1, 2, gl.UNSIGNED_SHORT, false, 12); A(2, 4, gl.UNSIGNED_BYTE, true, 16); for (let i = 0; i < 9; i++) A(3 + i, 4, gl.UNSIGNED_BYTE, true, 20 + i * 4); return { v, n: d.byteLength / FACE }; });
      const rb = buf(m.round); let at = 0; this.round = m.rounds.filter(r => r[1]).map(([k, n]) => { const v = this.pieces(va(), k, rb, at * STILL, STILL); for (const [i, c, o] of [[6, 4, 64], [7, 4, 68], [8, 1, 72]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.UNSIGNED_BYTE, true, STILL, at * STILL + o); gl.vertexAttribDivisor(i, 1); } at += n; return { v, k, n }; });
      this.dyn = [this.stream(), this.stream()]; this.halo = this.stream(); this.pool = []; this.hva = va(); this.hp = new B.Pile(); this.handVa = [0, 1, 2].map(va); this.handC = [0, 0, 0];
      this.lamps = new Float32Array([-176, 350, -96, 0, 376, -176, 176, 350, -96, -160, 470, -200, 0, 500, -200, 160, 470, -200, 0, 30, -70]); this.flick = [1, 1, 1, 1]; this.take(m);
    }
    stream() { const b = this.gl.createBuffer(); this.bufs.push(b); return { b, cap: 0 }; }
    fill(d, data, bytes) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, d.b); if (bytes > d.cap) { d.cap = Math.max(1024, bytes * 1.4 | 0); gl.bufferData(gl.ARRAY_BUFFER, d.cap, gl.DYNAMIC_DRAW); } if (bytes) gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(data, 0, bytes)); }
    /* leaves the vertex array bound, for more to be added */
    pieces(v, kind, b, at, size) { const gl = this.gl; gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh[kind].b); for (const [i, o] of [[0, 0], [1, 12]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, o); } gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, size, at + i * 16); gl.vertexAttribDivisor(2 + i, 1); } return v; }
    /* a new picture from the worker. Gives back its memory for the next one. */
    take(m) {
      const gl = this.gl, d = this.dyn.reverse()[0]; this.fill(d, m.buf, m.count * PIECE); this.runs = m.runs.map(([alpha, k, from, n], i) => ({ alpha, k, n, v: this.pieces(this.pool[i] || (this.pool[i] = this.newVa()), k, d.b, from * PIECE, PIECE) }));
      this.want = m.want; if (!this.w) this.w = Float32Array.from(m.want); this.level = m.level; this.ms = m.ms; const h = new Float32Array(m.halos); this.fill(this.halo, h.buffer, h.byteLength); this.haloN = h.length / 5; gl.bindVertexArray(this.hva); gl.bindBuffer(gl.ARRAY_BUFFER, this.halo.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(0, 1); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(1, 1); gl.bindVertexArray(null); return [m.buf];
    }
    /* the light moves smoothly between the fire's pictures, by the page's own numbers */
    step(dt) { const k = 1 - Math.exp(-dt * 13); let s = 0; for (let i = 0; i < NL; i++) { this.w[i] += (this.want[i] - this.w[i]) * k; if (i < 6) s += this.w[i]; } this.bounce = s * .42; const T = this.time || 0; for (let i = 0; i < 4; i++) this.flick[i] = .95 + .08 * Yule.noise(T * 5.1, i * 7, 11) + .06 * Yule.noise(T * 1.3, i * 5, 12); }
    before(time) { this.time = time; }
    /* what each controller looks like: a stick of round bricks with a cone at its tip */
    hands(list) {
      const p = this.hp, Q = Yule.bricks.Q, { qmul, turn } = V(), lie = Q.axis(1, 0, 0, -Math.PI / 2); p.clear(); this.handN = list.length; for (const h of list) { const q = qmul(h.q, lie); for (let i = 0; i < 6; i++) { const o = turn(h.q, 0, 0, 72 - i * 24), id = i === 5 ? '4589' : '3062'; p.add(id, i === 5 ? 'Red' : i & 1 ? 'Reddish Brown' : 'Tan', h.p[0] + o[0], h.p[1] + o[1], h.p[2] + o[2], q, 0, 0, i < 5); } }
      if (!list.length) { this.handC = [0, 0, 0]; return; } if (!this.hs) this.hs = [0, 1, 2].map(() => this.stream()); for (let m = 0; m < 3; m++) { this.handC[m] = p.n[m]; if (!p.n[m]) continue; const s = this.hs[m], b = s.b; this.fill(s, p.a[m].buffer, p.n[m] * PIECE); if (!s.set) { s.set = true; this.pieces(this.handVa[m], m, b, 0, PIECE); this.gl.bindVertexArray(null); } }
    }
    draw(VP, eye, look, time, dim) {
      const gl = this.gl, P = this.pr, set = p => { gl.useProgram(p.p); const u = p.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uLP, this.lamps); gl.uniform1fv(u.uLW, this.w); gl.uniform3f(u.uAmb, .085, .078, .085); gl.uniform3f(u.uFire, 1, .43, .125); gl.uniform3f(u.uEmb, 1, .2, .035); gl.uniform1f(u.uExp, 1.9); gl.uniform1f(u.uDim, dim); if (u.uBounce) gl.uniform1f(u.uBounce, this.bounce || 0); if (u.uFl) gl.uniform4fv(u.uFl, this.flick); return u; };
      const go = (u, v, k, n) => { gl.uniform1f(u.uShape, k); gl.bindVertexArray(v); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.mesh[k].n, n); };
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
      let u = set(P.solid); for (let m = 0; m < 3; m++) if (this.handC[m]) go(u, this.handVa[m], m, this.handC[m]); for (const r of this.runs) if (!r.alpha) go(u, r.v, r.k, r.n);
      gl.disable(gl.CULL_FACE); set(P.face); this.faces.forEach((f, i) => { if (!f.n) return; if (i) { const d = i - 1, s = look[d >> 1] * (d & 1 ? -1 : 1); if (s > .86) return; } gl.bindVertexArray(f.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, f.n); });
      gl.enable(gl.CULL_FACE); u = set(P.still); for (const r of this.round) go(u, r.v, r.k, r.n);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); u = set(P.clear); let was = -1; for (const r of this.runs) if (r.alpha) { if (r.alpha !== was) gl.uniform1f(u.uAlpha, was = r.alpha); go(u, r.v, r.k, r.n); }
      gl.disable(gl.CULL_FACE); gl.depthMask(false); if (this.haloN) { gl.blendFunc(gl.ONE, gl.ONE); const p = P.halo; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform3fv(p.u.uEye, eye); gl.uniform1f(p.u.uDim, dim); gl.bindVertexArray(this.hva); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.haloN); }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    end() { const gl = this.gl; for (const b of this.bufs) gl.deleteBuffer(b); for (const v of this.vaos) gl.deleteVertexArray(v); for (const k in this.pr) gl.deleteProgram(this.pr[k].p); }
  }

  Yule.world = {
    unit: .0012, floor: -56, stand: 1300, close: 700, distant: 2050, pace: 150, eye: 900, fire: [0, 220, -150], sign: [0, 40, 420], signWide: 270, TICK: Yule.logs.brickFireplace.TICK, Scene, worker: background, looks: () => Yule.logs.brickFireplace.looks,
    sources() { return Yule.vr.parts(['shared/bricks.js', 'shared/render.js', 'brick-fireplace/fireplace.js']); },
  };
  Yule.vr.offer();
}
