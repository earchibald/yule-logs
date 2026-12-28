/* tiles.js: the magnet tile fire as a room to sit in. Needs vr.js.
   The fire is the page's own: its scripts run in a background worker, by the same rules. New here are the chimney, the
   raised hearth and a room, all laid from the same six tile shapes, and a drawing made for two eyes.
   One unit is the side of a small square, 7.5 cm, its real size. Clear tiles are put in order from the middle of the head,
   far to near, and drawn in one go: each one tints what is behind it and adds its own light in the same step. */
var Yule = globalThis.Yule || (globalThis.Yule = {});
{
  const NL = 6, V = () => Yule.vr;

  /* ---------------------------------------------------------------- in the background worker */
  function background() {
    const Y = globalThis.Yule, T = Y.tiles, { E, S, L, R, Pile, STRIDE, COLOR: C, place, add, mulv, unit, cross } = T, hash = Y.hash, log = Object.values(Y.logs)[0], clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const LAMPS = [[-3.6, 6, 5], [0, 7.4, 4.6], [3.6, 6, 5], [0, 2.4, 8.6], [0, 4.4, 14], [0, 11, 3]], OPEN = 10.5, TOP = 13, Z = 9 * Math.sqrt(3) / 2, BACK = Z - 6, FLOOR = -4, CEIL = 28, WIDE = 27, DEEP = 44; let F;
    /* how much of the fire's light reaches a point outside: it has to come out through the opening */
    const reach = (p, n) => { let s = 0, w = 0; for (const l of LAMPS) { const d = [l[0] - p[0], l[1] - p[1], l[2] - p[2]], q = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, k = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / Math.sqrt(q) * .85 + .15; if (k <= 0) continue; const g = k / (1 + q / 16); w += g; let on = 1;
        const cut = (axis, at, ok) => { const a = p[axis] - at, b = l[axis] - at; if (a * b >= 0) return; const t = a / (a - b), x = p.map((v, i) => v + d[i] * t); on *= ok(x); };
        cut(2, Z, x => { const side = OPEN - Math.abs(x[0]), up = TOP - x[1]; return x[1] > 0 ? clamp(Math.min(side, up) / 1.6 + .5, 0, 1) : 0; }); cut(1, 0, x => clamp((x[2] - 15.6) / 2 + .5, 0, 1)); s += g * on; } return w ? s / w : 0; };
    /* the chimney front, the raised hearth and the room */
    function masonry() {
      const K = F.look, A = new Pile(3000), pick = (a, h) => a[Math.min(a.length - 1, h * a.length | 0)], s = F.s0 | 0; let k = 40001;
      const put = (sh, pts, solid, gem, gems, own) => { const t = place(sh, pts), n = T.facing(t), h = hash(k, s, 7), g = hash(k, s, 3) < gems, v = reach(add(t.p, mulv(n, .1)), n), c = C[g ? pick(gem, h) : pick(solid, h)]; A.add(t, c, c, g, 1, 0, 0, hash(k++, 9, s), null, 0, v, 1, g ? own * (.5 + hash(k, 4, s)) : 0); };
      /* a flat field of tiles: o a corner, u and v along it (its front is u x v). brick: rectangles in courses; plain: large squares */
      const field = (o, u, v, W, H, o2) => { const at = (x, y) => add(o, add(mulv(u, x), mulv(v, y))), q = (x, y, w, h) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]; if (o2.brick) { for (let y = 0; y < H; y++) for (let x = 0; x < W;) { const w = x === 0 && (y & 1) || W - x < 2 ? 1 : 2; if (!o2.skip || !o2.skip(x, y, w)) put(w === 2 ? R : S, q(x, y, w, 1), o2.solid, o2.gem, o2.gems, o2.own || .05); x += w; } }
        else for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const w = Math.min(2, W - x), h = Math.min(2, H - y); if (w === 2 && h === 2) put(L, q(x, y, 2, 2), o2.solid, o2.gem, o2.gems, o2.own || .05); else if (w === 2) put(R, q(x, y, 2, 1), o2.solid, o2.gem, 0, 0); else for (let j = 0; j < h; j++) put(S, q(x, y + j, 1, 1), o2.solid, o2.gem, 0, 0); } };
      const X = [1, 0, 0], M = [-1, 0, 0], U = [0, 1, 0], N = [0, 0, 1], B = [0, 0, -1], stone = { brick: true, solid: K.wall, gem: K.gem, gems: K.gems * .8, own: .06 }, side = 13.5 - OPEN;
      field([-13.5, 0, Z], X, U, side, TOP, stone); field([OPEN, 0, Z], X, U, side, TOP, stone); field([-13.5, TOP, Z], X, U, 27, CEIL - TOP, stone);            // the front, round the opening
      field([13.5, 0, Z], B, U, 6, CEIL, stone); field([-13.5, 0, BACK], N, U, 6, CEIL, stone);
      field([-14, FLOOR, BACK + 14], X, U, 28, 4, stone); field([14, FLOOR, BACK + 14], B, U, 14, 4, stone); field([-14, FLOOR, BACK], N, U, 14, 4, stone);        // the raised hearth
      const slab = { solid: K.floor, gem: K.fgem, gems: .1, own: .03 }; for (const x of [-14, 12]) field([x, 0, 16], X, B, 2, 14, slab);
      const wood = { solid: ['brown', 'maroon', 'brown', 'tan'], gem: ['orange'], gems: 0 }; field([-14, 17, Z + 2], X, B, 28, 2, wood); field([-14, 16, Z], X, N, 28, 2, wood); field([-14, 16, Z + 2], X, U, 28, 1, { ...wood, brick: true }); field([14, 16, Z + 2], B, U, 2, 1, { ...wood, brick: true }); field([-14, 16, Z], N, U, 2, 1, { ...wood, brick: true });   // the mantel, a hollow box
      A.near = A.n;
      const low = { brick: true, solid: ['maroon', 'brown', 'maroon'], gem: ['orange'], gems: 0 }, high = { solid: ['night', 'slate', 'night'], gem: ['blue', 'purple', 'green', 'red', 'orange', 'yellow', 'pink'], gems: .09, own: .10 };   // colored panes with a little moonlight behind them
      const wall = (o, u, W) => { field(o, u, U, W, 8, low); field(add(o, [0, 8, 0]), u, U, W, CEIL - FLOOR - 8, high); };
      wall([-WIDE, FLOOR, BACK], X, 14); wall([13, FLOOR, BACK], X, 14); wall([-WIDE, FLOOR, BACK + DEEP], B, DEEP); wall([WIDE, FLOOR, BACK], N, DEEP); wall([WIDE, FLOOR, BACK + DEEP], M, WIDE * 2);
      field([-WIDE, FLOOR, BACK + DEEP], X, B, WIDE * 2, DEEP, { brick: true, solid: ['brown', 'tan', 'brown', 'maroon'], gem: ['orange'], gems: 0 }); field([-WIDE, CEIL, BACK], X, N, WIDE * 2, DEEP, { solid: ['slate', 'char', 'slate'], gem: ['blue'], gems: 0 });
      return A;
    }
    const view = (eye, look) => { const f = unit(look), r = unit(cross(f, [0, 1, 0])), u = cross(r, f); return { eye, f, r, u }; };
    function see(q) { if (q.eye) { F.cam.eye = q.eye; F.cam.look = add(q.eye, Math.abs(q.toward[1]) > .95 ? [0, -.6, -.8] : q.toward); } }
    function send(kind, spare, steps) {
      const v = view(F.cam.eye, T.sub(F.cam.look, F.cam.eye)); if (F.clear.n) Y.layers(F.clear, v); const n = [F.solid.n, F.clear.n], need = (n[0] + n[1]) * STRIDE * 4, a = spare && spare[0] && spare[0].byteLength >= need ? spare[0] : new ArrayBuffer(need * 1.3 + 4000 & ~7), f = new Float32Array(a);
      f.set(F.solid.a.subarray(0, n[0] * STRIDE)); f.set(F.clear.a.subarray(0, n[1] * STRIDE), n[0] * STRIDE); const fr = F.frame(0), halos = []; for (const o of F.flames) if (o.tall * o.on > .4) halos.push(o.p[0], o.p[1] + o.tall * .42, o.p[2], o.wide * 1.6 + o.tall * .5, o.on * Math.min(1, .3 + o.tall / 5));
      const ev = F.sent || []; F.sent = null; return [{ kind, n: F.n, steps: steps || 1, count: n, cut: F.clear.cut, a, power: Float32Array.from(F.power), level: F.level, amb: fr.amb, throwAt: fr.throwAt, throwBack: fr.throwBack, throwPower: fr.throwPower, halos, events: ev.map(e => ({ ...e, x: e.x / 48 })), ms: F.ms }, [a]];
    }
    onmessage = e => { const q = e.data; try {
      if (q.kind === 'make') {
        const t = Date.now(); F = new log.Fire(q.seed, { look: q.look, quality: 'high', tall: true }); F.s0 = hash(q.look, 5, 5) * 1e5 | 0; see(q); F.compose(); const m1 = masonry(), h = F.hearth, still = [], keep = []; for (let i = 0; i < h.n; i++) if (h.a[i * STRIDE + 2] < 16 || h.a[i * STRIDE + 1] > .1) keep.push(i);
        const hearth = new Float32Array(keep.length * STRIDE); keep.forEach((i, k) => hearth.set(h.a.subarray(i * STRIDE, (i + 1) * STRIDE), k * STRIDE)); void still; const shell = m1.a.slice(0, m1.n * STRIDE);
        const [m, move] = send('made'); Object.assign(m, { hearth: hearth.buffer, shell: shell.buffer, near: m1.near, took: Date.now() - t }); postMessage(m, [...move, hearth.buffer, shell.buffer]);
      } else { const t = performance.now(), n = q.steps || 1, ev = []; see(q); for (let i = 1; i <= n; i++) { if (i < n) F.compose = () => {}; else delete F.compose; F.tick(); ev.push(...F.events); } F.sent = ev; const [m, move] = send('tick', q.spare, n); m.ms = performance.now() - t; postMessage(m, move); }
    } catch (x) { postMessage({ wrong: x.message + ' ' + (x.stack || '').split('\n')[1] }); } };
  }

  /* ---------------------------------------------------------------- drawing */
  const VS = `#version 300 es
precision highp float;
in vec4 aI,aJ,iP,iQ,iC,iK,iL,iV;
uniform vec2 uS[24]; uniform vec3 uPal[24],uLP[${NL}]; uniform float uLW[${NL}],uTime; uniform mat4 uVP; uniform vec3 uEye;
out vec4 vD,vS,vW,vN; flat out vec4 vC,vK,vL,vF; out vec3 vG;
vec3 rot(vec4 q,vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
void main(){ int s=int(iC.w+.5),nv=s<3?3:4,at=s*4; float last=float(nv-1),I=min(aI.x,last),fr=aI.x>last?1.:aI.y; int k=int(I+.5),kb=k==0?nv-1:k-1,ka=k==nv-1?0:k+1;
 vec2 c=uS[at+k],e1=normalize(c-uS[at+kb]),e2=normalize(uS[at+ka]-c),n1=vec2(e1.y,-e1.x),n2=vec2(e2.y,-e2.x),m=(n1+n2)/(1.+dot(n1,n2)),N=normalize(mix(n1,n2,fr)),q=c-m*.050+N*.036; vec4 D=vec4(9.),Q=vec4(0.);
 for(int i=0;i<nv;i++){ vec2 a=uS[at+i],d=uS[at+(i==nv-1?0:i+1)]-a; float l=length(d); d/=l; D[i]=dot(a-q,vec2(d.y,-d.x)); Q[i]=dot(q-a,d)/l*(l>1.9?2.:1.); } vD=D; vS=Q;
 vec3 w=iP.xyz+rot(iQ,vec3(q,aI.z)*iP.w),fn=rot(iQ,vec3(0.,0.,1.)),nr=aI.w>.5?rot(iQ,vec3(N,0.)):fn*sign(aI.z); float side=aI.w>.5?sign(dot(uEye-w,fn)+1e-6):sign(aI.z);
 float f=0.,b=0.; for(int i=0;i<${NL};i++){ vec3 d=uLP[i]-w; float r2=dot(d,d),a=uLW[i]/(1.+r2/16.),z=dot(d,fn)/sqrt(r2); f+=a*max(0.,z*.85+.15); b+=a*max(0.,.15-z*.85); }
 f*=iV.x; b*=iV.y; bool cl=iC.z>.5; vG=vec3(side>0.?vec2(f,b):vec2(b,f),cl?max(iV.x,iV.y):side>0.?iV.x:iV.y); float rd=s==0?.289:s==1?.387:s==2?.293:s==4?1.:.5; vC=vec4(uPal[int((side>0.?iC.x:iC.y)+.5)],cl?1.+rd:-rd); vW=vec4(w,aI.w); vN=vec4(nr,side); vK=iK; vL=iL;
 float ph=iK.w; vF=vec4(.86+.14*sin(uTime*(3.+ph*4.)+ph*40.)+.07*sin(uTime*(9.+ph*7.)+ph*90.),iV.z,0.,0.); gl_Position=uVP*vec4(w,1.); }`;
  const LOOK = `#version 300 es
precision highp float;
in vec4 vD,vS,vW,vN; flat in vec4 vC,vK,vL,vF; in vec3 vG; uniform sampler2D tN;
float ns(vec2 p){ return texture(tN,p/128.).r; }
float d1,d2,F,M,B,Vt,G,px,fx,gr,as;
void look(){ vec4 d=vD; float s=vS.x; d1=d.x; d2=9.; if(d.y<d1){d2=d1;d1=d.y;s=vS.y;}else d2=d.y; if(d.z<d1){d2=d1;d1=d.z;s=vS.z;}else d2=min(d2,d.z); if(d.w<d1){d2=d1;d1=d.w;s=vS.w;}else d2=min(d2,d.w);
 px=clamp(length(vec2(dFdx(vD.x),dFdy(vD.x)))+length(vec2(dFdx(vD.y),dFdy(vD.y))),.002,.16)*.6; float th=.010/(.010+px);
 F=1.-smoothstep(.118-px,.118+px,d1); G=(1.-smoothstep(.0,.010+px,abs(d1-.126)))*(.35+.65*th); float in_=1.-F; B=max(1.-smoothstep(.022-px,.022+px,d2-d1),(1.-smoothstep(.010,.010+px,abs(d1-.245)))*(.35+.65*th))*in_;
 float a=abs(abs(fract(s)-.5)-.215); M=(1.-smoothstep(.118-px,.118+px,a))*(1.-smoothstep(.026-px,.026+px,abs(d1-.066))); float r=length(vec2(d1-.062,d2-.062)); Vt=1.-smoothstep(.026-px*.7,.026+px*.7,r); M*=1.-Vt; }
void age(){ fx=-1.; gr=0.; as=0.; float b=vK.z; if(b<.002) return; float rd=vC.a>.5?vC.a-1.:-vC.a,n=ns(vD.xy*3.1+vK.w*31.)*.62+ns(vD.xy*9.+vK.w*17.)*.38; float q=clamp(d1/rd,0.,1.);
 fx=min(b,1.)*1.62-q-(n-.5)*.75*smoothstep(0.,.25,b)-.02; gr=smoothstep(-.02,.20,fx); as=clamp(smoothstep(.22,.95,fx+(n-.5)*.45)*.9+max(0.,b-1.)*.6,0.,1.); }
vec3 tint(){ vec3 c=vC.rgb; float lm=dot(c,vec3(.3,.5,.2)); c=mix(c,vec3(.10+.26*lm)*vec3(1.,.97,.95),gr); float th=1.+.55*F+.35*B; vec3 t=pow(c*.93+.045,vec3(th*.92)); t*=mix(1.,.05,M*.93)*(1.-Vt)*(1.-.35*G); if(vW.w>.1) t=pow(c*.9+.03,vec3(2.1)); t*=1.-.55*as-.55*exp(-abs(fx)*16.)*step(.002,vK.z); return mix(vec3(1.),t,clamp(vK.x,0.,1.)); }
`;
  /* mode 0: a solid tile. 1: a clear tile, tint and light in one step. 2: its tint alone. 3: its light alone */
  const TILE = mode => (mode === 1 ? LOOK.replace('#version 300 es', '#version 300 es\n#extension GL_EXT_blend_func_extended : require') : LOOK) + `
${mode === 1 ? 'layout(location=0,index=0) out vec4 o; layout(location=0,index=1) out vec4 o1;' : 'out vec4 o;'}
uniform vec3 uEye,uLP[${NL}],uAmb,uFire,uSky; uniform float uLW[${NL}],uExp,uDim;
void main(){ look(); age(); ${mode === 2 ? 'o=vec4(pow(tint(),vec3(.4545)),1.); }' : `
 vec3 V0=normalize(uEye-vW.xyz),N=normalize(vN.xyz); bool rim=vW.w>.1; float ph=vK.w; vec2 pp=vD.xy; vec3 wob=vec3(ns(pp*3.+ph*40.),ns(pp*3.+ph*70.+9.),ns(pp*2.+ph*20.+5.))-.5; if(!rim) N=normalize(N+wob*.10); float fl=vF.x; vec3 c=vC.rgb;
 float hot=vK.y*fl,line=0.,fine=.5,vein=0.; if(vK.z>.002){ line=exp(-abs(fx-.02)*(fx>.02?9.:20.)); fine=ns(pp*5.+ph*31.)*.6+ns(pp*13.+ph*17.)*.4; vein=(1.-smoothstep(.0,.05,abs(fine-.5)))*smoothstep(.30,.62,ns(pp*2.3+ph*51.)); }
 vec3 ASH=vec3(.205,.225,.25)*(.60+.66*fine),emb=mix(vec3(1.,.09,.006),vec3(1.,.44,.07),clamp(hot*line*1.15,0.,1.))*hot*(line*(rim?.9:${mode ? '2.6' : '1.5'})+gr*(1.-.6*as)*(vein*.55+.05));
 vec3 dc=vL.xyz-vW.xyz; float core=vL.w/(.55+dot(dc,dc)*1.15)*fl; ${mode ? '' : 'core*=dot(N,dc)>0.?1.:0.;'}
 vec3 R=reflect(-V0,N); float sp=0.,br=0.; for(int i=0;i<5;i++){ vec3 l=uLP[i]-vW.xyz; float q=dot(l,l),a=uLW[i]/(1.+q/16.),k=max(0.,dot(R,l)*inversesqrt(q)),k4=k*k*k*k; k4*=k4; br+=a*k4; k4*=k4; k4*=k4; sp+=a*k4*k4; }
 float fr=.045+.75*pow(1.-clamp(dot(N,V0),0.,1.),5.); vec3 refl=(uFire*(sp*.75+br*.16)*vG.z+uSky*(.25+.75*max(0.,R.y))+uAmb*.35)*fr,e;
 ${mode ? `float gath=rim?1.5:mix(mix(.34,.80,F),.72,B)*(1.-.86*M)*(1.-.30*G);
 e=c*(uFire*(vG.x*.20+vG.y*.42)+uAmb*.30*vG.z)*gath; e+=(c*1.05+c*c*.35)*core*(rim?1.25:mix(mix(.95,1.25,F),1.2,B)*(1.-.90*M)*(1.-.25*G)); e+=c*vF.y*fl*gath*1.1; e*=1.-.85*line*min(1.,vK.y*3.); if(gr>.0){ float lm=dot(e,vec3(.3,.5,.2)); e=mix(e,vec3(.92,.97,1.05)*lm*.20,gr)*(1.-.45*as); e+=ASH*(uFire*(vG.x*.62+vG.y*.25)+uAmb*vG.z)*as*(1.-.3*G)*(1.-.5*M); } e+=emb;`
    : `float sh=(1.-.42*G)*(1.-.10*B)*(1.+.05*F); vec3 col=c; if(vK.z>.002){ col=mix(col,vec3(.016,.012,.011),smoothstep(-.10,.06,fx)); col=mix(col,ASH*.9,as); }
 e=col*(uFire*vG.x+uAmb*vG.z)*sh*(rim?.85:1.); e+=col*core*.9*(1.-.55*gr); e+=emb+vec3(1.,.13,.01)*hot*.05*(1.-as);
 if(vF.y<0.){ refl=uFire*sp*.9*(.3+.7*vG.z)*.12+uFire*br*.035*vG.z+vec3(.030,.038,.052)*(.25+.75*max(0.,N.y)); e*=.7; e+=mix(vec3(.10,.125,.165),uFire*.05,clamp(vG.x*.5,0.,.6))*exp(-max(d1,0.)*22.)*(rim?1.2:.8)*(.45+.55*max(0.,N.y+.35)); }`}
 e=mix(e,vec3(.42,.40,.37)*(uFire*vG.x+uAmb)*(.5+.9*br),Vt*(rim?0.:1.)); e+=refl*${mode ? '1.15*(1.-.5*M)' : '.8'}; vec3 g=pow(1.-exp(-e*uExp*uDim),vec3(.4545))${mode ? '*clamp(vK.x,0.,1.)' : ''}; o=vec4(g,1.); ${mode === 1 ? 'o1=vec4(pow(tint(),vec3(.4545))*(1.-g),1.);' : ''} }`}`;
  /* the colored light and shadows the fire throws through its tiles, seen from the fire */
  const SLIDE = LOOK + `out vec4 o; void main(){ look(); age(); vec3 t=vC.a>.5?pow(tint(),vec3(.55)):vec3(0.); t=mix(t,vec3(1.),vF.y>0.?.62:0.); o=vec4(t,1.); }`;
  /* walls and floors. near: the hearth, with the thrown light and shine worked out at every point; the rest is simpler */
  const ROOM = near => LOOK + `
out vec4 o; uniform vec3 uEye,uLP[${NL}],uAmb,uFire,uSky,uThrow; uniform float uLW[${NL}],uExp,uDim,uPow,uFar; uniform sampler2D tS;
vec3 slide(vec3 w,vec3 n){ vec2 u; if(n.y>.9) u=vec2(w.x/18.+.5,w.z/11.*.5); else if(n.z>.9) u=vec2(w.x/18.+.5,.5+w.y/16.*.5); else return vec3(-1.); bool f=n.y>.9; vec2 lo=vec2(.012,f?.012:.512),hi=vec2(.988,f?.488:.988),c=clamp(u,lo,hi); float off=clamp(max(abs(u.x-c.x),abs(u.y-c.y)*2.)*18.,0.,1.); return mix(textureLod(tS,c,1.6).rgb,vec3(1.),off); }
void main(){ look(); vec3 W=vW.xyz,V0=normalize(uEye-W),Nf=normalize(vN.xyz),N=Nf; float ph=vK.w,cl=vC.a; bool rim=vW.w>.1; vec2 pp=vD.xy; vec3 h=fract(ph*vec3(91.7,47.3,13.1))-.5; if(!rim) N=normalize(N+(vec3(ns(pp*2.+ph*40.),ns(pp*2.+ph*70.+9.),ns(pp*2.+ph*20.+5.))-.5)*.035+h*.05);
 vec3 R=reflect(-V0,N); float dif=0.,sp=0.,br=0.; for(int i=${near ? 0 : 1};i<${near ? NL : 5};i+=${near ? 1 : 3}){ vec3 l=uLP[i]-W; float q=dot(l,l),r=inversesqrt(q),a=uLW[i]/(1.+q/16.); ${near ? 'dif+=a*max(0.,dot(N,l)*r);' : 'a*=1.8;'} float k=max(0.,dot(R,l)*r),k4=k*k*k*k; k4*=k4; br+=a*k4; k4*=k4; k4*=k4; sp+=a*k4*k4; }
 ${near ? `vec3 sl=slide(W,Nf); vec3 l=uThrow-W; float q=dot(l,l),kd=uPow/(1.+q/20.)*max(0.,dot(N,l)*inversesqrt(q)); vec3 big=sl.x<0.?vec3(kd*.55):sl*kd; float ao=Nf.y>.9?1.-.55*exp(-max(0.,W.z)*1.3):1.-.55*exp(-max(0.,W.y)*1.5);
 vec3 lit=(uFire*(dif*.13+big*.72)+uAmb*.42)*vG.z;` : `float ao=1.,far=exp(-max(0.,length(W-vec3(0.,6.,10.))-10.)/uFar); sp*=vG.z; br*=vG.z; vec3 lit=uFire*vG.x*2.6+uAmb*(.10+.42*far);`}
 vec3 c=vC.rgb; float sh=(1.-.5*G)*(1.-.12*B)*(rim?.7:1.); vec3 e; if(cl>.5){ float ga=mix(mix(.55,.95,F),.9,B)*(1.-.85*M); e=c*lit*ga*.50*ao+c*vF.y*ga; } else e=c*lit*sh*ao; e=mix(e,vec3(.42,.40,.37)*lit*(.5+.6*br),Vt*(rim?0.:1.));
 float fr=.05+.80*pow(1.-clamp(dot(N,V0),0.,1.),5.); e+=(uFire*(sp*.7+br*.12)*(Nf.y>.9?1.6:.7)+uSky*${near ? '1.' : '.5'})*fr*ao; vec3 g=pow(1.-exp(-e*uExp*uDim),vec3(.4545)); g+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; o=vec4(g,1.); }`;
  const HVS = `#version 300 es
in vec4 iH; in float iS; uniform mat4 uVP; uniform vec3 uEye; out vec3 vU; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 f=normalize(uEye-iH.xyz),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x); vU=vec3(p,iS); gl_Position=uVP*vec4(iH.xyz+f*iH.w*.45+(x*p.x+y*p.y)*iH.w*1.9,1.); }`, HFS = `#version 300 es
precision mediump float; in vec3 vU; uniform float uDim; out vec4 o; void main(){ float r=length(vU.xy),a=max(0.,1.-r); o=vec4(vec3(1.,.42,.12)*a*a*a*.26*vU.z*uDim,0.); }`;
  /* one tile: 8 points round it. Per point: corner, which of its two, height, is it the edge. Tiles with three corners fold the fourth away */
  const mesh = (thick, both, edge) => { const o = [], h = thick / 2, v = (i, z, e) => o.push(i >> 1, i & 1, z, e); for (let i = 1; i < 7; i++) { v(0, h, 0); v(i, h, 0); v(i + 1, h, 0); if (both) { v(0, -h, 0); v(i + 1, -h, 0); v(i, -h, 0); } } if (edge) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; v(i, -h, 1); v(j, -h, 1); v(j, h, 1); v(i, -h, 1); v(j, h, 1); v(i, h, 1); } return new Float32Array(o); };
  const thrown = (P, wall) => { const m = new Float32Array(16), h = P[wall ? 2 : 1], k = 2 / (wall ? 16 : 11); m[0] = h / 9; m[15] = h; m[13] = -h; if (wall) { m[8] = -P[0] / 9; m[5] = k * h; m[9] = 1 - k * P[1]; m[11] = -1; } else { m[4] = -P[0] / 9; m[9] = k * h; m[5] = 1 - k * P[2]; m[7] = -1; } return m; };

  class Scene {
    constructor(gl, m) {
      this.gl = gl; const T = Yule.tiles, P = V().program, N = ['aI', 'aJ', 'iP', 'iQ', 'iC', 'iK', 'iL', 'iV'], x = !Scene.plain && gl.getExtension('WEBGL_blend_func_extended'); this.both = x && Scene.works(gl, x) ? x.SRC1_COLOR_WEBGL : 0; this.stride = T.STRIDE * 4;
      this.pr = { solid: P(gl, VS, TILE(0), N), slide: P(gl, VS, SLIDE, N), near: P(gl, VS, ROOM(true), N), far: P(gl, VS, ROOM(false), N), halo: P(gl, HVS, HFS, ['iH', 'iS']) }; if (this.both) try { this.pr.clear = P(gl, VS, TILE(1), N); } catch (e) { console.warn('Yule: ' + e.message); this.both = 0; } if (!this.both) { this.pr.dye = P(gl, VS, TILE(2), N); this.pr.lit = P(gl, VS, TILE(3), N); }
      this.bufs = []; this.vaos = []; const buf = (d, u) => { const b = gl.createBuffer(); this.bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (d) gl.bufferData(gl.ARRAY_BUFFER, d, u || gl.STATIC_DRAW); return b; }, me = a => ({ b: buf(a), n: a.length / 4 });
      this.full = me(mesh(T.THICK, true, true)); this.face = me(mesh(T.THICK, false, false)); this.flat = me(mesh(T.THICK, true, false));
      this.corners = new Float32Array(48); T.SHAPES.forEach((c, s) => { for (let k = 0; k < 4; k++) { const p = c[k] || [0, 0]; this.corners[s * 8 + k * 2] = p[0]; this.corners[s * 8 + k * 2 + 1] = p[1]; } }); this.pal = new Float32Array(72); this.pal.set(T.RGB.flat());
      const st = this.stride, h = buf(m.hearth), s = buf(m.shell); this.hearth = [this.vao(this.full, h, 0), m.hearth.byteLength / st, this.full.n]; const all = m.shell.byteLength / st; this.shell = [[this.vao(this.full, s, 0), m.near, this.full.n], [this.vao(this.face, s, m.near * st), all - m.near, this.face.n]];
      this.moving = { b: buf(), cap: 0 }; this.hand = { b: buf(), cap: 0 }; this.halo = { b: buf(), cap: 0 }; this.va = [this.vao(this.full, this.moving.b, 0), this.vao(this.full, this.moving.b, 0), this.vao(this.flat, this.moving.b, 0)]; this.handVa = this.vao(this.full, this.hand.b, 0); this.hva = gl.createVertexArray();
      this.lamps = new Float32Array([-3.6, 6, 5, 0, 7.4, 4.6, 3.6, 6, 5, 0, 2.4, 8.6, 0, 4.4, 14, 0, 11, 3]); this.grain(); this.target(); this.rod = this.makeRod(); this.take(m);
    }
    /* tint and light in one step needs two colors from one point. Try it on one dot before trusting it. */
    static works(gl, x) {
      let ok = false, t, f, p; try { p = V().program(gl, `#version 300 es\nvoid main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; gl_Position=vec4(q,0.,1.); }`, `#version 300 es\n#extension GL_EXT_blend_func_extended : require\nprecision mediump float; layout(location=0,index=0) out vec4 o; layout(location=0,index=1) out vec4 o1; void main(){ o=vec4(.2,.1,0.,1.); o1=vec4(.5,1.,.25,1.); }`);
        t = gl.createTexture(); f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, 1, 1); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clearColor(.6, .6, .6, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, x.SRC1_COLOR_WEBGL); gl.useProgram(p.p); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); const a = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a); ok = !gl.getError() && [.5, .7, .15].every((v, i) => Math.abs(a[i] / 255 - v) < .02); } catch (e) { ok = false; }
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (t) gl.deleteTexture(t); if (f) gl.deleteFramebuffer(f); if (p) gl.deleteProgram(p.p); return ok;
    }
    grain() { const gl = this.gl, n = 128, d = new Uint8Array(n * n), r = Yule.rng('grain'); for (let i = 0; i < d.length; i++) d[i] = r() * 256; const t = this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    target() { const gl = this.gl, s = this.size = 512, t = this.cast = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, s, s); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    vao(me, b, at, va) { const gl = this.gl; if (!va) this.vaos.push(va = gl.createVertexArray()); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, me.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, this.stride, at + i * 16); gl.vertexAttribDivisor(2 + i, 1); } gl.bindVertexArray(null); return va; }
    fill(d, data, bytes) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, d.b); if (bytes > d.cap) { d.cap = Math.max(1024, bytes * 1.4 | 0); gl.bufferData(gl.ARRAY_BUFFER, d.cap, gl.DYNAMIC_DRAW); } if (bytes) gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(data, 0, bytes)); }
    take(m) {
      const gl = this.gl, [s, c] = m.count; this.fill(this.moving, m.a, (s + c) * this.stride); this.vao(this.full, this.moving.b, s * this.stride, this.va[1]); this.vao(this.flat, this.moving.b, 0, this.va[2]); this.n = m.count; this.cut = m.cut; this.ms = m.ms; this.level = m.level; this.to = [...m.power, ...m.amb, m.throwPower]; if (!this.power) { this.power = Float32Array.from(m.power); this.amb = [...m.amb]; this.pow = m.throwPower; } this.throwAt = m.throwAt; this.throwBack = m.throwBack; this.fresh = true;
      const h = new Float32Array(m.halos); this.fill(this.halo, h.buffer, h.byteLength); this.haloN = h.length / 5; gl.bindVertexArray(this.hva); gl.bindBuffer(gl.ARRAY_BUFFER, this.halo.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(0, 1); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(1, 1); gl.bindVertexArray(null); return [m.a];
    }
    step(dt) { const k = 1 - Math.exp(-dt * 16), t = this.to; for (let i = 0; i < NL; i++) this.power[i] += (t[i] - this.power[i]) * k; for (let i = 0; i < 3; i++) this.amb[i] += (t[NL + i] - this.amb[i]) * k; this.pow += (t[NL + 3] - this.pow) * k; }
    /* each controller is a wand: a square column of small rectangles with a pyramid on top */
    makeRod() { const T = Yule.tiles, k = .25, w = k / 2, o = [], c = T.COLOR, col = [c.red, c.orange, c.yellow, c.green]; for (let i = 0; i < 4; i++) { const z = .75 - i * .5, D = [[1, 0], [0, 1], [-1, 0], [0, -1]]; for (const [x, y] of D) { const u = [-y, x], at = (a, b) => [x * w + u[0] * a, y * w + u[1] * a, z + b]; o.push([Yule.outward(T.R, [at(w, -.5), at(w, 0), at(-w, 0), at(-w, -.5)], [0, 0, z - .25], k), col[i]]); } } const z = -1.25, q = [[w, w, z], [-w, w, z], [-w, -w, z], [w, -w, z]], tip = [0, 0, z - k * Math.SQRT1_2]; for (let i = 0; i < 4; i++) o.push([Yule.outward(T.E, [q[i], q[(i + 1) % 4], tip], [0, 0, z], k), c.pink]); return o; }
    hands(list) { this.handN = list.length * this.rod.length; if (!this.handN) return; const { qmul, turn } = V(), S = this.stride / 4, a = this.hb && this.hb.length >= this.handN * S ? this.hb : (this.hb = new Float32Array(this.handN * S)); let i = 0; for (const h of list) for (const [t, c] of this.rod) { const p = turn(h.q, ...t.p), q = qmul(h.q, t.q), o = i++ * S; a.set([p[0] + h.p[0], p[1] + h.p[1], p[2] + h.p[2], t.k, ...q, c, c, 0, t.s, 1, 0, 0, .5, 0, 0, 0, 0, .8, .4, 0, 0], o); } this.fill(this.hand, a.buffer, this.handN * this.stride); }
    /* the thrown light, once for each picture of the fire and for both eyes */
    before(time) { if (!this.fresh) return; this.fresh = false; const gl = this.gl, p = this.pr.slide, s = this.size, n = this.n[0] + this.n[1]; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.enable(gl.SCISSOR_TEST); this.set(p, null, [0, 0, 0], time, 1); gl.bindVertexArray(this.va[2]);
      for (const w of [0, 1]) { gl.viewport(0, w * s / 2, s, s / 2); gl.scissor(0, w * s / 2, s, s / 2); gl.uniformMatrix4fv(p.u.uVP, false, thrown(w ? this.throwBack : this.throwAt, w)); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.flat.n, n); }
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.cullFace(gl.BACK); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.cast); gl.generateMipmap(gl.TEXTURE_2D); }
    set(p, VP, eye, time, dim) { const gl = this.gl, u = p.u; gl.useProgram(p.p); if (VP) gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uEye, eye); gl.uniform2fv(u.uS, this.corners); gl.uniform3fv(u.uPal, this.pal); gl.uniform3fv(u.uLP, this.lamps); gl.uniform1fv(u.uLW, this.power); gl.uniform1f(u.uTime, time); gl.uniform3fv(u.uAmb, this.amb); gl.uniform3f(u.uFire, 2.9, 1.42, .58); gl.uniform3f(u.uSky, .030, .036, .055); gl.uniform1f(u.uExp, 1.15); gl.uniform1f(u.uDim, dim); gl.uniform1f(u.uPow, this.pow); gl.uniform1f(u.uFar, 14); gl.uniform3fv(u.uThrow, this.throwAt); gl.uniform1i(u.tN, 0); gl.uniform1i(u.tS, 1); }
    draw(VP, eye, look, time, dim) {
      const gl = this.gl, P = this.pr, go = (va, n, verts) => { if (!n) return; gl.bindVertexArray(va); gl.drawArraysInstanced(gl.TRIANGLES, 0, verts, n); }, F = this.full.n; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.cast); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); this.set(P.solid, VP, eye, time, dim); go(this.handVa, this.handN, F); go(this.va[0], this.n[0], F); this.set(P.near, VP, eye, time, dim); go(...this.hearth); this.set(P.far, VP, eye, time, dim); for (const s of this.shell) go(...s);
      gl.enable(gl.BLEND); gl.depthMask(false); const n = this.n[1]; if (this.both) { gl.blendFunc(gl.ONE, this.both); this.set(P.clear, VP, eye, time, dim); go(this.va[1], n, F); }
      else { this.set(P.dye, VP, eye, time, dim); this.set(P.lit, VP, eye, time, dim); gl.bindVertexArray(this.va[1]); const st = this.stride, at0 = this.n[0]; gl.bindBuffer(gl.ARRAY_BUFFER, this.moving.b); for (let c = 0; c + 1 < this.cut.length; c++) { const a = this.cut[c], k = this.cut[c + 1] - a; if (!k) continue; for (let i = 0; i < 6; i++) gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, st, (at0 + a) * st + i * 16); gl.useProgram(P.dye.p); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.drawArraysInstanced(gl.TRIANGLES, 0, F, k); gl.useProgram(P.lit.p); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.drawArraysInstanced(gl.TRIANGLES, 0, F, k); } }
      gl.disable(gl.CULL_FACE); if (this.haloN) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); const p = P.halo; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform3fv(p.u.uEye, eye); gl.uniform1f(p.u.uDim, dim); gl.bindVertexArray(this.hva); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.haloN); } gl.depthMask(true); gl.disable(gl.BLEND);
    }
    end() { const gl = this.gl; for (const b of this.bufs) gl.deleteBuffer(b); for (const v of [...this.vaos, this.hva]) gl.deleteVertexArray(v); for (const k in this.pr) gl.deleteProgram(this.pr[k].p); gl.deleteTexture(this.tex); gl.deleteTexture(this.cast); gl.deleteFramebuffer(this.fb); }
  }

  const parts = ['shared/tiles.js', 'shared/bodies.js', 'shared/render.js', 'fireplace.js'];
  Yule.world = {
    unit: .075, floor: -4, stand: 27, close: 18.5, distant: 42, pace: 2, fire: [0, 4, 4.6], sign: [0, 1.2, 18.5], signWide: 4.5, eye: 15.3, TICK: Yule.logs.magnetTileFire.TICK, ordered: true, Scene, worker: background, looks: () => Yule.logs.magnetTileFire.looks,
    sources() { return Yule.vr.parts(parts); },
  };
  Yule.vr.offer();
}
