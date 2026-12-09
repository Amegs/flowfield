'use strict';
/* ============ Visuals: WebGL aurora background + audio-reactive particle sphere ============
   Everything moves slowly and smoothly on purpose: no flashing or strobing. */
const Viz = (() => {
  /* ---------- WebGL background ---------- */
  const bg = document.getElementById('bg');
  const gl = bg.getContext('webgl', { antialias:false, alpha:false, preserveDrawingBuffer:false });
  let prog = null, uni = {};
  if (gl){
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = `precision mediump float;
uniform vec2 res;uniform float t;uniform vec3 c1;uniform vec3 c2;uniform float lvl;uniform float dim;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*n(p);p=m*p;a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/res;vec2 p=(gl_FragCoord.xy-.5*res)/res.y;float tt=t*.035;
  vec2 q=vec2(fbm(p*1.3+tt),fbm(p*1.3-tt+3.1));
  vec2 r=vec2(fbm(p*1.5+2.*q+vec2(1.7,9.2)+tt*1.3),fbm(p*1.5+2.*q+vec2(8.3,2.8)-tt));
  float f=fbm(p*1.1+2.4*r);
  vec3 col=vec3(.012,.014,.026);
  col=mix(col,c2*.42,smoothstep(.25,.95,f));
  col=mix(col,c1*.62,smoothstep(.55,1.15,length(r))*.55);
  float b1=exp(-pow((p.y-.28*sin(p.x*1.4+tt*4.)-.12*r.x+.1)*3.2,2.));
  float b2=exp(-pow((p.y+.22*sin(p.x*1.1-tt*3.)+.08*r.y-.25)*4.,2.));
  col+=mix(c1,c2,uv.x)*b1*.14*(1.+lvl*1.5);col+=mix(c2,c1,uv.x)*b2*.08;
  col*=1.-.6*dot(p*.75,p*.75);col*=dim;
  col+=(h(gl_FragCoord.xy+fract(t*.37)*91.)-.5)*.022;
  gl_FragColor=vec4(col,1.);
}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; };
    try {
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const k of ['res','t','c1','c2','lvl','dim']) uni[k] = gl.getUniformLocation(prog, k);
    } catch (e){ console.warn('WebGL background disabled:', e); prog = null; }
  }
  if (!prog) bg.style.display = 'none';

  /* ---------- particle sphere ---------- */
  const cv = document.getElementById('orb'), g = cv.getContext('2d');
  const N = 1500, P = new Float32Array(N * 3), BAND = new Uint8Array(N), COLI = new Uint8Array(N);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++){
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = golden * i;
    P[i*3] = Math.cos(th) * r; P[i*3+1] = y; P[i*3+2] = Math.sin(th) * r;
    BAND[i] = Math.min(47, Math.floor(Math.abs(y) * 48));       // poles = highs, equator = lows
    COLI[i] = Math.min(7, Math.floor((y + 1) / 2 * 8));
  }
  const bars = new Float32Array(48), freq = new Uint8Array(1024);
  let col1 = [91,124,255], col2 = [160,92,255], tgt1 = col1.slice(), tgt2 = col2.slice();
  let level = 0, active = false, progress = null, breath = null, breathLabel = '', breathFn = null, dimT = 1, dim = 1, spinT = .08;
  let center = { x:0, y:0, r:100 }, sparks = [];
  const bucketX = Array.from({ length:40 }, () => new Float32Array(N)), bucketY = Array.from({ length:40 }, () => new Float32Array(N)), bucketS = Array.from({ length:40 }, () => new Float32Array(N)), bucketN = new Int32Array(40);
  const styles = new Array(40);
  const hex = h => { h = h.trim().replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const rgba = (c, a) => `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
  const mix = (a, b, x) => [a[0] + (b[0]-a[0]) * x, a[1] + (b[1]-a[1]) * x, a[2] + (b[2]-a[2]) * x];

  function layout(){
    const stage = cv.parentElement.getBoundingClientRect();
    const top = document.getElementById('topBlock').getBoundingClientRect().bottom - stage.top;
    const bottom = document.getElementById('bottomBlock').getBoundingClientRect().top - stage.top;
    const h = Math.max(160, bottom - top);
    center = { x:stage.width / 2, y:top + h / 2, r:Math.max(60, Math.min(stage.width * .2, h * .34)), ring:h / 2 - 4 };
  }
  window.addEventListener('resize', layout);

  let frame = 0;
  function draw(now){
    requestAnimationFrame(draw);
    const time = now / 1000; frame++;
    for (let i = 0; i < 3; i++){ col1[i] += (tgt1[i] - col1[i]) * .03; col2[i] += (tgt2[i] - col2[i]) * .03; }
    dim += (dimT - dim) * .02;

    // audio analysis
    let lv = 0;
    const an = window.engine && engine.analyser;
    if (an && engine.running){
      an.getByteFrequencyData(freq);
      for (let i = 0; i < 48; i++){
        const a = Math.floor(2 * Math.pow(160, i / 47)), b = Math.max(a + 1, Math.floor(2 * Math.pow(160, (i + 1) / 47)));
        let s = 0; for (let j = a; j < b; j++) s += freq[j];
        const v = s / (b - a) / 255; bars[i] += (v - bars[i]) * .1; lv += v;
      }
      lv /= 48;
    } else for (let i = 0; i < 48; i++) bars[i] *= .96;
    level += (lv - level) * .04;

    // background
    if (prog){
      const W = Math.floor(innerWidth * .5), H = Math.floor(innerHeight * .5);
      if (bg.width !== W || bg.height !== H){ bg.width = W; bg.height = H; gl.viewport(0, 0, W, H); }
      gl.uniform2f(uni.res, W, H); gl.uniform1f(uni.t, time); gl.uniform1f(uni.lvl, level); gl.uniform1f(uni.dim, dim);
      gl.uniform3f(uni.c1, col1[0]/255, col1[1]/255, col1[2]/255); gl.uniform3f(uni.c2, col2[0]/255, col2[1]/255, col2[2]/255);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // sphere canvas
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); layout(); }
    if (frame % 30 === 0) layout();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cx = center.x, cy = center.y;
    const bb = breathFn ? breathFn() : null; breath = bb ? bb.v : null; breathLabel = bb ? bb.l : '';
    const idle = .04 * Math.sin(time * Math.PI * 2 * .07);
    const br = breath == null ? 1 : .72 + .42 * breath;
    const R = center.r * br * (1 + (breath == null ? idle : 0) + .22 * level) * (active ? 1 : .94);

    // glow
    const glow = g.createRadialGradient(cx, cy, R * .1, cx, cy, R * 2.6);
    glow.addColorStop(0, rgba(col1, .30 * dim)); glow.addColorStop(.45, rgba(col2, .10 * dim)); glow.addColorStop(1, rgba(col2, 0));
    g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, R * 2.6, 0, 6.2832); g.fill();

    // orbit ring + moon
    const tilt = -.32 + .06 * Math.sin(time * .05);
    g.save(); g.translate(cx, cy); g.rotate(tilt);
    g.strokeStyle = rgba(col1, .14 * dim); g.lineWidth = 1;
    g.beginPath(); g.ellipse(0, 0, R * 1.42, R * .3, 0, 0, 6.2832); g.stroke();
    g.strokeStyle = rgba(col2, .08 * dim);
    g.beginPath(); g.ellipse(0, 0, R * 1.7, R * .38, 0, 0, 6.2832); g.stroke();
    const ma = time * .25, mx = Math.cos(ma) * R * 1.42, my = Math.sin(ma) * R * .3;
    const mg = g.createRadialGradient(mx, my, 0, mx, my, 10); mg.addColorStop(0, rgba([255,255,255], .9 * dim)); mg.addColorStop(1, rgba(col1, 0));
    g.fillStyle = mg; g.beginPath(); g.arc(mx, my, 10, 0, 6.2832); g.fill();
    g.restore();

    // points
    spinT = window.engine && engine.cfg.mode === 'sleep' ? .03 : .08;
    const rotY = time * spinT, rotX = .38 + .1 * Math.sin(time * .09);
    const cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(rotX), sX = Math.sin(rotX);
    bucketN.fill(0);
    for (let i = 0; i < N; i++){
      const x = P[i*3], y = P[i*3+1], z = P[i*3+2];
      const amp = 1 + bars[BAND[i]] * .24 + .025 * Math.sin(time * .8 + i * .37);
      const px = x * amp, py = y * amp, pz = z * amp;
      const x1 = px * cY - pz * sY, z1 = px * sY + pz * cY;
      const y1 = py * cX - z1 * sX, z2 = py * sX + z1 * cX;
      const persp = 4 / (4 - z2);
      const depth = clamp((z2 + 1.2) / 2.4, 0, .999);
      const b = COLI[i] * 5 + Math.floor(depth * 5), k = bucketN[b]++;
      bucketX[b][k] = cx + x1 * R * persp; bucketY[b][k] = cy + y1 * R * persp; bucketS[b][k] = (.7 + 1.9 * depth) * (1 + bars[BAND[i]] * .6);
    }
    g.globalCompositeOperation = 'lighter';
    for (let c = 0; c < 8; c++){
      const cc = mix(col2, col1, c / 7);
      for (let a = 0; a < 5; a++){
        const b = c * 5 + a, n = bucketN[b]; if (!n) continue;
        g.fillStyle = rgba(mix(cc, [255,255,255], a * .08), (.12 + a * .17) * dim);
        const X = bucketX[b], Y = bucketY[b], Sz = bucketS[b];
        for (let k = 0; k < n; k++){ const s = Sz[k]; g.fillRect(X[k] - s / 2, Y[k] - s / 2, s, s); }
      }
    }
    // core
    const core = g.createRadialGradient(cx, cy, 0, cx, cy, R * .75);
    core.addColorStop(0, rgba([255,255,255], .22 * dim)); core.addColorStop(.4, rgba(col1, .12 * dim)); core.addColorStop(1, rgba(col2, 0));
    g.fillStyle = core; g.beginPath(); g.arc(cx, cy, R * .75, 0, 6.2832); g.fill();
    g.globalCompositeOperation = 'source-over';

    // progress ring
    if (progress != null){
      const pr = Math.min(center.r * 1.55 + 14, center.ring), a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * clamp(progress, 0, 1);
      g.lineCap = 'round'; g.lineWidth = 3;
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.arc(cx, cy, pr, 0, 6.2832); g.stroke();
      const grad = g.createLinearGradient(cx - pr, cy - pr, cx + pr, cy + pr); grad.addColorStop(0, rgba(col1, .95)); grad.addColorStop(1, rgba(col2, .95));
      g.strokeStyle = grad; g.beginPath(); g.arc(cx, cy, pr, a0, a1); g.stroke();
      const hx = cx + Math.cos(a1) * pr, hy = cy + Math.sin(a1) * pr, hg = g.createRadialGradient(hx, hy, 0, hx, hy, 12);
      hg.addColorStop(0, 'rgba(255,255,255,.95)'); hg.addColorStop(.3, rgba(col1, .6)); hg.addColorStop(1, rgba(col1, 0));
      g.fillStyle = hg; g.beginPath(); g.arc(hx, hy, 12, 0, 6.2832); g.fill();
    }

    // breath label
    if (breath != null && breathLabel){
      const ty = cy + center.r * 1.25;
      g.fillStyle = 'rgba(255,255,255,.95)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 14;
      g.font = '300 22px "Segoe UI Variable Display","Segoe UI",sans-serif';
      g.fillText(breathLabel, cx, Math.min(ty, h - 20));
      g.shadowBlur = 0;
    }

    // celebration sparks
    if (sparks.length){
      g.globalCompositeOperation = 'lighter';
      sparks = sparks.filter(p => (p.life -= .012) > 0);
      for (const p of sparks){
        p.x += p.vx; p.y += p.vy; p.vx *= .985; p.vy = p.vy * .985 + .02;
        g.fillStyle = rgba(p.c, p.life); g.beginPath(); g.arc(p.x, p.y, p.s * p.life + .5, 0, 6.2832); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
  }
  requestAnimationFrame(draw);

  return {
    setColors(){ const cs = getComputedStyle(document.body); tgt1 = hex(cs.getPropertyValue('--a1')); tgt2 = hex(cs.getPropertyValue('--a2')); },
    setActive(v){ active = v; dimT = v ? 1 : .8; },
    setDim(v){ dimT = v; },
    setProgress(p){ progress = p; },
    setBreathFn(fn){ breathFn = fn; },
    celebrate(){
      for (let i = 0; i < 220; i++){
        const a = Math.random() * Math.PI * 2, sp = rnd(1.5, 7);
        sparks.push({ x:center.x, y:center.y, vx:Math.cos(a) * sp, vy:Math.sin(a) * sp - 1.5, life:rnd(.7, 1.2), s:rnd(1.5, 3.5), c: Math.random() < .5 ? tgt1 : (Math.random() < .5 ? tgt2 : [255,255,255]) });
      }
    },
    layout,
  };
})();
