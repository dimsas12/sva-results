/* SVA CONSULT: the 3D layer. Raw WebGL, no library, no assets.
 *
 * One fixed canvas sits between the backgrounds of the page and its texts. It draws one light for every price that was
 * compared (3,314 on the home page), and the same lights are used all the way down the page:
 *   an arena at night, a seat for every price -> the night scene puts the lights out until two are left ->
 *   the lights become the court or the pitch of each sport -> a floor of units with the three stakes standing on it ->
 *   the floor under the plans -> the logo.
 * The scroll moves the camera and chooses the shape; the pointer (or a finger) pushes the lights and lights them up.
 * app.js owns the steps of the night and only tells this file how far it is (SVA3D.night).
 * Nothing here is needed to read the page: with reduced motion, without WebGL or after a lost context the page is the
 * still page of style.css, and the night falls back to the 2D dots of app.js. */
(function () {
  'use strict';

  var S = window.SVA3D = { live: false, can: can, start: start, night: night, pulse: pulse };
  var TAU = Math.PI * 2;
  var KEPT = 89, LEAN = 0.58; // tan(30deg): the slant of the logo
  var gl, cv, opts, N, home;
  var W = 0, H = 0, dpr = 1, maxDpr = 2, wide = true;
  var time = 0, last = 0, raf = 0, slow = 0, frames = 0, spent = 0;
  var seed = 20261221;

  /* ---------- small maths ---------- */

  function rnd() { seed = (seed + 0x6D2B79F5) | 0; var v = Math.imul(seed ^ (seed >>> 15), 1 | seed); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { return 1 - Math.pow(1 - v, 3); }
  function inout(v) { return v * v * (3 - 2 * v); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function sgn(v) { return v < 0 ? -1 : 1; }
  function fract(v) { return v - Math.floor(v); }

  function persp(fov, asp, sx, sy) {
    var t = 1 / Math.tan(fov / 2), n = 0.5, f = 900;
    return [t / asp, 0, 0, 0, 0, t, 0, 0, -sx, -sy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
  }
  function look(ex, ey, ez, tx, ty, tz) {
    var zx = ex - tx, zy = ey - ty, zz = ez - tz, l = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1;
    zx /= l; zy /= l; zz /= l;
    var xx = zz, xz = -zx; l = Math.sqrt(xx * xx + xz * xz) || 1; xx /= l; xz /= l; // up is +y
    var yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
    return [xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0, -(xx * ex + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1];
  }
  function mul(a, b) {
    var o = new Float32Array(16), i, j;
    for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3];
    return o;
  }

  /* ---------- shapes: every one is a list of N points ---------- */

  /* lines in space, later cut into evenly spaced points (and drawn as thin lines under the arena) */
  function Paths() { this.list = []; this.len = 0; }
  Paths.prototype.poly = function (pts, weight) {
    var l = 0, i;
    for (i = 3; i < pts.length; i += 3) l += Math.sqrt(Math.pow(pts[i] - pts[i - 3], 2) + Math.pow(pts[i + 1] - pts[i - 2], 2) + Math.pow(pts[i + 2] - pts[i - 1], 2));
    this.list.push({ p: pts, l: l, w: l * (weight || 1) });
    this.len += l * (weight || 1);
  };
  Paths.prototype.line = function (x1, y1, z1, x2, y2, z2, w) { this.poly([x1, y1, z1, x2, y2, z2], w); };
  Paths.prototype.rect = function (x1, z1, x2, z2, y) { this.poly([x1, y, z1, x2, y, z1, x2, y, z2, x1, y, z2, x1, y, z1]); };
  Paths.prototype.arc = function (cx, y, cz, r, a0, a1, w) {
    var pts = [], n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 12)), i, a;
    for (i = 0; i <= n; i++) { a = a0 + (a1 - a0) * i / n; pts.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); }
    this.poly(pts, w);
  };
  Paths.prototype.sample = function (n) {
    var out = new Float32Array(n * 3), k = 0, acc = 0, self = this;
    this.list.forEach(function (q, qi) {
      acc += q.w;
      var end = qi === self.list.length - 1 ? n : Math.round(n * acc / self.len), c = end - k, j, i, d, seg, at, t;
      for (j = 0; j < c; j++) {
        d = (j + 0.5) / c * q.l; at = 0;
        for (i = 3; i < q.p.length; i += 3) {
          seg = Math.sqrt(Math.pow(q.p[i] - q.p[i - 3], 2) + Math.pow(q.p[i + 1] - q.p[i - 2], 2) + Math.pow(q.p[i + 2] - q.p[i - 1], 2));
          if (at + seg >= d || i === q.p.length - 3) {
            t = seg ? clamp((d - at) / seg) : 0;
            out[k * 3] = mix(q.p[i - 3], q.p[i], t); out[k * 3 + 1] = mix(q.p[i - 2], q.p[i + 1], t); out[k * 3 + 2] = mix(q.p[i - 1], q.p[i + 2], t);
            break;
          }
          at += seg;
        }
        k++;
      }
    });
    return out;
  };
  Paths.prototype.lines = function () {
    var out = [];
    this.list.forEach(function (q) { for (var i = 3; i < q.p.length; i += 3) out.push(q.p[i - 3], q.p[i - 2], q.p[i - 1], 1, q.p[i], q.p[i + 1], q.p[i + 2], 1); });
    return out;
  };

  /* a basketball court in metres times s, with both baskets standing up; arc is the three-point distance */
  function court(s, arc, marks) {
    var P = new Paths(), L = 14 * s, Wd = 7.5 * s, e, x, bx, a, z = 6.6 * s, i;
    P.rect(-L, -Wd, L, Wd, 0);
    P.line(0, 0, -Wd, 0, 0, Wd);
    P.arc(0, 0, 0, 1.8 * s, 0, TAU);
    for (e = -1; e <= 1; e += 2) {
      x = e * L; bx = e * (14 - 1.575) * s;
      P.poly([x, 0, -2.45 * s, e * 8.2 * s, 0, -2.45 * s, e * 8.2 * s, 0, 2.45 * s, x, 0, 2.45 * s]);
      P.arc(e * 8.2 * s, 0, 0, 1.8 * s, 0, TAU);
      a = Math.asin(6.6 / arc); // where the arc meets the straight corner lines
      P.line(x, 0, -z, bx - e * Math.cos(a) * arc * s, 0, -z);
      P.line(x, 0, z, bx - e * Math.cos(a) * arc * s, 0, z);
      P.arc(bx, 0, 0, arc * s, (e > 0 ? Math.PI : 0) - a, (e > 0 ? Math.PI : 0) + a);
      P.arc(bx, 0, 0, 1.25 * s, (e > 0 ? Math.PI : 0) - Math.PI / 2, (e > 0 ? Math.PI : 0) + Math.PI / 2);
      if (marks) for (i = 0; i < 3; i++) { P.line(e * (12.2 - i * 1.3) * s, 0, 2.45 * s, e * (12.2 - i * 1.3) * s, 0, 2.9 * s); P.line(e * (12.2 - i * 1.3) * s, 0, -2.45 * s, e * (12.2 - i * 1.3) * s, 0, -2.9 * s); }
      /* the basket: post, board, ring and a short net */
      P.poly([e * 15 * s, 0, 0, e * 15 * s, 3.2 * s, 0, e * 12.8 * s, 3.4 * s, 0], 2);
      P.poly([e * 12.8 * s, 2.9 * s, -0.9 * s, e * 12.8 * s, 3.95 * s, -0.9 * s, e * 12.8 * s, 3.95 * s, 0.9 * s, e * 12.8 * s, 2.9 * s, 0.9 * s, e * 12.8 * s, 2.9 * s, -0.9 * s], 2);
      P.arc(bx, 3.05 * s, 0, 0.23 * s, 0, TAU, 4);
      P.arc(bx, 2.82 * s, 0, 0.19 * s, 0, TAU, 2);
      P.arc(bx, 2.62 * s, 0, 0.15 * s, 0, TAU, 2);
    }
    return P;
  }

  /* a football pitch, 105 by 68 metres times s, with both goals standing up */
  function pitch(s) {
    var P = new Paths(), L = 52.5 * s, Wd = 34 * s, e, x, i, a = Math.acos(5.5 / 9.15);
    P.rect(-L, -Wd, L, Wd, 0);
    P.line(0, 0, -Wd, 0, 0, Wd);
    P.arc(0, 0, 0, 9.15 * s, 0, TAU);
    P.arc(0, 0, 0, 0.4 * s, 0, TAU, 3);
    for (e = -1; e <= 1; e += 2) {
      x = e * L;
      P.poly([x, 0, -20.16 * s, x - e * 16.5 * s, 0, -20.16 * s, x - e * 16.5 * s, 0, 20.16 * s, x, 0, 20.16 * s]);
      P.poly([x, 0, -9.16 * s, x - e * 5.5 * s, 0, -9.16 * s, x - e * 5.5 * s, 0, 9.16 * s, x, 0, 9.16 * s]);
      P.arc(x - e * 11 * s, 0, 0, 9.15 * s, (e > 0 ? Math.PI : 0) - a, (e > 0 ? Math.PI : 0) + a);
      P.arc(x - e * 11 * s, 0, 0, 0.4 * s, 0, TAU, 3);
      P.arc(x, 0, -Wd, 1.2 * s, e > 0 ? Math.PI / 2 : 0, e > 0 ? Math.PI : Math.PI / 2);
      P.arc(x, 0, Wd, 1.2 * s, e > 0 ? Math.PI : -Math.PI / 2, e > 0 ? Math.PI * 1.5 : 0);
      /* the goal: frame and a net of a few lines */
      P.poly([x, 0, -3.66 * s, x, 2.44 * s, -3.66 * s, x, 2.44 * s, 3.66 * s, x, 0, 3.66 * s], 4);
      for (i = -2; i <= 2; i++) P.poly([x, 2.44 * s, i * 1.83 * s, x + e * 2.2 * s, 1.1 * s, i * 1.83 * s, x + e * 2.2 * s, 0, i * 1.83 * s], 2);
      P.line(x + e * 2.2 * s, 1.1 * s, -3.66 * s, x + e * 2.2 * s, 1.1 * s, 3.66 * s, 2);
    }
    return P;
  }

  function fieldOf(sport, s) { return sport === 'football' ? pitch(s * 0.275) : court(s, sport === 'europe' ? 6.75 : 7.24, sport === 'europe'); }

  /* the arena: 26 rows of seats in two tiers around the floor; ang and tier are kept for the sweeps */
  function bowl(n) {
    var rows = [], R = 26, sum = 0, r, j, k = 0, up, a, b, y;
    for (r = 0; r < R; r++) {
      up = r >= 11 ? 1 : 0;
      a = 27 + r * 1.02 + up * 3.4; b = 16.5 + r * 1.02 + up * 3.4;
      y = 1.2 + r * 0.6 + up * 2.6 + (up ? (r - 11) * 0.16 : 0);
      rows.push([a, b, y]); sum += a + b;
    }
    var pos = new Float32Array(n * 3), ang = new Float32Array(n), tier = new Float32Array(n), e = 2 / 2.7;
    for (r = 0; r < R; r++) {
      var c = r === R - 1 ? n - k : Math.round(n * (rows[r][0] + rows[r][1]) / sum);
      for (j = 0; j < c && k < n; j++, k++) {
        var th = (j + (r % 2) * 0.5) / c * TAU;
        th += 0.02 * Math.sin(th * 14); // the aisles
        var cs = Math.cos(th), sn = Math.sin(th);
        pos[k * 3] = rows[r][0] * sgn(cs) * Math.pow(Math.abs(cs), e);
        pos[k * 3 + 1] = rows[r][2];
        pos[k * 3 + 2] = rows[r][1] * sgn(sn) * Math.pow(Math.abs(sn), e);
        ang[k] = fract(Math.atan2(pos[k * 3 + 2], pos[k * 3]) / TAU + 1);
        tier[k] = r / (R - 1);
      }
    }
    return { pos: pos, ang: ang, tier: tier };
  }

  /* a floor of units, running away from the camera */
  function floor(n) {
    var cols = Math.ceil(Math.sqrt(n * 1.5)), step = 2.7, out = new Float32Array(n * 3), i;
    for (i = 0; i < n; i++) {
      out[i * 3] = ((i % cols) - (cols - 1) / 2) * step;
      out[i * 3 + 2] = 24 - Math.floor(i / cols) * step;
    }
    return { pos: out, cols: cols, step: step };
  }

  /* the logo, from the two shapes of logo.svg, with some depth */
  var MARK = [347, 439, 750, 439, 714, 503, 454, 503, 509, 595, 669, 595, 589, 735, 622, 788, 736, 592, 871, 821, 801, 821, 736, 710, 622, 906, 521, 736, 567, 656, 475, 656];
  var WEDGE = [823, 439, 907, 439, 797, 627, 755, 557];
  function inside(poly, x, y) {
    var c = false, i, j;
    for (i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      if ((poly[i + 1] > y) !== (poly[j + 1] > y) && x < (poly[j] - poly[i]) * (y - poly[i + 1]) / (poly[j + 1] - poly[i + 1]) + poly[i]) c = !c;
    }
    return c;
  }
  function logo(n) {
    var out = new Float32Array(n * 3), blue = new Uint8Array(n), k = 0, x, y, b, s = 0.085;
    var step = Math.sqrt(118000 / n), gx, gy, layer = 0; // the two shapes cover about 118,000 square units of the drawing
    function put() {
      b = inside(WEDGE, x, y);
      if (!b && !inside(MARK, x, y)) return;
      out[k * 3] = (x - 627) * s; out[k * 3 + 1] = (672 - y) * s + 16; out[k * 3 + 2] = ((layer++ % 3) - 1) * 1.6;
      blue[k++] = b ? 1 : 0;
    }
    for (gy = 436; gy < 910 && k < n; gy += step) for (gx = 340 + (Math.round(gy / step) % 2) * step / 2; gx < 910 && k < n; gx += step) { x = gx; y = gy; put(); }
    while (k < n) { x = 337 + rnd() * 580; y = 430 + rnd() * 480; put(); }
    return { pos: out, blue: blue };
  }

  /* ---------- state ---------- */

  var F = {};                 // the shapes, by name
  var seat, ang, tier;        // the arena
  var r1, r2, perm;           // per light: two random numbers, and its place in the other shapes
  var base, from, to, form;   // where each light is, where it left from and where it is going
  var morphAt = 0, morphLen = 1.7;
  var kind, row, kept = [];   // night: 1 = one of the 89, 2 = one of the twelve names
  var mate;                   // night: the light in the stands that each of the twelve names is tied to
  var bufA, bufB, bufC;       // what is sent to the GPU every frame
  var cam = null, blue;       // the camera as it is now; which lights are the blue wedge of the logo
  var np = 0, goalP = 0, nin = 0, wNight = 0, wFloor = 0, wStake = 0, wLogo = 0, wCourt = 0, wBowl = 1, wEntry = 0;
  var ptr = { x: 0, y: 0, tx: 0, ty: 0, f: 0, at: -9, down: false };
  var tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  var scrollY = 0, vel = 0, pulseAt = -9, sel = 0, selAt = 0;
  var els = {}, acts = [], names = [], sports = [];
  var prog = {}, lineBuf = {}, bladeBuf, bladeData = new Float32Array(6 * 4 * 6), tie = [], tieData = new Float32Array(12 * 4);
  var ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  /* ---------- set-up ---------- */

  /* can this browser draw the scene at all? asked before the visitor is asked whether they want it */
  var able = null;
  function can() {
    if (able === null) {
      try { able = !!(window.WebGLRenderingContext && document.createElement('canvas').getContext('webgl')); } catch (e) { able = false; }
    }
    return able;
  }

  function start(o) {
    opts = o || {};
    home = opts.page === 'home';
    cv = document.getElementById('gl');
    if (!cv || !window.WebGLRenderingContext) return false;
    try {
      gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
    } catch (e) { gl = null; }
    if (!gl) return false;
    N = Math.max(200, Math.min(6000, +opts.count || 3314));
    if (!build()) return false;
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); }, false);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') ptr.down = false; }, { passive: true });
    window.addEventListener('pointercancel', function () { ptr.down = false; }, { passive: true });
    document.addEventListener('visibilitychange', function () { last = 0; });
    /* phones: tilting the phone moves the camera a little, where the browser gives the angle without a permission prompt */
    if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== 'function') {
      window.addEventListener('deviceorientation', function (e) {
        if (e.gamma === null || e.beta === null) return;
        tilt.tx = Math.max(-1, Math.min(1, e.gamma / 28)); tilt.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 28));
      }, { passive: true });
    }
    document.documentElement.classList.add('gl');
    S.live = true;
    resize();
    raf = requestAnimationFrame(tick);
    return true;
  }

  function stop() {
    if (!S.live) return;
    S.live = false;
    cancelAnimationFrame(raf);
    document.documentElement.classList.remove('gl');
    if (opts.onStop) opts.onStop();
  }

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  function program(vs, fs, attrs, unis) {
    var v = shader(gl.VERTEX_SHADER, vs), f = shader(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    var p = gl.createProgram(), out = { p: p, a: {}, u: {} };
    gl.attachShader(p, v); gl.attachShader(p, f);
    attrs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); out.a[a] = i; });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    unis.forEach(function (u) { out.u[u] = gl.getUniformLocation(p, u); });
    return out;
  }

  var HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  /* a light: a small slab leaning like the logo. In the world it grows soft away from the focus of the camera;
   * aB can pull it out of the world to an exact place on the screen (the dots beside the names). */
  var VS = 'attribute vec4 aA;attribute vec4 aB;attribute vec3 aC;attribute vec2 aR;' +
    'uniform mat4 uM;uniform vec2 uRes;uniform vec3 uPtr;uniform float uTime,uPx,uFocus,uAp,uScale,uVel,uDim;' +
    'varying vec4 vC;varying vec3 vS;' +
    'void main(){vec4 c=uM*vec4(aA.xyz,1.);float w=max(c.w,.01);vec2 p=c.xy/w;' +
    'float sz=uScale/w*(1.+min(max(aA.w-1.,0.),.7));float coc=uAp*abs(w-uFocus)/w;' +
    'float a=min(aA.w,1.)*uDim*(.8+.2*sin(uTime*(1.2+aR.x*2.4)+aR.y*40.));' +
    'vec2 d=p-uPtr.xy;d.x*=uRes.x/uRes.y;float f=exp(-dot(d,d)*9.)*uPtr.z;' +
    'p+=normalize(d+vec2(1e-4))*f*.055*vec2(uRes.y/uRes.x,1.);' +
    'float size=sz+coc;float m=aB.z;' +
    'a*=clamp(sz*sz/(size*size)*3.,.1,1.)*(1.+f*1.6)*smoothstep(5.,24.,w);' +
    'float lit=min(1.,aC.x+f*.8);' +
    'if(c.w<.05)p=vec2(3.);' +
    'p=mix(p,aB.xy,m);size=mix(size,aB.w*uPx,m);a=mix(a,min(aA.w,1.),m);' +
    'float px=max(size,1.6*uPx);a*=min(1.,size*size/(px*px)+m);' +
    'px*=1.+uVel*(1.-m);' +
    'vS=vec3(mix(clamp(coc/size,0.,1.),0.,m),aC.z,uVel*(1.-m));' +
    'vC=vec4(lit,aC.y,a,m);' +
    'gl_Position=vec4(p,0.,1.);gl_PointSize=min(px,72.*uPx);}';
  var FS = HEAD + 'varying vec4 vC;varying vec3 vS;uniform vec2 uRes;uniform vec4 uPaper;uniform vec2 uField;' +
    'void main(){vec2 uv=gl_PointCoord*2.-1.;' +
    'float x=(uv.x+uv.y*' + (LEAN * 0.62).toFixed(3) + ')*(1.+vS.z*1.5);' +
    'float d=max(abs(x)/.56,abs(uv.y)/.92);' +
    'float e=mix(.16,.95,vS.x);' +
    'float core=mix(1.,.5,vS.y);' +
    'float k=1.-smoothstep(core-e*core,core,d);' +
    'k+=vS.y*(smoothstep(.72,.8,d)-smoothstep(.9,.98,d));' +
    'float a=vC.z*k;if(a<.004)discard;' +
    'vec3 col=mix(vec3(.26,.6,1.),vec3(1.),vC.x);' +
    'vec3 win=vec3(.12,.82,.37);col=mix(col,win,vC.y);' +
    'float yt=uRes.y-gl_FragCoord.y;float fx=gl_FragCoord.x/uRes.x;' +
    'float inP=step(mix(uPaper.x,uPaper.y,fx),yt)*step(yt,mix(uPaper.z,uPaper.w,fx));' +
    'float inF=step(uField.x,yt)*step(yt,uField.y);' +
    'col=mix(col,vec3(1.),inF*(1.-vC.y));' +
    'vec3 ink=mix(mix(vec3(0.,.33,.84),vec3(0.,.01,.05),vC.x),vec3(.05,.6,.25),vC.y);' +
    'gl_FragColor=mix(vec4(col*a,a*.3),vec4(ink*a,a)*.6,inP);}';
  var LVS = 'attribute vec4 aP;uniform mat4 uM;varying float vA;void main(){vA=aP.w;gl_Position=uM*vec4(aP.xyz,1.);}';
  var LFS = HEAD + 'varying float vA;uniform vec4 uCol;void main(){gl_FragColor=vec4(uCol.rgb*uCol.a*vA,0.);}';

  function build() {
    prog.pts = program(VS, FS, ['aA', 'aB', 'aC', 'aR'], ['uM', 'uRes', 'uPtr', 'uTime', 'uPx', 'uFocus', 'uAp', 'uScale', 'uVel', 'uDim', 'uPaper', 'uField']);
    prog.line = program(LVS, LFS, ['aP'], ['uM', 'uCol']);
    if (!prog.pts || !prog.line) return false;

    var i, j, x;
    r1 = new Float32Array(N); r2 = new Float32Array(N); perm = [];
    for (i = 0; i < N; i++) { r1[i] = rnd(); r2[i] = rnd(); perm.push(i); }
    for (i = N - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); x = perm[i]; perm[i] = perm[j]; perm[j] = x; }

    var B = bowl(N);
    seat = B.pos; ang = B.ang; tier = B.tier;
    F.bowl = seat;
    var sport = home ? null : opts.page;
    (home ? ['nba', 'europe', 'football'] : [sport]).forEach(function (sp, n) {
      var pts = fieldOf(sp, 2.05).sample(N), out = new Float32Array(N * 3);
      for (i = 0; i < N; i++) { out[i * 3] = pts[perm[i] * 3]; out[i * 3 + 1] = pts[perm[i] * 3 + 1]; out[i * 3 + 2] = pts[perm[i] * 3 + 2]; }
      F['court' + n] = out;
    });
    var fl = floor(N), L = logo(N);
    F.floor = new Float32Array(N * 3); F.logo = new Float32Array(N * 3);
    blue = new Uint8Array(N);
    for (i = 0; i < N; i++) {
      for (j = 0; j < 3; j++) { F.floor[i * 3 + j] = fl.pos[perm[i] * 3 + j]; F.logo[i * 3 + j] = L.pos[perm[i] * 3 + j]; }
      blue[i] = L.blue[perm[i]];
    }
    /* the night: the same 89 survive on every visit, and twelve of those go to a name */
    kind = new Uint8Array(N); row = new Uint8Array(N);
    if (home) {
      var pick = perm.slice().sort(function (p, q) { return r2[p] - r2[q]; });
      kept = pick.slice(0, KEPT).sort(function (p, q) { return seat[p * 3 + 1] - seat[q * 3 + 1]; });
      mate = [];
      kept.forEach(function (q, n) {
        kind[q] = 1;
        if (n % 7 === 3 && n / 7 < 12) { kind[q] = 2; row[q] = Math.floor(n / 7); }
      });
      /* each name is tied to a light on the far side of the house, the top names to the highest seats */
      kept.filter(function (q) { return kind[q] === 1 && seat[q * 3 + 2] < -8 && Math.abs(seat[q * 3]) < 30; })
        .sort(function (p, q) { return r1[p] - r1[q]; }).slice(0, 12)
        .sort(function (p, q) { return seat[q * 3 + 1] - seat[p * 3 + 1]; })
        .forEach(function (q, n) { kind[q] = 3; row[q] = n; mate[n] = q; });
    }

    base = new Float32Array(N * 3); from = new Float32Array(N * 3);
    /* the lights arrive from everywhere and take their seats */
    for (i = 0; i < N; i++) {
      var a = rnd() * TAU, rr = 60 + rnd() * 120;
      from[i * 3] = Math.cos(a) * rr; from[i * 3 + 1] = -20 + rnd() * 120; from[i * 3 + 2] = Math.sin(a) * rr;
    }
    form = home ? 'bowl' : 'court0'; to = F[form]; morphAt = 0.15; morphLen = 2.4;

    bufA = new Float32Array(N * 4); bufB = new Float32Array(N * 4); bufC = new Float32Array(N * 3);
    var seeds = new Float32Array(N * 2);
    for (i = 0; i < N; i++) { seeds[i * 2] = r1[i]; seeds[i * 2 + 1] = r2[i]; }
    prog.bA = gl.createBuffer(); prog.bB = gl.createBuffer(); prog.bC = gl.createBuffer(); prog.bR = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, prog.bR); gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    [[prog.bA, bufA], [prog.bB, bufB], [prog.bC, bufC]].forEach(function (b) { gl.bindBuffer(gl.ARRAY_BUFFER, b[0]); gl.bufferData(gl.ARRAY_BUFFER, b[1], gl.DYNAMIC_DRAW); });

    /* thin lines: the floor of the arena, and the rails of its two tiers */
    var floorLines = fieldOf(sport || 'nba', 1.12);
    var rails = new Paths();
    [[26.2, 15.7, 0.9], [38.2, 27.7, 7.4], [41.2, 30.7, 10.2], [56.5, 46, 21.6]].forEach(function (q) {
      var pts = [], e = 2 / 2.7;
      for (i = 0; i <= 96; i++) { var th = i / 96 * TAU, cs = Math.cos(th), sn = Math.sin(th); pts.push(q[0] * sgn(cs) * Math.pow(Math.abs(cs), e), q[2], q[1] * sgn(sn) * Math.pow(Math.abs(sn), e)); }
      rails.poly(pts);
    });
    lineBuf.floor = lineSet(floorLines.lines());
    lineBuf.rails = lineSet(rails.lines());
    bladeBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuf); gl.bufferData(gl.ARRAY_BUFFER, bladeData, gl.DYNAMIC_DRAW);

    /* what the page looks like */
    ['intro', 'night', 'free', 'sports', 'stake', 'plans', 'faq', 'foot', 'count', 'markets', 'checks', 'join', 'field'].forEach(function (id) { els[id] = document.getElementById(id); });
    els.after = document.querySelector('.night-after');
    els.paper = document.querySelector('.paper'); els.blue = document.querySelector('.band.field');
    acts = (home ? ['intro', 'night', 'after', 'free', 'sports', 'stake', 'plans', 'faq', 'foot'] : ['intro', 'count', 'markets', 'checks', 'join', 'foot']).filter(function (id) { return els[id]; });
    names = Array.prototype.slice.call(document.querySelectorAll('.names li'));
    els.names = document.querySelector('.names');
    sports = Array.prototype.slice.call(document.querySelectorAll('.sport'));
    sports.forEach(function (a, n) {
      a.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') pickSport(n, true); });
      a.addEventListener('focus', function () { pickSport(n, true); });
    });
    return true;
  }

  function lineSet(arr) {
    var b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    return { b: b, n: arr.length / 4 };
  }

  function resize() {
    var w = window.innerWidth, h = cv.clientHeight || window.innerHeight;
    if (w === W && Math.abs(h - H) < 2) return;
    W = w; H = h; wide = W >= 900;
    dpr = Math.min(window.devicePixelRatio || 1, wide ? 1.5 : 2, maxDpr);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    gl.viewport(0, 0, cv.width, cv.height);
  }

  /* ---------- what app.js and the visitor tell the scene ---------- */

  function night(p, enter) { goalP = p; nin = enter; }
  function pulse() { pulseAt = time; }
  function pickSport(n, byHand) { if (n !== sel && n < 3) { sel = n; selAt = byHand ? time : -9; } }
  function onPointer(e) {
    ptr.tx = e.clientX / W * 2 - 1; ptr.ty = 1 - e.clientY / H * 2;
    ptr.at = time;
    if (e.pointerType !== 'mouse') { ptr.down = e.type !== 'pointerup'; if (e.type === 'pointerdown') { ptr.x = ptr.tx; ptr.y = ptr.ty; } }
  }

  /* ---------- the camera, act by act ---------- */

  function setForm(name, len) {
    if (name === form || !F[name]) return;
    from.set(base); form = name; to = F[name]; morphAt = time; morphLen = len || 1.7;
  }

  /* r: distance, yaw and pit: where the camera is around what it looks at, sx sy: where on the screen that point sits */
  function pose(act, u, fx, fy) {
    var m = !wide, q;
    var end = clamp(1 - (document.documentElement.scrollHeight - window.pageYOffset - window.innerHeight) / (window.innerHeight * 0.4)); // 1 at the very end of the page
    switch (act) {
      case 'night':
        q = { r: 46 + clamp(np - 1) * 5, yaw: 0.24 - Math.min(np, 1) * 0.2 - clamp((np - 1) / 6) * 0.3, pit: 0.33 + clamp(np - 1) * 0.04, x: 0, y: 4, z: -6, fov: 1.06, sx: fx, sy: fy, dim: 1, ap: 14, orb: 0.07, shape: 'bowl' };
        if (np >= 7) { q.r = 60; q.pit = 0.44; q.ap = 7; }
        if (nin < 0.5) { q.r = 70; q.pit = 0.42; q.dim = 0.85; }
        return q;
      case 'after': return { r: 150, yaw: 0.5, pit: 1.02, x: 0, y: 0, z: 0, fov: 0.6, sx: m ? 0 : 0.36, sy: m ? -0.1 : 0.12, dim: m ? 0.6 : 1, ap: 3, orb: 0.2, shape: 'bowl' };
      case 'free': return { r: 150, yaw: 0.9, pit: 1.1, x: 0, y: 0, z: 0, fov: 0.62, sx: m ? 0 : -0.3, sy: m ? 0 : -0.5, dim: 0.5, ap: 2, orb: 0.2, shape: u > 0.25 ? 'court' : 'bowl' };
      case 'sports': return { r: m ? 104 : 100, yaw: [-0.6, 0.55, 0][sel] + (u - 0.5) * 0.3, pit: [0.56, 0.6, 0.72][sel], x: 0, y: 0, z: 0, fov: 0.66, sx: m ? 0 : 0.5, sy: m ? -0.05 : -0.14, dim: m ? 0.5 : 0.9, ap: 5, orb: 0.12, shape: 'court' };
      case 'stake': return { r: 74, yaw: 0, pit: 0.24 - u * 0.06, x: 0, y: 7, z: -30, fov: 0.84, sx: 0, sy: m ? -0.1 : 0.16, dim: m ? 0.55 : 0.95, ap: 5, orb: 0.05, shape: 'floor' };
      case 'plans': return { r: 62, yaw: 0, pit: 0.13, x: 0, y: 9, z: -34, fov: 0.92, sx: 0, sy: 0.25 - u * 0.5, dim: 0.5, ap: 4, orb: 0.05, shape: 'floor' };
      case 'faq': return { r: m ? 74 : 140, yaw: m ? 0 : -0.2, pit: m ? 0.13 : 0.04, x: 0, y: m ? 9 : 16, z: m ? -34 : 0, fov: m ? 0.92 : 0.56, sx: m ? 0 : -0.56, sy: m ? 0 : -0.62 + u * 0.3, dim: m ? 0.4 : 0.9, ap: 2, orb: m ? 0.05 : 0.25, shape: m ? 'floor' : 'logo' };
      case 'foot': return { r: m ? 150 : 120, yaw: 0.25, pit: 0.04, x: 0, y: 16, z: 0, fov: 0.56, sx: m ? 0 : 0.62, sy: m ? -0.5 + (1 - end) * 0.5 : -0.1, dim: m ? 0.25 + 0.7 * end : 0.85, ap: 2, orb: 0.3, shape: 'logo' };
      case 'count': return { r: 108, yaw: 0.6 + u * 0.5, pit: 0.5, x: 0, y: 5, z: 0, fov: 0.62, sx: m ? 0 : 0.34, sy: m ? -0.2 : 0, dim: m ? 0.55 : 0.9, ap: 6, orb: 0.1, shape: 'bowl' };
      case 'markets': return { r: 60, yaw: 1.3 + u * 0.4, pit: 0.34, x: 0, y: 4, z: 0, fov: 0.95, sx: 0, sy: 0, dim: m ? 0.4 : 0.6, ap: 12, orb: 0.1, shape: 'bowl' };
      case 'checks': return { r: 110, yaw: 0.4, pit: 0.9, x: 0, y: 0, z: -20, fov: 0.7, sx: 0, sy: 0, dim: 0.6, ap: 2, orb: 0.1, shape: 'floor' };
      case 'join': return { r: 62, yaw: 0, pit: 0.13, x: 0, y: 9, z: -34, fov: 0.92, sx: 0, sy: 0.1, dim: 0.9, ap: 4, orb: 0.05, shape: 'floor' };
      default: /* intro */
        if (!home) return { r: m ? 96 : 104, yaw: -0.62 + u * 0.5, pit: 0.5 + u * 0.2, x: 0, y: 0, z: 0, fov: 0.66, sx: m ? 0 : 0.44, sy: m ? -0.25 : 0.08, dim: m ? 0.5 : 0.9, ap: 5, orb: 0.14, shape: 'court' };
        return { r: (m ? 84 : 106) - u * (m ? 20 : 40), yaw: 0.55 + u * 0.5, pit: (m ? 0.62 : 0.46) - u * 0.12, x: 0, y: 5, z: 0, fov: 0.56, sx: m ? 0.75 - u * 0.5 : 0.56 - u * 0.2, sy: m ? 0.1 - u * 0.2 : -0.1, dim: m ? 0.6 : 1, ap: 6, orb: 0.14, shape: 'bowl' };
    }
  }

  /* ---------- one frame ---------- */

  function tick(ts) {
    raf = requestAnimationFrame(tick);
    if (document.hidden) { last = 0; return; }
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
    /* nothing moving but the air: half the frames are enough */
    var busy = time - ptr.at < 2 || Math.abs(vel) > 0.01 || time - morphAt < morphLen + 1.2 || time < 4 || wNight > 0.02 || time - pulseAt < 3;
    if (!busy && (slow = !slow)) return;
    if (last && dt < 0.05) { spent += ts - last; frames++; }
    last = ts; time += dt;
    if (frames >= 50) { quality(spent / frames / (busy ? 1 : 2)); frames = 0; spent = 0; }
    var t0 = window.performance.now();
    resize();

    /* where the page is */
    var mid = window.innerHeight * 0.5, act = acts[0], u = 0, i, r;
    for (i = 0; i < acts.length; i++) {
      r = els[acts[i]].getBoundingClientRect();
      if (r.top <= mid || i === 0) { act = acts[i]; u = clamp((mid - r.top) / Math.max(1, r.height)); }
    }
    var y = window.pageYOffset, v = (y - scrollY) / Math.max(dt, 0.008); scrollY = y;
    vel += (clamp(Math.abs(v) / 3200) - vel) * Math.min(1, dt * 8);
    if (vel < 0.002) vel = 0;

    /* the pointer: a mouse counts for a while after it moved, a finger while it is down */
    ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt * 9); ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt * 9);
    ptr.f += (((ptr.down || time - ptr.at < 1.6) ? 1 : 0) - ptr.f) * Math.min(1, dt * 4);

    /* phones have no hover: the sport in the middle of the screen is the one that is drawn */
    if (act === 'sports' && sports.length && time - selAt > 4) {
      var best = 0, bd = 1e9;
      sports.forEach(function (a, n) { var q = a.getBoundingClientRect(), dd = Math.abs((q.top + q.bottom) / 2 - mid); if (dd < bd) { bd = dd; best = n; } });
      pickSport(best, false);
    }

    /* the lights follow the steps a little behind the words: one step takes about a second, a jump catches up faster */
    var gap = goalP - np, mv = Math.max(0.95, Math.abs(gap) * 2.4) * dt;
    np = Math.abs(gap) <= mv ? goalP : np + (gap > 0 ? mv : -mv);

    var fx = 0.3, fy = 0;
    if (els.field && act === 'night') { r = els.field.getBoundingClientRect(); fx = ((r.left + r.right) / 2 / W * 2 - 1) * 0.8; fy = (1 - (r.top + r.bottom) / 2 / H * 2) * 0.8; }
    var g = pose(act, u, fx, fy), k;
    var shape = g.shape === 'court' ? 'court' + (home ? sel : 0) : g.shape;
    setForm(shape, form.indexOf('court') === 0 && shape.indexOf('court') === 0 ? 1.1 : 1.7);
    if (!wide) { g.fov *= 1.28; }
    if (!cam) { cam = {}; for (k in g) cam[k] = g[k]; cam.r = g.r * 1.7; cam.pit = g.pit + 0.3; cam.yaw = g.yaw - 0.8; }
    var s = 1 - Math.exp(-dt * 2.4);
    for (k in g) if (typeof g[k] === 'number') cam[k] += (g[k] - cam[k]) * s;
    var e = 1 - Math.exp(-dt * 1.6);
    wNight += ((act === 'night' ? 1 : 0) - wNight) * (1 - Math.exp(-dt * 3));
    wStake += ((act === 'stake' ? 1 : 0) - wStake) * e;
    wFloor += ((form === 'floor' ? 1 : 0) - wFloor) * e;
    wLogo += ((form === 'logo' ? 1 : 0) - wLogo) * e;
    wCourt += ((form.indexOf('court') === 0 ? 1 : 0) - wCourt) * e;
    wBowl += ((form === 'bowl' ? 1 : 0) - wBowl) * e;
    wEntry = clamp(time / 2.6);

    tilt.x += (tilt.tx - tilt.x) * Math.min(1, dt * 4); tilt.y += (tilt.ty - tilt.y) * Math.min(1, dt * 4);
    var yaw = cam.yaw + Math.sin(time * 0.11) * cam.orb + ptr.x * ptr.f * 0.1 + tilt.x * 0.12 + Math.sin(time * 0.045) * 0.3 * wBowl * (1 - wNight);
    var pit = cam.pit + ptr.y * ptr.f * 0.05 + tilt.y * 0.05;
    var ex = cam.x + cam.r * Math.sin(yaw) * Math.cos(pit), ey = cam.y + cam.r * Math.sin(pit), ez = cam.z + cam.r * Math.cos(yaw) * Math.cos(pit);
    var M = mul(persp(cam.fov, W / H, cam.sx, cam.sy), look(ex, ey, ez, cam.x, cam.y, cam.z));

    lights(dt, act);
    draw(M);
    S.cost = window.performance.now() - t0;
  }

  /* where every light is and how it shines */
  function lights(dt, act) {
    var i, j, t, x, y, z, b, lit, green, m, sx = 0, sy = 0, px = 0, ring, d, c;
    var done = time - morphAt > morphLen + 1.1;
    var sweep = clamp((np - 1) / 0.8) * 1.04, wave = (np - 7) / 0.9;
    var scan = fract(time * 0.16);
    var push = time - pulseAt, inNight = wNight > 0.01 && home;
    var list, rects = [];
    tie.length = 0;
    if (inNight && els.names) {
      list = els.names.getBoundingClientRect();
      for (i = 0; i < names.length; i++) rects.push(names[i].getBoundingClientRect());
    }
    var sent = ease(clamp((np - 6) / 0.3)), won = ease(clamp((np - 7) / 0.3));
    var wB = wBowl, wF = wFloor, wL = wLogo;

    for (i = 0; i < N; i++) {
      j = i * 3;
      /* the flight from one shape to the next: each light leaves a little later, on its own arc */
      if (done) { x = to[j]; y = to[j + 1]; z = to[j + 2]; }
      else {
        t = inout(clamp((time - morphAt - r1[i] * 1.1) / morphLen));
        var arc = Math.sin(t * Math.PI), tw = arc * (r2[i] - 0.5) * 1.6, cs = Math.cos(tw), sn = Math.sin(tw);
        x = mix(from[j], to[j], t); y = mix(from[j + 1], to[j + 1], t) + arc * (4 + r2[i] * 14); z = mix(from[j + 2], to[j + 2], t);
        d = x * cs - z * sn; z = x * sn + z * cs; x = d;
      }
      base[j] = x; base[j + 1] = y; base[j + 2] = z;

      b = 0.6 + r2[i] * 0.45; lit = 0; green = 0; m = 0; ring = 0; px = 0;

      if (wB > 0.01) {
        /* a line of light reads the rows while the prices are compared */
        d = Math.abs(tier[i] - scan) / 0.07;
        if (d < 1 && np < 1) { b += (1 - d) * 0.9 * wB; lit += (1 - d) * wB * (0.3 + 0.7 * wNight); }
      }
      if (inNight) {
        var bn = b, ln = lit, gn = 0;
        if (kind[i]) {
          ln = clamp((np - 1) / 0.3); bn = mix(bn, 2.1, ln);
          var nm = kind[i] > 1 ? names[row[i]] : null, cut = nm ? +nm.getAttribute('data-cut') : 0;
          c = cut ? clamp((np - cut - 0.1) / 0.2) : 0;
          if (kind[i] === 2 && list) {
            /* one of the twelve: it leaves its seat and becomes the mark beside its name */
            m = ease(clamp((np - 1.5 - r1[i] * 0.14) / 0.3));
            var rc = rects[row[i]];
            sx = list.left + (wide ? 12 : 8); sy = rc.top + rc.height / 2;
            px = 6 + m * (wide ? 7 : 5);
            bn = mix(bn, 1, m);
            if (cut) { bn *= 1 - 0.8 * c; px *= 1 - 0.4 * c; if (nm.hasAttribute('data-ask') && np >= 5 && np < 6) px *= 1 + 0.25 * Math.sin(time * 6); }
            else { ring = sent * (1 - won); gn = won; px *= 1 + 0.5 * sent; }
            tie[row[i]] = [sx, sy, m * (1 - c) * wNight, cut ? 0 : won, cut ? 0 : sent * (1 - won)];
          } else if (kind[i] === 3) {
            /* its light in the stands: it goes out when the name is cut */
            if (cut) { bn = mix(bn, 0.05, c); y -= c * c * 3; }
            else { bn += sent * 0.5; gn = won; }
          } else bn *= 1 - clamp((np - 6 - r1[i] * 0.2) / 0.2); // the rest of the 89 wait in their seats until the two are sent
        } else if (np >= 1) {
          /* the blade has passed: the light goes out and drops */
          c = clamp((sweep - fract(ang[i] - 0.44 - tier[i] * 0.05)) / 0.035);
          bn = mix(bn, 0.3, c); y -= c * c * 1.2 * (0.4 + r1[i]);
        }
        if (wave > 0 && wave < 1.25) {
          /* the two picks won: the whole house stands up once, in green */
          d = fract(ang[i] - 0.2 - wave + 0.5) - 0.5; c = Math.exp(-d * d * 160) * clamp((1.25 - wave) * 6);
          if (kind[i] !== 2) { bn += c * 1.1; gn = Math.max(gn, c); y += c * 1.6; }
        }
        b = mix(b, bn, wNight); lit = mix(lit, ln, wNight); green = gn * wNight; m *= wNight; ring *= wNight;
      }
      if (wF > 0.01) {
        /* the floor breathes, and a wave runs across it when the slider moves */
        d = Math.sqrt(x * x + (z + 30) * (z + 30));
        y += Math.sin(d * 0.16 - time * 0.9) * 0.35 * wF;
        if (push < 3) { c = Math.exp(-Math.pow(d - push * 46, 2) / 60) * (1 - push / 3) * wF; y += c * 3; b += c; lit += c; }
        /* a stake of 1%: one light in every hundred stands up, white */
        c = wStake * wF;
        if (perm[i] % 100 === 50) { y += c * 1.4; b = mix(b, 1.7, c); lit = mix(lit, 1, c); } else b *= 1 - 0.45 * c;
      }
      if (wL > 0.01) { b = mix(b, blue[i] ? 1 : 0.85, wL); lit = mix(lit, blue[i] ? 0 : 1, wL); }
      if (wCourt > 0.01) { b = mix(b, y > 0.5 ? 1 : 0.42 + r2[i] * 0.2, wCourt); lit = mix(lit, y > 0.5 ? 1 : 0.08, wCourt); }
      b *= wEntry < 1 ? clamp(wEntry * 2.2 - r1[i]) : 1;

      j = i * 4;
      bufA[j] = x; bufA[j + 1] = y; bufA[j + 2] = z; bufA[j + 3] = b;
      bufB[j] = sx / W * 2 - 1; bufB[j + 1] = 1 - sy / H * 2; bufB[j + 2] = m; bufB[j + 3] = px;
      j = i * 3;
      bufC[j] = lit > 1 ? 1 : lit; bufC[j + 1] = green; bufC[j + 2] = ring;
    }
  }

  function band(node, slant) {
    if (!node) return [-9e5, -9e5, -9e5, -9e5];
    var r = node.getBoundingClientRect(), s = slant ? Math.max(18, Math.min(44, W * 0.03)) : 0;
    return [(r.top + s) * dpr, r.top * dpr, r.bottom * dpr, (r.bottom - s) * dpr];
  }

  function draw(M) {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    /* lines of the arena */
    var la = wBowl * clamp(time / 3 - 0.4) * cam.dim;
    gl.useProgram(prog.line.p);
    gl.uniformMatrix4fv(prog.line.u.uM, false, M);
    gl.enableVertexAttribArray(0);
    if (la > 0.01) {
      gl.uniform4f(prog.line.u.uCol, 0, 0.53, 1, la * (0.55 - 0.3 * wNight * clamp(np - 1)));
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf.floor.b); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, lineBuf.floor.n);
      gl.uniform4f(prog.line.u.uCol, 0.2, 0.45, 1, la * 0.16);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf.rails.b); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, lineBuf.rails.n);
    }
    /* the blade: a leaning sheet of blue light that turns once around the house and takes the prices out */
    var raw = (np - 1) / 0.8;
    if (home && wNight > 0.05 && raw > 0 && raw < 1.04) {
      var k, n = 0, env = Math.sin(clamp(raw / 1.04) * Math.PI);
      for (k = 0; k < 6; k++) {
        var a0 = (0.44 + clamp(raw) * 1.04 - k * 0.012) * TAU, a1 = a0 + 0.06 * TAU, al = Math.pow(0.55, k) * env * wNight;
        var q = [0, 0, 0, 0, Math.cos(a0) * 62, 0, Math.sin(a0) * 50, al, Math.cos(a1) * 62, 30, Math.sin(a1) * 50, al,
          0, 0, 0, 0, Math.cos(a1) * 62, 30, Math.sin(a1) * 50, al, 0, 30, 0, 0];
        for (var i = 0; i < 24; i++) bladeData[n++] = q[i];
      }
      gl.uniform4f(prog.line.u.uCol, 0.05, 0.5, 1, 0.6);
      gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bladeData);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 36);
    }

    /* the ties: a thread of light from each name on the page to its light in the stands */
    if (tie.length) {
      gl.uniformMatrix4fv(prog.line.u.uM, false, ID);
      gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuf);
      tie.forEach(function (t, r) {
        if (!t || t[2] < 0.02 || mate[r] === undefined) return;
        var j = mate[r] * 4, x = bufA[j], y = bufA[j + 1], z = bufA[j + 2];
        var w = M[3] * x + M[7] * y + M[11] * z + M[15];
        if (w < 0.05) return;
        var ax = t[0] / W * 2 - 1, ay = 1 - t[1] / H * 2, bx = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, by = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w;
        var dx = (bx - ax) * W, dy = (by - ay) * H, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l * 2.2 / W, ny = dx / l * 2.2 / H;
        function strip(u0, u1, a0, a1) {
          var x0 = mix(ax, bx, u0), y0 = mix(ay, by, u0), x1 = mix(ax, bx, u1), y1 = mix(ay, by, u1);
          tieData.set([x0 - nx, y0 - ny, 0, a0, x0 + nx, y0 + ny, 0, a0, x1 - nx, y1 - ny, 0, a1, x1 + nx, y1 + ny, 0, a1]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, tieData.subarray(0, 16));
          gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.uniform4f(prog.line.u.uCol, mix(0.4, 0.12, t[3]), mix(0.7, 0.82, t[3]), mix(1, 0.37, t[3]), t[2] * (wide ? 0.9 : 0.55 + 0.35 * t[3]));
        strip(0, 1, wide ? 0.5 : 0.12, 1); // faint at the name, bright at the light, so the list stays readable
        if (t[4] > 0.02) { // sent: the message runs down the thread
          var u = fract(time * 0.9 + r * 0.37);
          gl.uniform4f(prog.line.u.uCol, 1, 1, 1, t[4]);
          strip(Math.max(0, 1 - u - 0.08), 1 - u, 0, 1);
        }
      });
    }

    /* the lights */
    var P = prog.pts;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uM, false, M);
    gl.uniform2f(P.u.uRes, cv.width, cv.height);
    gl.uniform3f(P.u.uPtr, ptr.x, ptr.y, ptr.f);
    gl.uniform1f(P.u.uTime, time);
    gl.uniform1f(P.u.uPx, dpr);
    gl.uniform1f(P.u.uFocus, cam.r);
    gl.uniform1f(P.u.uAp, cam.ap * dpr * (wide ? 1 : 0.7));
    gl.uniform1f(P.u.uScale, (0.42 + 0.06 * wLogo) * (cv.height / 2) / Math.tan(cam.fov / 2));
    gl.uniform1f(P.u.uVel, vel);
    gl.uniform1f(P.u.uDim, cam.dim);
    gl.uniform4fv(P.u.uPaper, band(els.paper, true));
    var f = band(els.blue, false);
    gl.uniform2f(P.u.uField, f[1], f[2]);
    [[prog.bA, bufA, 4], [prog.bB, bufB, 4], [prog.bC, bufC, 3]].forEach(function (b, i) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b[1]);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, b[2], gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, prog.bR); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, N);
    gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3);
  }

  /* a slow machine gets a smaller picture; one that still cannot keep up gets the still page */
  function quality(ms) {
    if (ms < 26) { S.bad = 0; return; }
    if (dpr > 0.8) { maxDpr = Math.max(0.75, dpr - 0.25); W = 0; resize(); return; }
    if (ms > 55 && (S.bad = (S.bad || 0) + 1) >= 3) stop();
  }
})();
