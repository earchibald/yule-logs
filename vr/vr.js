/* vr.js: sit by a yule log in a VR headset. The same file for every fire.
   A fire page loads it only after the browser says that it can show immersive VR, so nobody else sees any of this.
   It adds one button to the start card and one to the small controls, runs the VR session, and puts the sound
   where the fire is. What is drawn comes from the fire's own file next to this one (cubes.js), as Yule.world:
     { unit, floor, stand, fire, TICK, sources(), worker(), Scene }
   Lengths inside a world are its own units. unit: metres in one of them. floor: height of the room's floor.
   stand: how far in front of the back wall the viewer starts. fire: the middle of the flames. */
var Yule = globalThis.Yule || (globalThis.Yule = {});
{
  const $ = id => document.getElementById(id), now = () => performance.now(), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const FACE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5h16a1.5 1.5 0 0 1 1.5 1.5v5.5A1.5 1.5 0 0 1 20 17h-4.2l-2-2.6a2.3 2.3 0 0 0-3.6 0L8.2 17H4a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 4 8.5z"/></svg>';

  /* ---- 4 by 4 matrices, column by column, and turns [x, y, z, w] */
  const mul = (a, b, o = new Float32Array(16)) => { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const turn = (q, x, y, z) => { const a = 2 * (q[1] * z - q[2] * y), b = 2 * (q[2] * x - q[0] * z), c = 2 * (q[0] * y - q[1] * x); return [x + q[3] * a + q[1] * c - q[2] * b, y + q[3] * b + q[2] * a - q[0] * c, z + q[3] * c + q[0] * b - q[1] * a]; };

  /* ---- the sign: a few words by the hearth that come when a controller is used and go by themselves */
  const SIGN = { vs: `#version 300 es
uniform mat4 uVP; uniform vec3 uAt,uX,uY; out vec2 vU; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); vU=vec2(p.x,1.-p.y); p=p*2.-1.; gl_Position=uVP*vec4(uAt+uX*p.x+uY*p.y,1.); }`, fs: `#version 300 es
precision mediump float; uniform sampler2D tA; uniform float uK; in vec2 vU; out vec4 o; void main(){ o=texture(tA,vU)*uK; }` };
  class Sign {
    constructor(gl) {
      this.gl = gl; this.p = Yule.vr.program(gl, SIGN.vs, SIGN.fs); this.va = gl.createVertexArray(); this.c = document.createElement('canvas'); this.c.width = 1024; this.c.height = 400; this.t = gl.createTexture(); this.k = 0; this.until = 0;
      gl.bindTexture(gl.TEXTURE_2D, this.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    write(rows, foot) {
      const key = JSON.stringify([rows, foot]); if (key === this.key) return; this.key = key; const g = this.c.getContext('2d'), W = 1024, H = 400, font = (w, s) => `${w} ${s}px ui-rounded,"Trebuchet MS",system-ui,sans-serif`; g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(28,11,5,.93)'; g.strokeStyle = '#5a2a12'; g.lineWidth = 8; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 34); g.fill(); g.stroke(); g.textBaseline = 'middle';
      rows.forEach(([a, b], i) => { const y = 62 + i * 70; g.font = font(800, 40); g.fillStyle = '#ffb25c'; g.fillText(a, 52, y); g.font = font(500, 40); g.fillStyle = '#ffeedd'; g.fillText(b, 330, y); });
      g.font = font(500, 28); g.fillStyle = '#c9a68a'; g.fillText(foot, 52, H - 46); const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    }
    show(ms) { this.until = Math.max(this.until, now() + ms); }
    step(dt) { this.k = clamp(this.k + (now() < this.until ? dt * 4 : -dt * 1.6), 0, 1); return this.k > 0; }
    draw(VP, at, half) { const gl = this.gl, p = this.p, c = .5, s = .87; gl.useProgram(p.p); gl.bindVertexArray(this.va); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.t); gl.uniform1i(p.u.tA, 0); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform1f(p.u.uK, this.k); gl.uniform3fv(p.u.uAt, at); gl.uniform3f(p.u.uX, half, 0, 0); gl.uniform3f(p.u.uY, 0, half * .39 * s, -half * .39 * c); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.disable(gl.BLEND); }
  }

  /* ---- sound that stays where the fire is while the head turns. The sounds themselves are the page's own. */
  const roomSound = (ctx, seed) => {
    class RoomSound extends Yule.FireSound {
      constructor() {
        super(ctx, seed, true); const G = v => { const g = ctx.createGain(); g.gain.setValueAtTime(v, ctx.currentTime); return g; }; this.fade.disconnect();
        this.bus = ctx.createDynamicsCompressor(); this.bus.threshold.value = -14; this.bus.ratio.value = 3; this.bus.attack.value = .003; this.bus.release.value = .18; this.bus.connect(ctx.destination);
        this.from = this.place(); this.fade.connect(this.from); this.from.connect(this.bus); this.cracks = G(0); this.crackFade = G(1); this.cracks.connect(this.crackFade); this.crackFade.connect(this.bus); this.at = [0, 0, 0];
      }
      place() { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.2; p.rolloffFactor = .8; return p; }
      move(p, w) { if (p.positionX) { p.positionX.value = w[0]; p.positionY.value = w[1]; p.positionZ.value = w[2]; } else p.setPosition(...w); }
      volume(v, s) { super.volume(v, s); if (this.cracks) this.glide(this.cracks.gain, v * v * 1.25, s || .15); }
      hush(on) { super.hush(on); if (this.crackFade) this.glide(this.crackFade.gain, on ? 0 : 1, .3); }
      crack(ev, at, w) {                                       // each crackle comes from its own spot in the fire
        if (this.live > 20) return; const o = Yule.makeHit(ev.kind, ev.e, ctx.sampleRate, this.r), b = ctx.createBuffer(1, o.length, ctx.sampleRate); b.getChannelData(0).set(o); const s = ctx.createBufferSource(), g = ctx.createGain(), p = this.place(); s.buffer = b; g.gain.value = .8; this.move(p, w);
        s.connect(g); g.connect(p); p.connect(this.cracks); this.live++; s.onended = () => { this.live--; s.disconnect(); g.disconnect(); p.disconnect(); }; s.start(Math.max(at, ctx.currentTime));
      }
      listen(p, f, u) { const l = ctx.listener, set = (n, v) => { l[n].value = v; }; if (l.positionX) { set('positionX', p[0]); set('positionY', p[1]); set('positionZ', p[2]); set('forwardX', f[0]); set('forwardY', f[1]); set('forwardZ', f[2]); set('upX', u[0]); set('upY', u[1]); set('upZ', u[2]); } else { l.setPosition(...p); l.setOrientation(...f, ...u); } }
    } return new RoomSound();
  };

  /* where the middle of the head is, for fires that draw clear things far to near */
  let head = null; const where = () => head || { eye: [0, Yule.world.eye || 40, Yule.world.stand], toward: [0, -.35, -.94] };

  /* ---- a fire being worked out in the background, so that drawing never waits for it */
  class Burning {
    constructor(world, look) {
      this.look = look; this.seed = Date.now().toString(36) + Math.random().toString(36).slice(2); const url = URL.createObjectURL(new Blob([world.sources().join('\n;\n'), '\n;(', world.worker.toString(), ')();'], { type: 'text/javascript' }));
      this.w = new Worker(url); this.got = null; this.busy = true; this.dead = false;
      this.ready = new Promise((ok, no) => { this.w.onmessage = e => { const m = e.data; if (m.wrong) return no(new Error(m.wrong)); this.busy = false; if (m.kind === 'made') { this.made = m; URL.revokeObjectURL(url); ok(m); } else this.got = m; }; this.w.onerror = e => { this.dead = true; no(new Error(e.message || 'The fire could not be worked out')); }; }); this.ready.catch(() => {});
      this.steps = 1; this.w.postMessage({ kind: 'make', seed: this.seed, look, ...where() });
    }
    ask(spare) { if (this.busy || this.got || this.dead) return; this.busy = true; this.w.postMessage({ kind: 'tick', spare, steps: this.steps, ...where() }, spare || []); }
    end() { this.dead = true; this.w.terminate(); }
  }

  let session = null, waiting = null, opening = false;
  const looks = () => { const s = Yule.now && Yule.now.set, a = Yule.world.looks(); return !s || s.look === 'surprise' ? Math.random() * a.length | 0 : Math.max(0, a.indexOf(s.look)); };

  const fits = b => { const s = Yule.now && Yule.now.set; return b && !b.dead && (!s || s.look === 'surprise' || b.look === looks()); };

  /* the page's own fire rests while the headset shows this one */
  let rest = null;
  function restPage(on) {
    const n = Yule.now; if (!n) return; if (on) { const R = n.renderer, s = n.sound; rest = { R, was: R && R.ready, bake: R && R.bakeStep, s }; if (R) { R.bakeStep = () => 0; R.ready = false; } if (s) { rest.keep = () => { if (rest && s.ctx.state === 'running') s.ctx.suspend(); }; s.ctx.addEventListener('statechange', rest.keep); s.ctx.suspend(); } }
    else if (rest) { const { R, was, s, keep } = rest; rest = null; if (R) { delete R.bakeStep; R.ready = was; } if (s) { s.ctx.removeEventListener('statechange', keep); s.ctx.resume(); } }
  }

  async function enter() {
    if (session || opening) return; opening = true; const world = Yule.world; let ctx = null, sound = null, S, gl, canvas;
    try {
      const A = window.AudioContext || window.webkitAudioContext; try { ctx = new A({ latencyHint: 'interactive' }); ctx.resume(); } catch (e) { ctx = null; }
      S = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local'], optionalFeatures: ['local-floor'] });
    } catch (e) { opening = false; if (ctx) ctx.close(); if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') note('The headset didn\'t open the fire (' + e.message + ').'); return; }
    session = S; opening = false; restPage(true); let ended = false, cur = null, next = null, scene = null, sign = null;
    const over = () => { if (ended) return; ended = true; session = null; if (sound) sound.hush(true); if (ctx) setTimeout(() => ctx.close(), 400); if (cur) cur.end(); if (next) next.end(); if (scene) scene.end(); const x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); head = null; restPage(false); waiting = new Burning(world, looks()); };
    S.addEventListener('end', over);
    try {
      canvas = document.createElement('canvas'); gl = canvas.getContext('webgl2', { xrCompatible: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no WebGL 2'); if (gl.makeXRCompatible) await gl.makeXRCompatible();
      // Drawn a little finer than the headset asks for. It steps down by itself if that is too much.
      let scale = 1; try { scale = clamp(XRWebGLLayer.getNativeFramebufferScaleFactor(S), 1, 1.2); } catch (e) { /* not said */ }
      const layer = new XRWebGLLayer(S, gl, { antialias: true, alpha: false, depth: true, framebufferScaleFactor: scale }); if ('fixedFoveation' in layer) layer.fixedFoveation = .4;
      const near = .04, far = 40; S.updateRenderState({ baseLayer: layer, depthNear: near, depthFar: far });
      const rates = S.supportedFrameRates; if (rates && rates.length && S.updateTargetFrameRate) { const r = [...rates].filter(v => v >= 72).sort((a, b) => a - b)[0]; if (r) S.updateTargetFrameRate(r).catch(() => {}); }
      let space, lift = 0; try { space = await S.requestReferenceSpace('local-floor'); } catch (e) { space = await S.requestReferenceSpace('local'); lift = -1.15; }
      sign = new Sign(gl);

      /* where the fireplace stands in the room: in front of wherever the person looks when it opens */
      const U = world.unit, place = { x: 0, z: 0, yaw: 0, away: world.stand, set: false }, M = new Float32Array(16), toRoom = p => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
      const put = () => { const c = Math.cos(place.yaw) * U, s = Math.sin(place.yaw) * U; M.set([c, 0, -s, 0, 0, U, 0, 0, s, 0, c, 0, place.x - s * place.away, lift - world.floor * U, place.z - c * place.away, 1]); if (sound) sound.move(sound.from, toRoom(world.fire)); };
      const inv = p => { const x = p[0] - M[12], y = p[1] - M[13], z = p[2] - M[14], k = 1 / (U * U); return [(M[0] * x + M[1] * y + M[2] * z) * k, (M[4] * x + M[5] * y + M[6] * z) * k, (M[8] * x + M[9] * y + M[10] * z) * k]; }, back = () => [0, -Math.sin(place.yaw / 2), 0, Math.cos(place.yaw / 2)];
      put();

      let late = 0, on = !!ctx, dim = 1, want = 1, due = 0, tick0 = 0, level0 = .5, spare = null, first = true, t0 = now(), before = 0, frames = 0, sum = 0, worst = 0, slow = 0, step = 0, fps = 0, blink = null, wrong = null; const held = new Map();
      const DT = 1000 / world.TICK, vol = () => Yule.now ? Yule.now.set.volume : .6;
      if (!fits(waiting)) { if (waiting) waiting.end(); waiting = null; } cur = waiting || new Burning(world, looks()); waiting = null; cur.ready.then(m => { if (ended) return; scene = new world.Scene(gl, m); due = 0; if (ctx) { sound = roomSound(ctx, cur.seed); put(); sound.volume(on ? vol() : 0, 2.5); } cur.ask(); want = 1; dim = 0; }).catch(e => { wrong = e; });
      const rebuild = () => { if (next || !scene) return; next = new Burning(world, looks()); const n = next; n.ready.then(m => { if (!ended) blink = () => { scene.end(); scene = new world.Scene(gl, m); cur.end(); cur = n; next = null; first = true; due = 0; spare = null; cur.ask(); }; }).catch(() => { next = null; }); };
      const mute = () => { on = !on; if (sound) sound.volume(on ? vol() : 0); };
      const nearer = d => { const a = clamp(place.away + d, world.close, world.distant); if (a !== place.away) blink = () => { place.away = a; put(); }; };
      const rows = () => [['A or X', next ? 'Building a new fire…' : 'Build a new fire'], ['B or Y', on ? 'Turn the sound off' : 'Turn the sound on'], ['Stick', 'Move the fire nearer or farther'], ['Trigger', 'Show this sign']];
      const heardAt = ms => { let s = null; try { s = ctx.getOutputTimestamp && ctx.getOutputTimestamp(); } catch (e) { /* older browser */ } if (s && s.performanceTime > 0 && s.contextTime > 0 && Math.abs(s.contextTime - ctx.currentTime) < 1 && Math.abs(s.performanceTime - now()) < 1000) return s.contextTime + (ms - s.performanceTime) / 1000; return ctx.currentTime + (ms - now()) / 1000 - (ctx.outputLatency || ctx.baseLatency || 0); };

      S.addEventListener('select', () => sign.show(6000)); S.addEventListener('visibilitychange', () => { const v = S.visibilityState !== 'hidden'; if (sound) sound.hush(!v); before = 0; });
      function hands(frame, dt) {
        const out = []; for (const src of S.inputSources) {
          const g = src.gamepad; if (g && src.targetRayMode === 'tracked-pointer') { const h = held.get(src) || {}, b = i => !!(g.buttons[i] && g.buttons[i].pressed), y = g.axes.length > 3 ? g.axes[3] : g.axes[1] || 0, d = { a: b(4), b: b(5), y: Math.abs(y) > .7 ? Math.sign(y) : Math.abs(y) < .3 ? 0 : h.y || 0 };
            if (d.a && !h.a) { rebuild(); sign.show(4000); } if (d.b && !h.b) { mute(); sign.show(3000); } if (d.y && d.y !== h.y) nearer(d.y * world.pace); held.set(src, d); }
          if (src.gripSpace && !src.hand) { const p = frame.getPose(src.gripSpace, space); if (p) { const o = p.transform.position, q = p.transform.orientation; out.push({ p: inv([o.x, o.y, o.z]), q: qmul(back(), [q.x, q.y, q.z, q.w]) }); } }
        } return out;
      }
      /* the fire's own clock: its picture changes TICK times a second, its sounds are booked for that moment */
      function burn(t) {
        const m = cur.got; if (!m) return; if (!due || t - due > 600) { due = t; } if (t + 5 < due) return; cur.got = null; const old = scene.take(m); if (first) { first = false; level0 = m.level; }
        const n = m.steps || 1; due += DT * n; if (t - due > DT) due = t; cur.ask(old);
        if (m.ms) { late = late * .9 + m.ms * .1; if (world.ordered && late > DT * n * .85 && n < 3) { cur.steps = n + 1; late = 0; } } }   // too much to work out in time: the same fire, with fewer pictures a second
      function hear() { const m = cur.got; if (!m || m.heard || !sound || !on || ctx.state !== 'running') return; m.heard = true; const t = due || now(); for (const e of m.events) sound.crack(e, heardAt(t + (e.tick - m.n + (m.steps || 1) - 1) * DT), toRoom([e.x, world.fire[1], world.fire[2]])); sound.bed(m.level, m.level - level0, heardAt(t)); level0 = m.level; }
      /* keep the headset's own pace: if pictures come late, draw the edges of the view, then all of it, a little coarser */
      function pace(dt) { frames++; sum += dt; worst = Math.max(worst, dt); if (sum < 1.5) return; fps = frames / sum; const goal = S.frameRate || 72; slow = fps < goal * .93 ? slow + 1 : 0; if (slow > 1 && step < 3) { slow = 0; step++; if ('fixedFoveation' in layer) layer.fixedFoveation = [.4, 1, 1, 1][step]; } frames = 0; sum = 0; worst = 0; }

      Yule.vr.now = { get scene() { return scene; }, get fps() { return fps; }, get look() { return cur.look; }, get step() { return step; }, get sound() { return sound; }, place, session: S, layer, sign };
      const VP = new Float32Array(16);
      const draw = (t, frame) => {
        if (ended) return; S.requestAnimationFrame(draw); const T = now(), dt = before ? Math.min(.1, (T - before) / 1000) : .014; if (before) pace((T - before) / 1000); before = T;
        const pose = frame.getViewerPose(space); if (wrong) { S.end().catch(() => {}); note('The fire can\'t be shown in the headset (' + wrong.message + ').'); return; }
        if (pose && !place.set && T - t0 > 250) { const o = pose.transform.position, q = pose.transform.orientation, f = turn([q.x, q.y, q.z, q.w], 0, 0, -1); if (Math.hypot(f[0], f[2]) > .2) { place.yaw = Math.atan2(-f[0], -f[2]); place.x = o.x; place.z = o.z; } place.set = true; put(); sign.show(12000); }
        if (pose) { const o = pose.transform.position, m = pose.transform.matrix; head = { eye: inv([o.x, o.y, o.z]), toward: turn(back(), -m[8], -m[9], -m[10]) }; } const sticks = hands(frame, dt); if (scene) { hear(); burn(T); } else if (place.set) sign.show(500);
        if (blink) { dim -= dt * 7; if (dim <= 0) { dim = 0; blink(); blink = null; } } else dim = Math.min(want, dim + dt * (T - t0 < 3000 ? .8 : 5));
        if (scene && scene.before) scene.before(T / 1000 % 1000); gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (!pose) return;
        if (sound) { const m = pose.transform.matrix; sound.listen([m[12], m[13], m[14]], [-m[8], -m[9], -m[10]], [m[4], m[5], m[6]]); }
        if (sign.step(dt)) sign.write(rows(), !scene ? 'The fire is being built. It takes a few seconds.' : fps ? Math.round(fps) + ' pictures a second' + (step ? ', drawn lighter' : '') + '. The headset\'s own button leaves.' : 'The headset\'s own button leaves.');
        if (scene) { scene.step(dt); scene.hands(sticks); }
        for (const v of pose.views) { if (step > 1 && v.requestViewportScale) v.requestViewportScale(step > 2 ? .7 : .85); const p = layer.getViewport(v); if (!p || !p.width) continue; gl.viewport(p.x, p.y, p.width, p.height); mul(mul(v.projectionMatrix, v.transform.inverse.matrix), M, VP); const o = v.transform.position, m = v.transform.matrix, r = back(), look = turn(r, -m[8], -m[9], -m[10]);
          if (scene) scene.draw(VP, inv([o.x, o.y, o.z]), look, T / 1000 % 1000, place.set ? dim : 0); if (sign.k && place.set) sign.draw(VP, world.sign, world.signWide); }
        gl.bindVertexArray(null);
      };
      S.requestAnimationFrame(draw);
    } catch (e) { console.error(e); S.end().catch(() => {}); over(); note('The fire can\'t be shown in the headset (' + e.message + ').'); }
  }
  const note = t => { const n = $('note'); if (!n) return; n.textContent = t; n.hidden = false; setTimeout(() => { n.hidden = true; }, 9000); };

  Yule.vr = {
    enter, now: null, mul, qmul, turn,
    /* the page's own scripts, by the names their build gave them */
    parts(names) { const all = [...document.scripts].map(s => s.textContent); return names.map(p => { const s = all.find(t => { const h = t.slice(0, 200); return h.includes('/* ==== ') && h.split('==== */')[0].includes(p); }); if (!s) throw new Error('part of the fire is missing: ' + p); return s; }); },
    program(gl, vs, fs, names) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } (names || []).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i), k = x.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, x.name); } return { p, u }; },
    /* called by the world's file once it is there */
    offer() {
      const go = e => { if (e) e.stopPropagation(); enter(); }, row = document.querySelector('#card .row'), tools = $('tools'), a = document.createElement('button'), b = document.createElement('button');
      a.id = 'vrcard'; a.innerHTML = FACE + 'Sit by it in VR'; a.onclick = go; if (row) row.append(a); b.id = 'vrb'; b.innerHTML = FACE; b.title = 'Sit by it in VR'; b.setAttribute('aria-label', b.title); b.onclick = go; if (tools) tools.insertBefore(b, $('more'));
      const s = document.createElement('style'); s.textContent = '#vrcard svg{width:26px;height:26px;margin-right:8px;vertical-align:-6px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}'; document.head.append(s);
      waiting = new Burning(Yule.world, looks());              // started now, so it is burning by the time the headset opens
    },
  };
}
