/* cubes.js: the linking cube fire as a room to sit in. Needs vr.js.
   The fire is the page's own: its scripts are handed to a background worker, which burns the same logs by the same
   rules. New here are the masonry the flat picture never shows (chimney, mantel, plinth), a room around it, and a
   drawing made for two eyes. One unit is one cube, and a cube is 2 cm, its real size.
   The fireplace is one body on one grid. The room is another body, of cubes three times the size. */
var Yule = globalThis.Yule || (globalThis.Yule = {});
{
  const NL = 7, SIZE = 40, V = () => Yule.vr;                 // SIZE: bytes for one cube side

  /* ---------------------------------------------------------------- in the background worker */
  function background() {
    const Y = globalThis.Yule, { Grid, DIRS } = Y.joints, { LOOK, PEG, COLORS, STRIDE } = Y.cubes, hash = Y.hash, NL = 7, SIZE = 40, NAMES = Object.keys(COLORS), C = Object.fromEntries(NAMES.map((n, i) => [n, i])), RGB = NAMES.map(n => COLORS[n]);
    const log = Object.values(Y.logs)[0], LAMPS = [[-8.5, 9, 8], [-4.2, 11, 8.3], [0, 12, 8], [4.2, 11, 8.3], [8.5, 9, 8], [0, 1.1, 10], [0, 5, 19.5]];
    const FLOOR = -18, CEIL = 102, TOP = 31, clamp = (v, a, b) => v < a ? a : v > b ? b : v, byte = v => clamp(Math.round(v * 255), 0, 255);
    class RoomFire extends log.Fire {
      /* the space behind the front wall and under the floor is solid, so sides that nobody can see are never made */
      hearth() { const r = this.r; this.r = () => (this.s0 = r()); super.hearth(); this.r = r; const g = this.big; for (let i = 0; i < g.size; i++) { const x = i % g.nx - 33, y = (i / g.nx | 0) % g.ny - 7, z = (i / (g.nx * g.ny) | 0) - 3; if (z < -1 || (x < -18 || x >= 18) && z < 14 || y < -1 && z < 22) this.stone[i] = this.world[i] = 1; } }
      lightHearth() { this.cam.eye = [NaN, NaN, NaN]; super.lightHearth(); }   // no one place to look from: keep every side
    }
    let F, view;
    /* one cube side in 40 bytes: place and size, turn, color, light and openness at its corners, and what it is */
    function pack(buf, at, a, n) { const f = new Float32Array(buf, at, n * 10), q = new Int16Array(buf, at, n * 20), b = new Uint8Array(buf, at, n * 40);
      for (let i = 0; i < n; i++) { const s = i * STRIDE, F = i * 10, Q = i * 20 + 8, B = i * 40 + 24; f[F] = a[s]; f[F + 1] = a[s + 1]; f[F + 2] = a[s + 2]; f[F + 3] = a[s + 3]; for (let k = 0; k < 4; k++) { q[Q + k] = Math.round(a[s + 4 + k] * 32767); b[B + k] = k < 3 ? byte(Math.sqrt(a[s + 8 + k])) : byte(a[s + 11]); b[B + 4 + k] = byte(a[s + 12 + k]); b[B + 8 + k] = byte(a[s + 16 + k]); } b[B + 12] = a[s + 20]; b[B + 13] = byte(a[s + 21] / 4); b[B + 14] = byte(a[s + 22] / 4); b[B + 15] = byte(a[s + 23]); } return at + n * 40; }

    /* ---- things that never move: the rest of the fireplace, and the room */
    class Block {                                            // a body of cubes on its own grid; k: size of a cube
      constructor(x0, y0, z0, nx, ny, nz, k) { Object.assign(this, { x0, y0, z0, k, g: new Grid(nx, ny, nz) }); this.c = new Uint8Array(this.g.size); }
      put(x, y, z, c) { const g = this.g; x -= this.x0; y -= this.y0; z -= this.z0; if (x < 0 || y < 0 || z < 0 || x >= g.nx || y >= g.ny || z >= g.nz) return; const i = g.i(x, y, z); g.occ[i] = 1; this.c[i] = c; }
    }
    const solid = [];                                        // everything that stops light: [block]
    const full = (x, y, z) => { for (const b of solid) { const g = b.g, X = Math.floor(x / b.k) - b.x0, Y = Math.floor(y / b.k) - b.y0, Z = Math.floor(z / b.k) - b.z0; if (g.has(X, Y, Z)) return true; } const g = F.big, X = Math.floor(x) + 33, Y = Math.floor(y) + 7, Z = Math.floor(z) + 3; return X >= 0 && Y >= 0 && Z >= 0 && X < g.nx && Y < g.ny && Z < g.nz && F.stone[X + g.nx * (Y + g.ny * Z)] === 1; };
    const sees = (p, n, L) => { const d = [L[0] - p[0], L[1] - p[1], L[2] - p[2]], r = Math.hypot(...d); if (d[0] * n[0] + d[1] * n[1] + d[2] * n[2] <= 0) return 0; const st = .8; for (let t = .7; t < r - 2; t += st) if (full(p[0] + n[0] * .05 + d[0] / r * t, p[1] + n[1] * .05 + d[1] / r * t, p[2] + n[2] * .05 + d[2] / r * t)) return 0; return 1; };
    const covered = (p, n, a, k) => { for (const [u, v] of k > 1 ? [[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]] : [[0, 0]]) { const c = p.map((w, i) => w + n[i] * .5); c[(a + 1) % 3] += u * k; c[(a + 2) % 3] += v * k; if (!full(...c)) return false; } return true; };
    /* a block's open sides. keep(side, x, y, z): is it one that can be seen. Light from the fire is worked out once and
       follows the flames' strength from then on; the last number says how much of it comes from the front lamp. */
    function sides(b, keep, glow, share, dusk) {
      const { g, k } = b, out = [], pegs = []; for (let i = 0; i < g.size; i++) if (g.occ[i]) { const x = i % g.nx, y = (i / g.nx | 0) % g.ny, z = i / (g.nx * g.ny) | 0;
        for (let d = 0; d < 6; d++) { const n = DIRS[d], j = g.next(i, d); if (j >= 0 && g.occ[j]) continue; const c = [(x + b.x0 + .5) * k, (y + b.y0 + .5) * k, (z + b.z0 + .5) * k], p = c.map((v, a) => v + n[a] * k * .5); if (!keep(d, ...p) || covered(p, n, d >> 1, k)) continue;
          const K = LOOK[g.peg[i] * 4 + (hash(i, k, 4) * 4 | 0)][d], u = DIRS[K.u], v = DIRS[K.v], A = [1, 1, 1, 1], at = (a, e) => full(c[0] + (n[0] + u[0] * a + v[0] * e) * k, c[1] + (n[1] + u[1] * a + v[1] * e) * k, c[2] + (n[2] + u[2] * a + v[2] * e) * k) ? 1 : 0;
          for (let q = 0; q < 4; q++) { const a = q & 1 ? 1 : -1, e = q & 2 ? 1 : -1, s1 = at(a, 0), s2 = at(0, e); A[q] = [.38, .58, .78, 1][3 - (s1 && s2 ? 3 : s1 + s2 + at(a, e))]; }
          const L = [0, 0, 0]; let T = 0, front = 0; for (let l = 0; l < NL; l++) { const m = LAMPS[l], e = [m[0] - p[0], m[1] - p[1], m[2] - p[2]], r = Math.hypot(...e); if (!sees(p, n, m)) continue; const w = glow / (1 + r * r / share); for (let a = 0; a < 3; a++) L[a] += e[a] / r * w; T += w; if (l === 6) front += w; }
          const far = Math.max(0, Math.hypot(p[0], p[1] - 8, p[2] - 14) - 42) / 46, s = { p, q: K.q, c: RGB[b.c[i]], A: A.map(a => a * dusk / (1 + far * far)), shape: K.shape, L, front: T ? front / T : 0, k, n: d }; out.push(s); if (K.shape === PEG) pegs.push(s); } }
      return { out, pegs };
    }
    /* light, in place of the corners' light: a direction and strength, 3 numbers of 16 bits, squeezed so faint light keeps its steps */
    function packStill(list) { const buf = new ArrayBuffer(list.length * SIZE), f = new Float32Array(buf), q = new Int16Array(buf), b = new Uint8Array(buf); list.forEach((s, i) => { const F = i * 10, Q = i * 20 + 8, B = i * 40 + 24, l = Math.hypot(...s.L), z = l ? Math.sqrt(l) / l : 0; for (let a = 0; a < 3; a++) f[F + a] = s.p[a]; f[F + 3] = s.k; for (let a = 0; a < 4; a++) { q[Q + a] = Math.round(s.q[a] * 32767); b[B + 4 + a] = byte(s.A[a]); } for (let a = 0; a < 3; a++) { b[B + a] = byte(Math.sqrt(s.c[a])); q[(B + 8 >> 1) + a] = Math.round(clamp(s.L[a] * z / 2, -1, 1) * 32767); } b[B + 3] = 255; b[B + 14] = s.shape; b[B + 15] = byte(s.front); }); return buf; }
    function masonry() {
      const s = F.s0 * 1e6 | 0, look = F.opt.look | 0, L = [{ stone: [C.medium, C.medium, C.light, C.dark, C.dark, C.medium, C.light, C.brown], w: 4, h: 2 }, { stone: [C.red, C.red, C.red, C.brown, C.red, C.brown], w: 3, h: 1 }, { stone: [C.white, C.white, C.light, C.white, C.light], w: 5, h: 2 }][look], pick = (a, h) => a[Math.min(a.length - 1, h * a.length | 0)];
      const b = new Block(-36, FLOOR, -1, 72, CEIL - FLOOR, 28, 1), wall = (k, u, y, at) => { const row = Math.floor(y / L.h), n = Math.floor((u + (row & 1) * (L.w >> 1)) / L.w), h = hash(n, row, s + k); at(0, pick(L.stone, h)); if (hash(n, row, s + k + 50) < .30) at(1, pick(L.stone, h)); };
      for (let y = FLOOR; y < CEIL; y++) {
        for (let x = -33; x < 33; x++) if (y >= TOP) { if (y < TOP + 3 && x >= -20 && x < 20) { b.put(x, y, 14, (x >> 1) & 1 ? C.dark : C.black); b.put(x, y, 15, (x >> 1) & 1 ? C.dark : C.black); } else wall(x < -18 ? 5 : 4, x < -18 ? -1 - x : x, y, (o, c) => b.put(x, y, 14 + o, c)); }   // over the opening: a dark lintel, then the chimney
        if (y !== -1) for (let z = 0; z < (y < -1 ? 22 : 14); z++) for (const [k, x] of [[7, -33], [8, 32]]) wall(k, z, y, (o, c) => { if (!o) b.put(x, y, z, c); });   // the chimney's flanks and the ends of the plinth
        if (y < -7) for (let x = -33; x < 33; x++) wall(9, x, y, (o, c) => { if (!o) b.put(x, y, 22, c); });
        if (y >= TOP && y < TOP + 24) { for (let x = -18; x < 18; x++) b.put(x, y, -1, hash(x >> 2, y >> 1, s) < .5 ? C.black : C.dark); for (let z = 0; z < 14; z++) { b.put(-18, y, z, C.black); b.put(17, y, z, C.black); } }   // the flue
      }
      for (let x = -31; x < 31; x++) for (let z = 15; z < 25; z++) for (let y = 45; y < 47; y++) b.put(x, y, z, C.brown);          // the mantel
      for (const x of [-27, -26, 25, 26]) { for (let z = 15; z < 22; z++) b.put(x, 44, z, C.brown); for (let z = 15; z < 19; z++) b.put(x, 43, z, C.brown); for (let z = 15; z < 17; z++) { b.put(x, 42, z, C.brown); b.put(x, 41, z, C.brown); } }
      const g = b.g, fit = g.join([g.i(36, TOP + 1 - FLOOR, 15)], 4, [0, 1, 2, 3, 4, 5]); b.boxed = fit.boxed; b.bits = 1;
      // the flue and the plinth hang on the hearth's own cubes: each starts with a peg in one of those
      const own = (i, d) => { const n = DIRS[d]; return full(i % g.nx - 36 + n[0] + .5, (i / g.nx | 0) % g.ny + FLOOR + n[1] + .5, (i / (g.nx * g.ny) | 0) - 1 + n[2] + .5); };
      for (let i = 0; i < g.size; i++) if (g.occ[i] && g.peg[i] < 0) { const d = [2, 3, 0, 1, 4, 5].find(d => { const j = g.next(i, d); return (j < 0 || !g.occ[j]) && own(i, d); }); if (d === undefined) continue; b.boxed += g.join([i], d, [0, 1, 2, 3, 4, 5]).boxed; b.bits++; }
      b.lost = 0; for (let i = 0; i < g.size; i++) if (g.occ[i] && g.peg[i] < 0) { b.lost++; g.peg[i] = 5; } return b;
    }
    /* the room: 4 m wide, 3.3 m deep, 2.4 m high, of cubes three times as big */
    function room() {
      const N = 33, D = 55, H = (CEIL - FLOOR) / 3, b = new Block(-N - 1, -7, -1, N * 2 + 2, H + 2, D + 2, 3), s = 77, y0 = -6, up = y0 + H;
      for (let x = -N - 1; x <= N; x++) for (let z = -1; z <= D; z++) { const o = hash(x, 3, s) * 9 | 0, n = Math.floor((z + o) / 9), h = hash(x, n, s + 1); b.put(x, y0 - 1, z, h < .62 ? C.brown : h < .86 ? C.black : C.dark); b.put(x, up, z, z % 9 === 4 ? C.brown : C.white); }
      for (let y = y0; y < up; y++) { const tint = y < y0 + 11 ? C.brown : y === y0 + 11 ? C.black : C.green; for (let x = -N; x < N; x++) { b.put(x, y, -1, tint); b.put(x, y, D, tint); } for (let z = 0; z < D; z++) { b.put(-N - 1, y, z, tint); b.put(N, y, z, tint); } }
      b.g.join([b.g.i(4, 0, 20)], 3, [0, 1, 4, 5, 2, 3]); for (let i = 0; i < b.g.size; i++) if (b.g.occ[i] && b.g.peg[i] < 0) b.g.occ[i] = 0; return b;
    }

    /* ---- messages */
    const halos = () => { const o = []; for (const t of F.tongues) if (t.now > 1.2) o.push(t.x, t.y0 + t.now * .42, t.z, t.r * 1.5 + t.now * .55, Math.min(1, t.now / 9)); return o; };
    function send(kind, spare) {
      const P = [F.sides, F.pegs, F.smokeP], n = P.map(p => p.n), need = (n[0] + n[1] + n[2]) * SIZE, walls = F.hearthSides.n, W = Math.ceil(walls / 1) * 4, a = spare && spare[0] && spare[0].byteLength >= need ? spare[0] : new ArrayBuffer(need * 1.3 + 4000 & ~7), v = spare && spare[1] && spare[1].byteLength >= W ? spare[1] : new ArrayBuffer(W + 16);
      let at = 0; for (const p of P) at = pack(a, at, p.a, p.n); const l = new Uint8Array(v), h = F.hearthSides.a; for (let i = 0, k = 0; i < walls; i++) for (let c = 0; c < 4; c++) l[k++] = byte(h[i * STRIDE + 12 + c]);
      const f = F.frame(0), m = { kind, n: F.n, count: n, walls, a, v, power: Float32Array.from(F.power), level: F.level, amb: f.amb, halos: halos(), events: F.events.map(e => ({ ...e, x: e.x / 22 })), ms: F.ms }; return [m, [a, v]];
    }
    onmessage = e => { const q = e.data; try {
      if (q.kind === 'make') {
        const t = Date.now(); F = new RoomFire(q.seed, { look: q.look, quality: 'high' }); const m1 = masonry(), hold = room(); solid.push(m1, hold);
        const a = sides(m1, (d, x, y, z) => d !== 5 && !(d === 2 && y > 100) && !(Math.abs(x) < 32.9 && y < TOP && z < 22.9 && d !== 4) && !(d === 3 && y < FLOOR + 1) && !(y >= TOP && z < 14.1 && (Math.abs(x) < 32.9 && Math.abs(x) > 17.1 || d === 2)), 1, 34, 1);
        const inside = (d, x, y, z) => x > -99.1 && x < 99.1 && z > -.1 && z < 165.1 && y > -18.1 && y < 102.1, b = sides(hold, (d, x, y, z) => inside(d, x, y, z) && !(Math.abs(x) < 33 && (d === 4 && z < 1 || d === 2 && z < 21)), 3.2, 60, 1);
        const hs = F.hearthSides, hp = F.hearthPegs, still = new ArrayBuffer((hs.n + hp.n) * SIZE); pack(still, pack(still, 0, hs.a, hs.n), hp.a, hp.n);
        /* the room comes in slabs, one for each way its sides face, so those behind the head are skipped */
        const groups = [a.out, ...[0, 1, 2, 3, 4, 5].map(d => b.out.filter(s => s.n === d))], stillPegs = [...a.pegs, ...b.pegs], fixed = groups.map(packStill), pegs = packStill(stillPegs);
        const [m, move] = send('made'); m.still = still; m.hearth = [hs.n, hp.n]; m.fixed = fixed; m.fixedPegs = pegs; m.took = Date.now() - t; m.lost = m1.lost; m.bits = m1.bits; m.boxed = m1.boxed; postMessage(m, [...move, still, ...fixed, pegs]);
      } else { const t = performance.now(); F.tick(); F.ms = performance.now() - t; const [m, move] = send('tick', q.spare); postMessage(m, move); }
    } catch (x) { postMessage({ wrong: x.message + ' ' + (x.stack || '').split('\n')[1] }); } };
  }

  /* ---------------------------------------------------------------- drawing, once for each eye
     The lamps are summed at each side's corners, not at every point. The pattern of a socket comes from pictures made at
     the start, which stay calm at a distance; the well itself is worked out per point, so it has depth up close. */
  const LIB = `
float shape(vec2 p,float k,float r){ float a=3.14159265/k,t=atan(p.x,p.y); t=mod(t+a,2.*a)-a; return length(p)*cos(abs(t)-a)-r*cos(a); }
float cut(vec2 p,float s){ if(s>3.5) return length(p)-.175; if(s<.5) return shape(p+vec2(0.,.03),3.,.179); if(s<1.5){ vec2 d=abs(p)-.130; return max(d.x,d.y);} return s<2.5?shape(p,5.,.189):shape(p.yx,6.,.195); }`;
  /* layers 0 to 4: the bottom of the well with its shaped cutout. 5: the face around a well. 6: the face with the peg */
  const BAKE = `#version 300 es
precision highp float; uniform float uS; in vec2 vU; out vec4 o; ${LIB}
vec4 at(vec2 p){ vec3 n=vec3(0.,0.,1.); vec2 x=vec2(1.,0.),a=abs(p); float d=.5-max(a.x,a.y),r=length(p);
 if(uS<4.5){ float k=cut(p,uS),b=.42+.46*smoothstep(0.,.17,.3675-r); x=k<0.?vec2(.34*b+.05,.80):vec2(b*mix(.72,1.,smoothstep(0.,.02,k)),.16+.5*exp(-k*17.)); }
 else { if(uS<5.5&&r<.3975&&r>.36) n=normalize(vec3(-p/r,.9)); if(uS>5.5) x.x=mix(.40,1.,smoothstep(.36,.46,r));
  if(d<.045){ float t=1.-d/.045; vec2 g=step(a.yx,a.xy)*sign(p); n=normalize(vec3(g*t*t*1.1,1.)); x.x*=mix(.30,1.,smoothstep(0.,.016,d)); } }
 return vec4(n.xy*.5+.5,x.x,x.y); }
void main(){ vec4 s=vec4(0.); for(int i=0;i<16;i++) s+=at(vU-.5+(vec2(float(i&3),float(i>>2))-1.5)/4./256.); o=s/16.; }`;
  const QUAD = `#version 300 es
out vec2 vU; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; vU=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
  const VS = (still, peg) => `#version 300 es
precision highp float;
in vec3 aP,aN; in vec4 iP,iQ,iC,iV,iA; in vec3 iL; in vec4 iK;
uniform mat4 uVP; uniform vec3 uEye,uLP[${NL}]; uniform float uLW[${NL}],uTime;
out vec3 vU,vE,vN; out vec4 vL; flat out vec4 vC,vK,vV,vA; flat out vec3 vUp;
vec3 rot(vec4 q,vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
void main(){ vec4 q=normalize(iQ),c=vec4(-q.xyz,q.w); vec3 w=iP.xyz+rot(q,aP*iP.w); vU=aP; vN=aN; vE=rot(c,uEye-w); vC=vec4(iC.rgb*iC.rgb,iC.a); vUp=rot(c,vec3(0.,1.,0.));
 vec3 L=vec3(0.); float T=0.;
 ${still ? `float l=length(iL); L=iL*l*4.; T=l*l*4.; float f=mix((uLW[0]+uLW[1]+uLW[2]+uLW[3]+uLW[4]+uLW[5])/6.,uLW[6],iK.y); L*=f; T*=f; vV=vec4(1.); vA=iA; vK=vec4(iK.x*255.,0.,0.,1.);`
    : `for(int i=0;i<${NL};i++){ vec3 d=uLP[i]-w; float r=length(d),a=uLW[i]/(1.+r*r/34.); L+=d/r*a; T+=a; } vV=iV; vA=iA; float g=iK.w;
 vK=vec4(iK.x*255.,iK.y*4.,iK.z*4.,.80+.20*sin(uTime*(5.+g*4.)+g*40.)+.10*sin(uTime*(13.+g*7.)+g*90.));`}
 vL=vec4(rot(c,L),T); gl_Position=uVP*vec4(w,1.); }`;
  const FS = peg => `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vU,vE,vN; in vec4 vL; flat in vec4 vC,vK,vV,vA; flat in vec3 vUp; out vec4 o;
uniform sampler2DArray tA; uniform vec3 uAmb,uFire,uSky; uniform float uExp,uDim;
float pick(vec4 v,vec2 p){ return mix(mix(v.x,v.y,p.x),mix(v.z,v.w,p.x),p.y); }
void main(){ vec3 e=normalize(vE); vec2 p=vU.xy,uv=clamp(p+.5,0.,1.); float vis=pick(vV,uv),open=pick(vA,uv),T=vL.w,gl=0.,op=1.; vec3 l=vL.xyz,ld=normalize(l+vec3(0.,0.,1e-4)),n;
 ${peg ? `n=normalize(vN); float r=length(p); if(r<.18){ op=mix(.16,.9,smoothstep(-.02,.14,vU.z)); gl=.8; } else op=mix(.55,1.,smoothstep(0.,.09,vU.z));`
    : `float s=vK.x; vec4 a=texture(tA,vec3(uv,s>4.5?6.:5.)); n=vec3(a.xy*2.-1.,1.); op=a.z;
 if(s<4.5){ float w=max(length(dFdx(p)),length(dFdy(p))),r=length(p); vec2 v=-e.xy/max(e.z,.05); float vl=length(v); if(vl>4.) v*=4./vl; vec2 q=p+v*.15; float R=length(q),in_=1.-smoothstep(.3675-w*.6,.3675+w*.6,r),fl=1.-smoothstep(.3675-w*.6,.3675+w*.6,R);
  vec4 b=texture(tA,vec3(q+.5,s)); vec2 sh=q+l.xy/max(l.z,.12*max(T,1e-3))*.13; float bo=b.z*mix(.42,1.,smoothstep(.03+w,-.05-w,length(sh)-.3675));
  float A=dot(v,v),B=dot(p,v),t=(-B+sqrt(max(0.,B*B+A*(.13506-r*r))))/max(A,1e-5); vec2 h=p+v*t; float dp=clamp(t/.15,0.,1.);
  vec3 wn=vec3(-h/.3675,0.); n=mix(n,mix(wn,vec3(0.,0.,1.),fl),in_); op=mix(op,mix(mix(.92,.42,dp),bo,fl),in_); gl=mix(0.,mix(.30*dp,b.w,fl),in_); }`}
 n=normalize(n); vec3 h=normalize(ld+e); float nl=dot(n,l),dif=max(0.,nl*.92+.08*T*T/max(T,1.))*op,spc=pow(max(dot(n,h),0.),46.)*op*step(0.,nl)*T,amb=(.62+.38*dot(n,vUp))*op;
 vec3 col=vC.rgb*(uFire*dif*vis+uAmb*amb*open)+uFire*spc*vis*.16+uSky*pow(1.-clamp(e.z,0.,1.),4.)*open*.5;
 vec3 glow=vec3(0.); if(vK.y>.001) glow+=mix(vec3(1.,.10,.006),vec3(1.,.42,.055),clamp(gl*vK.y*.9,0.,1.))*gl*vK.y*vK.w*2.6;
 if(vK.z>.001){ float f=mix(.16,1.,op)*(.66+.34*e.z)*(.92-.12*vUp.z); glow+=vK.z*(vC.rgb*f*.95+min(vC.rgb*1.5+vec3(.34,.20,.02),vec3(1.4))*gl*.62); }
 vec3 c=pow(1.-exp(-(col+glow)*uExp*uDim),vec3(.4545)); c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; o=vec4(c*vC.a,vC.a); }`;
  /* a soft light around each flame, standing in for the blur of a camera */
  const HVS = `#version 300 es
in vec4 iH; in float iS; uniform mat4 uVP; uniform vec3 uEye; out vec3 vU; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 f=normalize(uEye-iH.xyz),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x); vU=vec3(p,iS); gl_Position=uVP*vec4(iH.xyz+f*iH.w*.45+(x*p.x+y*p.y)*iH.w*1.9,1.); }`, HFS = `#version 300 es
precision mediump float; in vec3 vU; uniform float uDim; out vec4 o; void main(){ float r=length(vU.xy),a=max(0.,1.-r); o=vec4(vec3(1.,.40,.10)*a*a*a*.20*vU.z*uDim,0.); }`;

  class Scene {
    constructor(gl, m) {
      this.gl = gl; const P = V().program, N = ['aP', 'aN', 'iP', 'iQ', 'iC', 'iV', 'iA', 'iL', 'iK'], C = Yule.cubes; this.pr = { side: P(gl, VS(false, false), FS(false), N), peg: P(gl, VS(false, true), FS(true), N), still: P(gl, VS(true, false), FS(false), N), stillPeg: P(gl, VS(true, true), FS(true), N), halo: P(gl, HVS, HFS, ['iH', 'iS']) };
      const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; }, q = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, -.5], [.5, .5], [-.5, .5]], pm = C.pegMesh(12);
      this.bufs = []; const keep = b => (this.bufs.push(b), b); this.quad = keep(buf(new Float32Array(q.flatMap(p => [...p, 0, 0, 0, 1])))); this.peg = keep(buf(pm)); this.pegN = pm.length / 6; this.vaos = [];
      this.tiles(); const dyn = n => ({ b: keep(gl.createBuffer()), cap: 0, n: 0 });
      this.moving = dyn(); this.v = keep(gl.createBuffer()); this.halo = dyn(); this.hand = dyn();
      const hs = keep(buf(m.still)), [a, b] = m.hearth; this.hearth = { va: this.vao(this.quad, hs, 0, false, this.v), n: a }; this.hearthPeg = { va: this.vao(this.peg, hs, a * SIZE, false), n: b };
      this.fixed = m.fixed.map(d => ({ va: this.vao(this.quad, keep(buf(d)), 0, true), n: d.byteLength / SIZE })); this.fixedPeg = { va: this.vao(this.peg, keep(buf(m.fixedPegs)), 0, true), n: m.fixedPegs.byteLength / SIZE };
      this.lamps = new Float32Array([-8.5, 9, 8, -4.2, 11, 8.3, 0, 12, 8, 4.2, 11, 8.3, 8.5, 9, 8, 0, 1.1, 10, 0, 5, 19.5]); this.hva = gl.createVertexArray(); this.sva = [0, 1, 2].map(() => gl.createVertexArray()); this.handVa = [this.vao(this.quad, this.hand.b, 0, false), this.vao(this.peg, this.hand.b, 0, false)]; this.hands([]); this.take(m);
      this.rod = this.makeRod();
    }
    /* the pictures of the sides, drawn once */
    tiles() { const gl = this.gl, p = V().program(gl, QUAD, BAKE), t = this.tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, 256, 256, 7); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.useProgram(p.p); gl.bindVertexArray(null); gl.viewport(0, 0, 256, 256); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); for (let i = 0; i < 7; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); gl.uniform1f(p.u.uS, i); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); const T = gl.TEXTURE_2D_ARRAY; gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(T, x.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    vao(mesh, b, at, still, light, va) { const gl = this.gl; if (!va) this.vaos.push(va = gl.createVertexArray()); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, mesh); for (const [i, o] of [[0, 0], [1, 12]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, o); }
      gl.bindBuffer(gl.ARRAY_BUFFER, b); const A = (i, n, t, norm, o) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, SIZE, at + o); gl.vertexAttribDivisor(i, 1); }; A(2, 4, gl.FLOAT, false, 0); A(3, 4, gl.SHORT, true, 16); A(4, 4, gl.UNSIGNED_BYTE, true, 24);
      if (still) { A(6, 4, gl.UNSIGNED_BYTE, true, 28); A(7, 3, gl.SHORT, true, 32); A(8, 2, gl.UNSIGNED_BYTE, true, 38); } else { A(6, 4, gl.UNSIGNED_BYTE, true, 32); A(8, 4, gl.UNSIGNED_BYTE, true, 36); if (light) { gl.bindBuffer(gl.ARRAY_BUFFER, light); gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, 4, 0); gl.vertexAttribDivisor(5, 1); } else A(5, 4, gl.UNSIGNED_BYTE, true, 28); }
      gl.bindVertexArray(null); return va; }
    fill(d, data, bytes) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, d.b); if (bytes > d.cap) { d.cap = Math.max(1024, bytes * 1.4 | 0); gl.bufferData(gl.ARRAY_BUFFER, d.cap, gl.DYNAMIC_DRAW); } if (bytes) gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(data, 0, bytes)); }
    /* a new picture from the worker. Gives back the last one's memory for it to use again. */
    take(m) {
      const gl = this.gl, [s, p, k] = m.count; this.fill(this.moving, m.a, (s + p + k) * SIZE); gl.bindBuffer(gl.ARRAY_BUFFER, this.v); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(m.v, 0, m.walls * 4), gl.DYNAMIC_DRAW);
      this.vao(this.quad, this.moving.b, 0, false, null, this.sva[0]); this.vao(this.peg, this.moving.b, s * SIZE, false, null, this.sva[1]); this.vao(this.quad, this.moving.b, (s + p) * SIZE, false, null, this.sva[2]); this.n = m.count; this.to = [...m.power, ...m.amb]; if (!this.power) { this.power = Float32Array.from(m.power); this.amb = [...m.amb]; } this.level = m.level; this.ms = m.ms;
      const h = new Float32Array(m.halos); this.fill(this.halo, h.buffer, h.byteLength); this.haloN = h.length / 5; gl.bindVertexArray(this.hva); gl.bindBuffer(gl.ARRAY_BUFFER, this.halo.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(0, 1); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(1, 1); gl.bindVertexArray(null); return [m.a, m.v];
    }
    /* the light on the room moves smoothly between the fire's pictures */
    step(dt) { const k = 1 - Math.exp(-dt * 14); for (let i = 0; i < NL; i++) this.power[i] += (this.to[i] - this.power[i]) * k; for (let i = 0; i < 3; i++) this.amb[i] += (this.to[NL + i] - this.amb[i]) * k; }
    /* what each controller looks like: a stick of seven joined cubes, its spare peg pointing forward */
    makeRod() { const { LOOK, COLORS, PEG } = Yule.cubes, { DIRS } = Yule.joints, col = ['white', 'red', 'white', 'red', 'white', 'red', 'green'], out = []; for (let i = 0; i < 7; i++) for (let d = 0; d < 6; d++) { if (d === 4 && i || d === 5 && i < 6) continue; const n = DIRS[d], K = LOOK[5 * 4 + i % 4][d]; out.push({ p: [n[0] * .5, n[1] * .5, 2.5 - i + n[2] * .5], q: K.q, c: COLORS[col[i]], s: K.shape }); } return { sides: out, pegs: out.filter(o => o.s === PEG) }; }
    hands(list) { if (!list.length || !this.rod) { this.handN = 0; return; } const { qmul, turn } = V(), R = this.rod, n = R.sides.length, all = [...R.sides, ...R.pegs], N = all.length * list.length, f = this.hb && this.hb.byteLength >= N * SIZE ? this.hb : (this.hb = new ArrayBuffer(N * SIZE)), F = new Float32Array(f), Q = new Int16Array(f), B = new Uint8Array(f); let i = 0;
      for (const part of [R.sides, R.pegs]) for (const h of list) for (const o of part) { const p = turn(h.q, ...o.p), q = qmul(h.q, o.q); for (let k = 0; k < 3; k++) { F[i * 10 + k] = p[k] + h.p[k]; B[i * SIZE + 24 + k] = Math.sqrt(o.c[k]) * 255; } F[i * 10 + 3] = 1; for (let k = 0; k < 4; k++) { Q[i * 20 + 8 + k] = q[k] * 32767; B[i * SIZE + 28 + k] = 235; B[i * SIZE + 32 + k] = 150; } B[i * SIZE + 27] = 255; B[i * SIZE + 36] = o.s; B[i * SIZE + 37] = B[i * SIZE + 38] = B[i * SIZE + 39] = 0; i++; }
      this.fill(this.hand, f, N * SIZE); this.handN = n * list.length; this.handP = R.pegs.length * list.length; if (this.handAt !== this.handN) { this.handAt = this.handN; this.vao(this.peg, this.hand.b, this.handN * SIZE, false, null, this.handVa[1]); } }
    draw(VP, eye, look, time, dim) {
      const gl = this.gl, P = this.pr, set = p => { gl.useProgram(p.p); const u = p.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uEye, eye); if (u.uLP) gl.uniform3fv(u.uLP, this.lamps); gl.uniform1fv(u.uLW, this.power); if (u.uTime) gl.uniform1f(u.uTime, time); if (u.tA) gl.uniform1i(u.tA, 0); gl.uniform3fv(u.uAmb, this.amb); gl.uniform3f(u.uFire, 3.3, 1.55, .58); gl.uniform3f(u.uSky, .03, .035, .05); gl.uniform1f(u.uExp, 1.15); gl.uniform1f(u.uDim, dim); }, go = (va, v, n) => { if (!n) return; gl.bindVertexArray(va); gl.drawArraysInstanced(gl.TRIANGLES, 0, v, n); };
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
      set(P.side); go(this.handVa[0], 6, this.handN); go(this.sva[0], 6, this.n[0]); go(this.hearth.va, 6, this.hearth.n);
      set(P.still); this.fixed.forEach((f, i) => { if (i) { const d = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][i - 1]; if (look[0] * d[0] + look[1] * d[1] + look[2] * d[2] > .86) return; } go(f.va, 6, f.n); });
      gl.disable(gl.CULL_FACE); set(P.peg); if (this.handN) go(this.handVa[1], this.pegN, this.handP); go(this.sva[1], this.pegN, this.n[1]); go(this.hearthPeg.va, this.pegN, this.hearthPeg.n); set(P.stillPeg); go(this.fixedPeg.va, this.pegN, this.fixedPeg.n);
      gl.enable(gl.BLEND); gl.depthMask(false); gl.enable(gl.CULL_FACE); if (this.n[2]) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); set(P.side); go(this.sva[2], 6, this.n[2]); }
      gl.disable(gl.CULL_FACE); if (this.haloN) { gl.blendFunc(gl.ONE, gl.ONE); const p = P.halo; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform3fv(p.u.uEye, eye); gl.uniform1f(p.u.uDim, dim); gl.bindVertexArray(this.hva); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.haloN); }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    end() { const gl = this.gl; for (const b of this.bufs) gl.deleteBuffer(b); for (const v of [...this.vaos, this.hva, ...this.sva]) gl.deleteVertexArray(v); for (const k in this.pr) gl.deleteProgram(this.pr[k].p); gl.deleteTexture(this.tex); }
  }

  const parts = ['shared/joints.js', 'shared/cubes.js', 'fireplace.js'];
  Yule.world = {
    unit: .02, floor: -18, stand: 74, close: 42, distant: 150, pace: 8, fire: [0, 9, 9], sign: [0, 1, 34], signWide: 17, TICK: Yule.logs.linkingCubeFire.TICK, Scene, worker: background, looks: () => Yule.logs.linkingCubeFire.looks,
    sources() { return Yule.vr.parts(parts); },
  };
  Yule.vr.offer();
}
